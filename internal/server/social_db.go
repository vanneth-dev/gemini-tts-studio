package server

import (
	"bytes"
	"encoding/json"
	"fmt"
	"log"
	"net/http"
	"os"
	"os/exec"
	"path/filepath"
	"strconv"
	"strings"
	"sync"
	"time"
)

type CachedSocialItem struct {
	Platform      string `json:"platform"`
	ItemID        string `json:"itemId"`
	AccountID     string `json:"accountId"`
	Title         string `json:"title"`
	Message       string `json:"message"`
	Status        string `json:"status"`
	ScheduledUnix int64  `json:"scheduledUnix"`
	PublishAt     string `json:"publishAt"`
	URL           string `json:"url"`
	ThumbnailURL  string `json:"thumbnailUrl"`
	RawJSON       string `json:"rawJson"`
	SyncedAt      string `json:"syncedAt"`
}

type PublishLogEntry struct {
	ID                int64  `json:"id"`
	Platform          string `json:"platform"`
	DestinationID     string `json:"destinationId"`
	DestinationName   string `json:"destinationName"`
	Action            string `json:"action"`
	ProjectSlug       string `json:"projectSlug"`
	RemoteID          string `json:"remoteId"`
	Title             string `json:"title"`
	Caption           string `json:"caption"`
	ScheduledAt       string `json:"scheduledAt"`
	Status            string `json:"status"`
	ThumbnailUploaded bool   `json:"thumbnailUploaded"`
	FirstCommentID    string `json:"firstCommentId"`
	ErrorMessage      string `json:"errorMessage"`
	Detail            string `json:"detail"`
	CreatedAt         string `json:"createdAt"`
}

type SocialDB struct {
	mu      sync.Mutex
	path    string
	binPath string
	ready   bool
}

func newSocialDB(dbPath string) *SocialDB {
	binPath, err := exec.LookPath("sqlite3")
	if err != nil {
		if _, statErr := os.Stat("/usr/bin/sqlite3"); statErr == nil {
			binPath = "/usr/bin/sqlite3"
		}
	}

	db := &SocialDB{
		path:    dbPath,
		binPath: binPath,
	}
	if binPath == "" {
		log.Printf("WARN: sqlite3 CLI not found; SQLite caching & publish logs disabled")
		return db
	}

	if err := os.MkdirAll(filepath.Dir(dbPath), 0o755); err != nil {
		log.Printf("WARN: failed to create SQLite dir for %s: %v", dbPath, err)
		return db
	}

	schema := `
PRAGMA journal_mode=WAL;
PRAGMA busy_timeout=5000;

CREATE TABLE IF NOT EXISTS social_posts_cache (
	platform TEXT NOT NULL,
	item_id TEXT NOT NULL,
	account_id TEXT NOT NULL DEFAULT '',
	title TEXT NOT NULL DEFAULT '',
	message TEXT NOT NULL DEFAULT '',
	status TEXT NOT NULL DEFAULT '',
	scheduled_unix INTEGER NOT NULL DEFAULT 0,
	publish_at TEXT NOT NULL DEFAULT '',
	url TEXT NOT NULL DEFAULT '',
	thumbnail_url TEXT NOT NULL DEFAULT '',
	raw_json TEXT NOT NULL DEFAULT '{}',
	synced_at TEXT NOT NULL DEFAULT '',
	PRIMARY KEY (platform, item_id)
);

CREATE TABLE IF NOT EXISTS social_sync_meta (
	platform TEXT PRIMARY KEY,
	last_synced_at TEXT NOT NULL DEFAULT '',
	item_count INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS publish_logs (
	id INTEGER PRIMARY KEY AUTOINCREMENT,
	platform TEXT NOT NULL,
	destination_id TEXT NOT NULL DEFAULT '',
	destination_name TEXT NOT NULL DEFAULT '',
	action TEXT NOT NULL,
	project_slug TEXT NOT NULL DEFAULT '',
	remote_id TEXT NOT NULL DEFAULT '',
	title TEXT NOT NULL DEFAULT '',
	caption TEXT NOT NULL DEFAULT '',
	scheduled_at TEXT NOT NULL DEFAULT '',
	status TEXT NOT NULL DEFAULT 'ok',
	thumbnail_uploaded INTEGER NOT NULL DEFAULT 0,
	first_comment_id TEXT NOT NULL DEFAULT '',
	error_message TEXT NOT NULL DEFAULT '',
	detail TEXT NOT NULL DEFAULT '',
	created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_publish_logs_platform_created
	ON publish_logs (platform, id DESC);
`
	if err := db.execSQL(schema); err != nil {
		log.Printf("WARN: failed to initialize SQLite schema at %s: %v", dbPath, err)
		return db
	}
	// Safe migrations for existing studio/studio.db files created before audit columns were added
	for _, alter := range []string{
		"ALTER TABLE publish_logs ADD COLUMN destination_id TEXT NOT NULL DEFAULT '';",
		"ALTER TABLE publish_logs ADD COLUMN destination_name TEXT NOT NULL DEFAULT '';",
		"ALTER TABLE publish_logs ADD COLUMN error_message TEXT NOT NULL DEFAULT '';",
	} {
		_ = db.execSQL(alter)
	}
	db.ready = true
	log.Printf("SQLite store ready: %s", dbPath)
	return db
}

func sqlQuote(s string) string {
	clean := strings.ReplaceAll(s, "\x00", "")
	clean = strings.ReplaceAll(clean, "'", "''")
	return "'" + clean + "'"
}

func (db *SocialDB) execSQL(sqlText string) error {
	if db == nil || db.binPath == "" {
		return fmt.Errorf("sqlite3 unavailable")
	}
	cmd := exec.Command(db.binPath, "-batch", "-noheader", db.path)
	cmd.Stdin = strings.NewReader("PRAGMA busy_timeout=5000;\n" + sqlText)
	var stderr bytes.Buffer
	cmd.Stderr = &stderr
	if err := cmd.Run(); err != nil {
		return fmt.Errorf("sqlite3 exec failed: %v (%s)", err, strings.TrimSpace(stderr.String()))
	}
	return nil
}

func (db *SocialDB) queryJSON(sqlText string) ([]byte, error) {
	if db == nil || db.binPath == "" {
		return nil, fmt.Errorf("sqlite3 unavailable")
	}
	cmd := exec.Command(db.binPath, "-batch", "-cmd", ".timeout 5000", "-json", db.path)
	cmd.Stdin = strings.NewReader(sqlText)
	var stdout, stderr bytes.Buffer
	cmd.Stdout = &stdout
	cmd.Stderr = &stderr
	if err := cmd.Run(); err != nil {
		return nil, fmt.Errorf("sqlite3 query failed: %v (%s)", err, strings.TrimSpace(stderr.String()))
	}
	out := bytes.TrimSpace(stdout.Bytes())
	if len(out) == 0 {
		return []byte("[]"), nil
	}
	return out, nil
}

func (db *SocialDB) ReplacePlatformCache(platform string, items []CachedSocialItem) (string, error) {
	if db == nil || !db.ready {
		return "", nil
	}
	db.mu.Lock()
	defer db.mu.Unlock()

	now := time.Now().UTC().Format(time.RFC3339)
	var b strings.Builder
	b.WriteString("BEGIN IMMEDIATE;\n")
	b.WriteString(fmt.Sprintf("DELETE FROM social_posts_cache WHERE platform = %s;\n", sqlQuote(platform)))
	for _, it := range items {
		syncedAt := it.SyncedAt
		if syncedAt == "" {
			syncedAt = now
		}
		raw := it.RawJSON
		if raw == "" {
			raw = "{}"
		}
		b.WriteString(fmt.Sprintf(
			`INSERT OR REPLACE INTO social_posts_cache
			(platform, item_id, account_id, title, message, status, scheduled_unix, publish_at, url, thumbnail_url, raw_json, synced_at)
			VALUES (%s, %s, %s, %s, %s, %s, %d, %s, %s, %s, %s, %s);`+"\n",
			sqlQuote(platform),
			sqlQuote(it.ItemID),
			sqlQuote(it.AccountID),
			sqlQuote(it.Title),
			sqlQuote(it.Message),
			sqlQuote(it.Status),
			it.ScheduledUnix,
			sqlQuote(it.PublishAt),
			sqlQuote(it.URL),
			sqlQuote(it.ThumbnailURL),
			sqlQuote(raw),
			sqlQuote(syncedAt),
		))
	}
	b.WriteString(fmt.Sprintf(
		`INSERT OR REPLACE INTO social_sync_meta (platform, last_synced_at, item_count) VALUES (%s, %s, %d);`+"\n",
		sqlQuote(platform),
		sqlQuote(now),
		len(items),
	))
	b.WriteString("COMMIT;\n")

	if err := db.execSQL(b.String()); err != nil {
		return "", err
	}
	return now, nil
}

func (db *SocialDB) UpsertCacheItem(it CachedSocialItem) error {
	if db == nil || !db.ready || strings.TrimSpace(it.ItemID) == "" {
		return nil
	}
	db.mu.Lock()
	defer db.mu.Unlock()

	syncedAt := it.SyncedAt
	if syncedAt == "" {
		syncedAt = time.Now().UTC().Format(time.RFC3339)
	}
	raw := it.RawJSON
	if raw == "" {
		raw = "{}"
	}
	q := fmt.Sprintf(
		`INSERT OR REPLACE INTO social_posts_cache
		(platform, item_id, account_id, title, message, status, scheduled_unix, publish_at, url, thumbnail_url, raw_json, synced_at)
		VALUES (%s, %s, %s, %s, %s, %s, %d, %s, %s, %s, %s, %s);`,
		sqlQuote(it.Platform),
		sqlQuote(it.ItemID),
		sqlQuote(it.AccountID),
		sqlQuote(it.Title),
		sqlQuote(it.Message),
		sqlQuote(it.Status),
		it.ScheduledUnix,
		sqlQuote(it.PublishAt),
		sqlQuote(it.URL),
		sqlQuote(it.ThumbnailURL),
		sqlQuote(raw),
		sqlQuote(syncedAt),
	)
	return db.execSQL(q)
}

func (db *SocialDB) DeleteCacheItem(platform, itemID string) error {
	if db == nil || !db.ready || strings.TrimSpace(itemID) == "" {
		return nil
	}
	db.mu.Lock()
	defer db.mu.Unlock()

	q := fmt.Sprintf(
		`DELETE FROM social_posts_cache WHERE platform = %s AND item_id = %s;`,
		sqlQuote(platform),
		sqlQuote(itemID),
	)
	return db.execSQL(q)
}

func (db *SocialDB) GetCachedItem(platform, itemID string) (*CachedSocialItem, error) {
	if db == nil || !db.ready || strings.TrimSpace(itemID) == "" {
		return nil, fmt.Errorf("cache item not found")
	}
	db.mu.Lock()
	defer db.mu.Unlock()

	q := fmt.Sprintf(
		`SELECT platform, item_id AS itemId, account_id AS accountId, title, message, status,
		        scheduled_unix AS scheduledUnix, publish_at AS publishAt, url,
		        thumbnail_url AS thumbnailUrl, raw_json AS rawJson, synced_at AS syncedAt
		 FROM social_posts_cache
		 WHERE platform = %s AND item_id = %s
		 LIMIT 1;`,
		sqlQuote(platform),
		sqlQuote(itemID),
	)
	raw, err := db.queryJSON(q)
	if err != nil {
		return nil, err
	}
	var items []CachedSocialItem
	if err := json.Unmarshal(raw, &items); err != nil || len(items) == 0 {
		return nil, fmt.Errorf("cache item not found")
	}
	return &items[0], nil
}

func (db *SocialDB) ListCachedItems(platform string) ([]CachedSocialItem, string, error) {
	if db == nil || !db.ready {
		return []CachedSocialItem{}, "", nil
	}
	db.mu.Lock()
	defer db.mu.Unlock()

	q := fmt.Sprintf(
		`SELECT platform, item_id AS itemId, account_id AS accountId, title, message, status,
		        scheduled_unix AS scheduledUnix, publish_at AS publishAt, url,
		        thumbnail_url AS thumbnailUrl, raw_json AS rawJson, synced_at AS syncedAt
		 FROM social_posts_cache
		 WHERE platform = %s
		 ORDER BY CASE WHEN scheduled_unix > 0 THEN scheduled_unix ELSE 9999999999 END ASC, publish_at ASC, synced_at DESC;`,
		sqlQuote(platform),
	)
	raw, err := db.queryJSON(q)
	if err != nil {
		return nil, "", err
	}
	var items []CachedSocialItem
	if err := json.Unmarshal(raw, &items); err != nil {
		return nil, "", err
	}

	metaQ := fmt.Sprintf(
		`SELECT last_synced_at AS lastSyncedAt FROM social_sync_meta WHERE platform = %s LIMIT 1;`,
		sqlQuote(platform),
	)
	metaRaw, err := db.queryJSON(metaQ)
	lastSynced := ""
	if err == nil {
		var metaRows []struct {
			LastSyncedAt string `json:"lastSyncedAt"`
		}
		if json.Unmarshal(metaRaw, &metaRows) == nil && len(metaRows) > 0 {
			lastSynced = metaRows[0].LastSyncedAt
		}
	}

	return items, lastSynced, nil
}

func (db *SocialDB) InsertLog(entry PublishLogEntry) error {
	if db == nil || !db.ready {
		return fmt.Errorf("sqlite audit log unavailable")
	}
	db.mu.Lock()
	defer db.mu.Unlock()

	createdAt := entry.CreatedAt
	if createdAt == "" {
		createdAt = time.Now().UTC().Format(time.RFC3339)
	}
	thumbInt := 0
	if entry.ThumbnailUploaded {
		thumbInt = 1
	}
	status := entry.Status
	if status == "" {
		status = "ok"
	}
	if entry.Platform == "" {
		entry.Platform = "system"
	}

	q := fmt.Sprintf(
		`INSERT INTO publish_logs
		(platform, destination_id, destination_name, action, project_slug, remote_id, title, caption, scheduled_at, status, thumbnail_uploaded, first_comment_id, error_message, detail, created_at)
		VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %d, %s, %s, %s, %s);`,
		sqlQuote(entry.Platform),
		sqlQuote(entry.DestinationID),
		sqlQuote(entry.DestinationName),
		sqlQuote(entry.Action),
		sqlQuote(entry.ProjectSlug),
		sqlQuote(entry.RemoteID),
		sqlQuote(entry.Title),
		sqlQuote(entry.Caption),
		sqlQuote(entry.ScheduledAt),
		sqlQuote(status),
		thumbInt,
		sqlQuote(entry.FirstCommentID),
		sqlQuote(entry.ErrorMessage),
		sqlQuote(entry.Detail),
		sqlQuote(createdAt),
	)
	if err := db.execSQL(q); err != nil {
		log.Printf("WARN: failed to insert SQLite audit log (%s/%s): %v", entry.Platform, entry.Action, err)
		return err
	}
	return nil
}

func (db *SocialDB) ListLogs(platform string, limit int) ([]PublishLogEntry, error) {
	return db.SearchLogs("", platform, "", "", limit)
}

func (db *SocialDB) SearchLogs(query, platform, action, status string, limit int) ([]PublishLogEntry, error) {
	if db == nil || !db.ready {
		return []PublishLogEntry{}, nil
	}
	db.mu.Lock()
	defer db.mu.Unlock()

	if limit <= 0 || limit > 500 {
		limit = 100
	}
	var clauses []string
	if p := strings.TrimSpace(platform); p != "" && p != "all" {
		clauses = append(clauses, fmt.Sprintf("platform = %s", sqlQuote(p)))
	}
	if a := strings.TrimSpace(action); a != "" && a != "all" {
		clauses = append(clauses, fmt.Sprintf("action LIKE %s", sqlQuote("%"+a+"%")))
	}
	if st := strings.TrimSpace(status); st != "" && st != "all" {
		clauses = append(clauses, fmt.Sprintf("status = %s", sqlQuote(st)))
	}
	if qStr := strings.TrimSpace(query); qStr != "" {
		like := sqlQuote("%" + qStr + "%")
		clauses = append(clauses, fmt.Sprintf(
			"(action LIKE %s OR destination_name LIKE %s OR project_slug LIKE %s OR title LIKE %s OR caption LIKE %s OR remote_id LIKE %s OR error_message LIKE %s OR detail LIKE %s)",
			like, like, like, like, like, like, like, like,
		))
	}
	where := ""
	if len(clauses) > 0 {
		where = "WHERE " + strings.Join(clauses, " AND ")
	}

	q := fmt.Sprintf(
		`SELECT id, platform, destination_id AS destinationId, destination_name AS destinationName,
		        action, project_slug AS projectSlug, remote_id AS remoteId,
		        title, caption, scheduled_at AS scheduledAt, status,
		        thumbnail_uploaded AS thumbnailUploadedInt, first_comment_id AS firstCommentId,
		        error_message AS errorMessage, detail, created_at AS createdAt
		 FROM publish_logs
		 %s
		 ORDER BY id DESC
		 LIMIT %d;`,
		where,
		limit,
	)
	raw, err := db.queryJSON(q)
	if err != nil {
		return nil, err
	}

	var rows []struct {
		ID                   int64  `json:"id"`
		Platform             string `json:"platform"`
		DestinationID        string `json:"destinationId"`
		DestinationName      string `json:"destinationName"`
		Action               string `json:"action"`
		ProjectSlug          string `json:"projectSlug"`
		RemoteID             string `json:"remoteId"`
		Title                string `json:"title"`
		Caption              string `json:"caption"`
		ScheduledAt          string `json:"scheduledAt"`
		Status               string `json:"status"`
		ThumbnailUploadedInt int    `json:"thumbnailUploadedInt"`
		FirstCommentID       string `json:"firstCommentId"`
		ErrorMessage         string `json:"errorMessage"`
		Detail               string `json:"detail"`
		CreatedAt            string `json:"createdAt"`
	}
	if err := json.Unmarshal(raw, &rows); err != nil {
		return nil, err
	}

	out := make([]PublishLogEntry, 0, len(rows))
	for _, r := range rows {
		out = append(out, PublishLogEntry{
			ID:                r.ID,
			Platform:          r.Platform,
			DestinationID:     r.DestinationID,
			DestinationName:   r.DestinationName,
			Action:            r.Action,
			ProjectSlug:       r.ProjectSlug,
			RemoteID:          r.RemoteID,
			Title:             r.Title,
			Caption:           r.Caption,
			ScheduledAt:       r.ScheduledAt,
			Status:            r.Status,
			ThumbnailUploaded: r.ThumbnailUploadedInt != 0,
			FirstCommentID:    r.FirstCommentID,
			ErrorMessage:      r.ErrorMessage,
			Detail:            r.Detail,
			CreatedAt:         r.CreatedAt,
		})
	}
	return out, nil
}

func (s *Server) handleListPublishLogs(w http.ResponseWriter, r *http.Request) {
	platform := strings.TrimSpace(r.URL.Query().Get("platform"))
	query := strings.TrimSpace(r.URL.Query().Get("q"))
	action := strings.TrimSpace(r.URL.Query().Get("action"))
	status := strings.TrimSpace(r.URL.Query().Get("status"))
	limit := 100
	if rawLim := strings.TrimSpace(r.URL.Query().Get("limit")); rawLim != "" {
		if parsed, err := strconv.Atoi(rawLim); err == nil && parsed > 0 {
			limit = parsed
		}
	}
	logs, err := s.socialDB.SearchLogs(query, platform, action, status, limit)
	if err != nil {
		writeError(w, http.StatusInternalServerError, err.Error())
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{
		"ok":     true,
		"dbPath": s.cfg.DBPath,
		"count":  len(logs),
		"logs":   logs,
	})
}
