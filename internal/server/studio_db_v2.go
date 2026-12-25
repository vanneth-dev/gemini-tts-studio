package server

import (
	"crypto/rand"
	"encoding/hex"
	"encoding/json"
	"fmt"
	"log"
	"strings"
	"time"
)

// --- Multi-Platform & Automation Domain Models ---

type SocialDestination struct {
	ID                 string            `json:"id"`
	Platform           string            `json:"platform"` // facebook | youtube | telegram | tiktok | instagram
	Name               string            `json:"name"`
	Handle             string            `json:"handle"`
	AccountIdentifier  string            `json:"accountIdentifier"` // Page ID, Channel ID, Chat ID, IG User ID, TikTok Open ID
	EncryptedCreds     string            `json:"-"`
	Credentials        map[string]string `json:"credentials,omitempty"` // Decrypted on demand for UI display; never stored plaintext in SQLite
	EncryptionSource   string            `json:"encryptionSource,omitempty"`
	HasCredentials     bool              `json:"hasCredentials"`
	CredentialHint     string            `json:"credentialHint,omitempty"`
	Enabled            bool              `json:"enabled"`
	Status             string            `json:"status"` // connected | unverified | needs_reconnect | error
	PermissionsSummary string            `json:"permissionsSummary"`
	LastCheckedAt      string            `json:"lastCheckedAt"`
	LastError          string            `json:"lastError"`
	CreatedAt          string            `json:"createdAt"`
	UpdatedAt          string            `json:"updatedAt"`
}

type DestinationGroup struct {
	ID             string   `json:"id"`
	Name           string   `json:"name"`
	Description    string   `json:"description"`
	DestinationIDs []string `json:"destinationIds"`
	IsFavorite     bool     `json:"isFavorite"`
	CreatedAt      string   `json:"createdAt"`
	UpdatedAt      string   `json:"updatedAt"`
}

type PlatformOverride struct {
	Title        string `json:"title,omitempty"`
	Caption      string `json:"caption,omitempty"`
	Hashtags     string `json:"hashtags,omitempty"`
	FirstComment string `json:"firstComment,omitempty"`
	PrivacyLevel string `json:"privacyLevel,omitempty"`
	PlaylistID   string `json:"playlistId,omitempty"`
}

type PublishCampaign struct {
	ID                string                      `json:"id"`
	ProjectSlug       string                      `json:"projectSlug"`
	Title             string                      `json:"title"`
	BaseCaption       string                      `json:"baseCaption"`
	FirstComment      string                      `json:"firstComment"`
	UseThumbnail      bool                        `json:"useThumbnail"`
	PlatformOverrides map[string]PlatformOverride `json:"platformOverrides"`
	ScheduledAt       string                      `json:"scheduledAt"` // RFC3339
	Timezone          string                      `json:"timezone"`    // Asia/Phnom_Penh
	ApprovalStatus    string                      `json:"approvalStatus"` // approved | pending_approval | canceled
	Status            string                      `json:"status"`         // pending | running | completed | partial_failed | failed | canceled
	CreatedAt         string                      `json:"createdAt"`
	UpdatedAt         string                      `json:"updatedAt"`
	Jobs              []CampaignJob               `json:"jobs"`
}

type CampaignJob struct {
	ID              string `json:"id"`
	CampaignID      string `json:"campaignId"`
	DestinationID   string `json:"destinationId"`
	Platform        string `json:"platform"`
	DestinationName string `json:"destinationName"`
	IdempotencyKey  string `json:"idempotencyKey"`
	Status          string `json:"status"` // queued | publishing | scheduled_remote | published | failed | canceled
	Attempts        int    `json:"attempts"`
	MaxAttempts     int    `json:"maxAttempts"`
	NextRetryAt     string `json:"nextRetryAt"`
	RemotePostID    string `json:"remotePostId"`
	RemoteURL       string `json:"remoteUrl"`
	ErrorMessage    string `json:"errorMessage"`
	PublishedAt     string `json:"publishedAt"`
	CreatedAt       string `json:"createdAt"`
	UpdatedAt       string `json:"updatedAt"`
}

type AutomationConfig struct {
	Preset                string   `json:"preset"` // one_per_day | two_per_day | weekdays_only | weekends_only | manual_approval | full_auto
	Enabled               bool     `json:"enabled"`
	RequireApproval       bool     `json:"requireApproval"`
	Timezone              string   `json:"timezone"`
	Times                 []string `json:"times"` // e.g. ["19:30"] or ["12:00","19:30"]
	DefaultGroupID        string   `json:"defaultGroupId"`
	DefaultDestinationIDs []string `json:"defaultDestinationIds"`
	AutoGenEnabled        bool     `json:"autoGenEnabled"`
	AutoGenNiche          string   `json:"autoGenNiche"`
	AutoGenStyle          string   `json:"autoGenStyle"`
	AutoGenFormat         string   `json:"autoGenFormat"`
	AutoGenDuration       string   `json:"autoGenDuration"`
	AutoGenDailyTarget    int      `json:"autoGenDailyTarget"`
	AutoGenScheduleAfter  bool     `json:"autoGenScheduleAfter"`
	UpdatedAt             string   `json:"updatedAt"`
}

type AutomationRun struct {
	ID           int64  `json:"id"`
	RunType      string `json:"runType"` // research | video_pipeline | scheduled_dispatch | analytics_sync
	Topic        string `json:"topic"`
	Status       string `json:"status"` // running | ok | error
	StepsJSON    string `json:"stepsJson"`
	ProjectSlug  string `json:"projectSlug"`
	CampaignID   string `json:"campaignId"`
	ErrorMessage string `json:"errorMessage"`
	StartedAt    string `json:"startedAt"`
	FinishedAt   string `json:"finishedAt"`
}

type AnalyticsSnapshot struct {
	ID            int64  `json:"id"`
	DestinationID string `json:"destinationId"`
	Platform      string `json:"platform"`
	AccountName   string `json:"accountName"`
	RemotePostID  string `json:"remotePostId"`
	Title         string `json:"title"`
	URL           string `json:"url"`
	Views         int64  `json:"views"`
	Likes         int64  `json:"likes"`
	Comments      int64  `json:"comments"`
	Shares        int64  `json:"shares"`
	Reach         int64  `json:"reach"`
	SyncedAt      string `json:"syncedAt"`
}

func newShortID(prefix string) string {
	b := make([]byte, 6)
	_, _ = rand.Read(b)
	return prefix + "_" + hex.EncodeToString(b)
}

// InitHubSchema creates all multi-account, campaign, automation, and analytics tables in studio/studio.db.
func (db *SocialDB) InitHubSchema() {
	if db == nil || !db.ready {
		return
	}
	db.mu.Lock()
	defer db.mu.Unlock()

	schema := `
CREATE TABLE IF NOT EXISTS social_destinations (
	id TEXT PRIMARY KEY,
	platform TEXT NOT NULL,
	name TEXT NOT NULL,
	handle TEXT NOT NULL DEFAULT '',
	account_identifier TEXT NOT NULL DEFAULT '',
	encrypted_creds TEXT NOT NULL DEFAULT '',
	credential_hint TEXT NOT NULL DEFAULT '',
	enabled INTEGER NOT NULL DEFAULT 1,
	status TEXT NOT NULL DEFAULT 'unverified',
	permissions_summary TEXT NOT NULL DEFAULT '',
	last_checked_at TEXT NOT NULL DEFAULT '',
	last_error TEXT NOT NULL DEFAULT '',
	created_at TEXT NOT NULL,
	updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS destination_groups (
	id TEXT PRIMARY KEY,
	name TEXT NOT NULL,
	description TEXT NOT NULL DEFAULT '',
	destination_ids_json TEXT NOT NULL DEFAULT '[]',
	is_favorite INTEGER NOT NULL DEFAULT 0,
	created_at TEXT NOT NULL,
	updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS publish_campaigns (
	id TEXT PRIMARY KEY,
	project_slug TEXT NOT NULL,
	title TEXT NOT NULL DEFAULT '',
	base_caption TEXT NOT NULL DEFAULT '',
	first_comment TEXT NOT NULL DEFAULT '',
	use_thumbnail INTEGER NOT NULL DEFAULT 1,
	platform_overrides_json TEXT NOT NULL DEFAULT '{}',
	scheduled_at TEXT NOT NULL DEFAULT '',
	timezone TEXT NOT NULL DEFAULT 'Asia/Phnom_Penh',
	approval_status TEXT NOT NULL DEFAULT 'approved',
	status TEXT NOT NULL DEFAULT 'pending',
	created_at TEXT NOT NULL,
	updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS campaign_jobs (
	id TEXT PRIMARY KEY,
	campaign_id TEXT NOT NULL,
	destination_id TEXT NOT NULL,
	platform TEXT NOT NULL,
	destination_name TEXT NOT NULL DEFAULT '',
	idempotency_key TEXT NOT NULL UNIQUE,
	status TEXT NOT NULL DEFAULT 'queued',
	attempts INTEGER NOT NULL DEFAULT 0,
	max_attempts INTEGER NOT NULL DEFAULT 3,
	next_retry_at TEXT NOT NULL DEFAULT '',
	remote_post_id TEXT NOT NULL DEFAULT '',
	remote_url TEXT NOT NULL DEFAULT '',
	error_message TEXT NOT NULL DEFAULT '',
	published_at TEXT NOT NULL DEFAULT '',
	created_at TEXT NOT NULL,
	updated_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_campaign_jobs_campaign ON campaign_jobs (campaign_id);
CREATE INDEX IF NOT EXISTS idx_campaign_jobs_status ON campaign_jobs (status, next_retry_at);

CREATE TABLE IF NOT EXISTS automation_config (
	id INTEGER PRIMARY KEY CHECK (id = 1),
	preset TEXT NOT NULL DEFAULT 'one_per_day',
	enabled INTEGER NOT NULL DEFAULT 0,
	require_approval INTEGER NOT NULL DEFAULT 1,
	timezone TEXT NOT NULL DEFAULT 'Asia/Phnom_Penh',
	times_json TEXT NOT NULL DEFAULT '["19:30"]',
	default_group_id TEXT NOT NULL DEFAULT '',
	default_destination_ids_json TEXT NOT NULL DEFAULT '[]',
	updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS automation_runs (
	id INTEGER PRIMARY KEY AUTOINCREMENT,
	run_type TEXT NOT NULL,
	topic TEXT NOT NULL DEFAULT '',
	status TEXT NOT NULL DEFAULT 'ok',
	steps_json TEXT NOT NULL DEFAULT '[]',
	project_slug TEXT NOT NULL DEFAULT '',
	campaign_id TEXT NOT NULL DEFAULT '',
	error_message TEXT NOT NULL DEFAULT '',
	started_at TEXT NOT NULL,
	finished_at TEXT NOT NULL DEFAULT ''
);

CREATE TABLE IF NOT EXISTS analytics_snapshots (
	id INTEGER PRIMARY KEY AUTOINCREMENT,
	destination_id TEXT NOT NULL,
	platform TEXT NOT NULL,
	account_name TEXT NOT NULL DEFAULT '',
	remote_post_id TEXT NOT NULL,
	title TEXT NOT NULL DEFAULT '',
	url TEXT NOT NULL DEFAULT '',
	views INTEGER NOT NULL DEFAULT 0,
	likes INTEGER NOT NULL DEFAULT 0,
	comments INTEGER NOT NULL DEFAULT 0,
	shares INTEGER NOT NULL DEFAULT 0,
	reach INTEGER NOT NULL DEFAULT 0,
	synced_at TEXT NOT NULL,
	UNIQUE(destination_id, remote_post_id)
);
`
	if err := db.execSQL(schema); err != nil {
		log.Printf("WARN: failed to init hub SQLite tables: %v", err)
		return
	}

	now := time.Now().UTC().Format(time.RFC3339)
	_ = db.execSQL(fmt.Sprintf(`
INSERT OR IGNORE INTO automation_config (id, preset, enabled, require_approval, timezone, times_json, default_group_id, default_destination_ids_json, updated_at)
VALUES (1, 'one_per_day', 0, 1, 'Asia/Phnom_Penh', '["19:30"]', '', '[]', %s);
`, sqlQuote(now)))

	// Safe idempotent column migrations for auto-video-generation worker settings
	migrations := []string{
		"ALTER TABLE automation_config ADD COLUMN auto_gen_enabled INTEGER NOT NULL DEFAULT 0;",
		"ALTER TABLE automation_config ADD COLUMN auto_gen_niche TEXT NOT NULL DEFAULT 'Khmer tech, AI tools, coding comedy & digital safety for Cambodia';",
		"ALTER TABLE automation_config ADD COLUMN auto_gen_style TEXT NOT NULL DEFAULT 'AI recommendation';",
		"ALTER TABLE automation_config ADD COLUMN auto_gen_format TEXT NOT NULL DEFAULT '9:16';",
		"ALTER TABLE automation_config ADD COLUMN auto_gen_duration TEXT NOT NULL DEFAULT '45-60s';",
		"ALTER TABLE automation_config ADD COLUMN auto_gen_daily_target INTEGER NOT NULL DEFAULT 1;",
		"ALTER TABLE automation_config ADD COLUMN auto_gen_schedule_after INTEGER NOT NULL DEFAULT 1;",
	}
	for _, m := range migrations {
		_ = db.execSQL(m)
	}
}

// SeedEnvDestinations imports .env Facebook/YouTube credentials as initial destinations if DB is empty.
func (s *Server) seedEnvDestinations() {
	if s.socialDB == nil || !s.socialDB.ready {
		return
	}
	existing, err := s.socialDB.ListDestinations()
	if err != nil || len(existing) > 0 {
		return
	}
	now := time.Now().UTC().Format(time.RFC3339)
	if s.cfg.Facebook.PageID != "" && s.cfg.Facebook.PageAccessToken != "" {
		enc, err := s.cipher.EncryptMap(map[string]string{
			"pageId":      s.cfg.Facebook.PageID,
			"accessToken": s.cfg.Facebook.PageAccessToken,
		})
		if err == nil {
			_ = s.socialDB.UpsertDestination(SocialDestination{
				ID:                 "dest_fb_env",
				Platform:           "facebook",
				Name:               "Facebook Page (.env)",
				Handle:             s.cfg.Facebook.PageID,
				AccountIdentifier:  s.cfg.Facebook.PageID,
				EncryptedCreds:     enc,
				HasCredentials:     true,
				CredentialHint:     maskSecret(s.cfg.Facebook.PageAccessToken),
				Enabled:            true,
				Status:             "unverified",
				PermissionsSummary: "Loaded from .env (click Check to verify)",
				CreatedAt:          now,
				UpdatedAt:          now,
			})
		}
	}
	if s.cfg.YouTube.ClientID != "" && s.cfg.YouTube.ClientSecret != "" && s.cfg.YouTube.RefreshToken != "" {
		enc, err := s.cipher.EncryptMap(map[string]string{
			"clientId":     s.cfg.YouTube.ClientID,
			"clientSecret": s.cfg.YouTube.ClientSecret,
			"refreshToken": s.cfg.YouTube.RefreshToken,
		})
		if err == nil {
			_ = s.socialDB.UpsertDestination(SocialDestination{
				ID:                 "dest_yt_env",
				Platform:           "youtube",
				Name:               "YouTube Channel (.env)",
				Handle:             "mine",
				AccountIdentifier:  "mine",
				EncryptedCreds:     enc,
				HasCredentials:     true,
				CredentialHint:     maskSecret(s.cfg.YouTube.RefreshToken),
				Enabled:            true,
				Status:             "unverified",
				PermissionsSummary: "Loaded from .env (click Check to verify)",
				CreatedAt:          now,
				UpdatedAt:          now,
			})
		}
	}
}

// reencryptLegacyDestinations automatically re-encrypts any SQLite destination rows
// that were encrypted with the legacy studio/.secret.key using the active STUDIO_ENCRYPTION_KEY.
func (s *Server) reencryptLegacyDestinations() {
	if s.socialDB == nil || !s.socialDB.ready || s.cipher == nil {
		return
	}
	dests, err := s.socialDB.ListDestinations()
	if err != nil {
		return
	}
	migrated := 0
	for _, d := range dests {
		if !s.cipher.NeedsMigration(d.EncryptedCreds) {
			continue
		}
		creds, err := s.cipher.DecryptMap(d.EncryptedCreds)
		if err != nil {
			continue
		}
		newEnc, err := s.cipher.EncryptMap(creds)
		if err != nil {
			continue
		}
		d.EncryptedCreds = newEnc
		if err := s.socialDB.UpsertDestination(d); err == nil {
			migrated++
		}
	}
	if migrated > 0 {
		log.Printf("Re-encrypted %d destination credential record(s) in studio/studio.db with STUDIO_ENCRYPTION_KEY (.env)", migrated)
	}
}

// --- Destinations CRUD ---

func (db *SocialDB) ListDestinations() ([]SocialDestination, error) {
	if db == nil || !db.ready {
		return []SocialDestination{}, nil
	}
	db.mu.Lock()
	defer db.mu.Unlock()

	raw, err := db.queryJSON(`
		SELECT id, platform, name, handle, account_identifier AS accountIdentifier,
		       encrypted_creds AS encryptedCreds, credential_hint AS credentialHint,
		       enabled AS enabledInt, status, permissions_summary AS permissionsSummary,
		       last_checked_at AS lastCheckedAt, last_error AS lastError,
		       created_at AS createdAt, updated_at AS updatedAt
		FROM social_destinations
		ORDER BY platform ASC, name ASC;
	`)
	if err != nil {
		return nil, err
	}
	var rows []struct {
		ID                 string `json:"id"`
		Platform           string `json:"platform"`
		Name               string `json:"name"`
		Handle             string `json:"handle"`
		AccountIdentifier  string `json:"accountIdentifier"`
		EncryptedCreds     string `json:"encryptedCreds"`
		CredentialHint     string `json:"credentialHint"`
		EnabledInt         int    `json:"enabledInt"`
		Status             string `json:"status"`
		PermissionsSummary string `json:"permissionsSummary"`
		LastCheckedAt      string `json:"lastCheckedAt"`
		LastError          string `json:"lastError"`
		CreatedAt          string `json:"createdAt"`
		UpdatedAt          string `json:"updatedAt"`
	}
	if err := json.Unmarshal(raw, &rows); err != nil {
		return nil, err
	}
	out := make([]SocialDestination, 0, len(rows))
	for _, r := range rows {
		out = append(out, SocialDestination{
			ID:                 r.ID,
			Platform:           r.Platform,
			Name:               r.Name,
			Handle:             r.Handle,
			AccountIdentifier:  r.AccountIdentifier,
			EncryptedCreds:     r.EncryptedCreds,
			HasCredentials:     strings.TrimSpace(r.EncryptedCreds) != "",
			CredentialHint:     r.CredentialHint,
			Enabled:            r.EnabledInt != 0,
			Status:             r.Status,
			PermissionsSummary: r.PermissionsSummary,
			LastCheckedAt:      r.LastCheckedAt,
			LastError:          r.LastError,
			CreatedAt:          r.CreatedAt,
			UpdatedAt:          r.UpdatedAt,
		})
	}
	return out, nil
}

func (db *SocialDB) GetDestination(id string) (*SocialDestination, error) {
	all, err := db.ListDestinations()
	if err != nil {
		return nil, err
	}
	for i := range all {
		if all[i].ID == id {
			return &all[i], nil
		}
	}
	return nil, fmt.Errorf("destination not found: %s", id)
}

func (db *SocialDB) UpsertDestination(d SocialDestination) error {
	if db == nil || !db.ready {
		return fmt.Errorf("database unavailable")
	}
	db.mu.Lock()
	defer db.mu.Unlock()

	now := time.Now().UTC().Format(time.RFC3339)
	if d.CreatedAt == "" {
		d.CreatedAt = now
	}
	d.UpdatedAt = now
	enabledInt := 0
	if d.Enabled {
		enabledInt = 1
	}
	if d.Status == "" {
		d.Status = "unverified"
	}

	q := fmt.Sprintf(`
INSERT OR REPLACE INTO social_destinations
(id, platform, name, handle, account_identifier, encrypted_creds, credential_hint, enabled, status, permissions_summary, last_checked_at, last_error, created_at, updated_at)
VALUES (%s, %s, %s, %s, %s, %s, %s, %d, %s, %s, %s, %s, %s, %s);
`,
		sqlQuote(d.ID), sqlQuote(d.Platform), sqlQuote(d.Name), sqlQuote(d.Handle),
		sqlQuote(d.AccountIdentifier), sqlQuote(d.EncryptedCreds), sqlQuote(d.CredentialHint),
		enabledInt, sqlQuote(d.Status), sqlQuote(d.PermissionsSummary),
		sqlQuote(d.LastCheckedAt), sqlQuote(d.LastError), sqlQuote(d.CreatedAt), sqlQuote(d.UpdatedAt),
	)
	return db.execSQL(q)
}

func (db *SocialDB) DeleteDestination(id string) error {
	if db == nil || !db.ready {
		return nil
	}
	db.mu.Lock()
	defer db.mu.Unlock()
	return db.execSQL(fmt.Sprintf("DELETE FROM social_destinations WHERE id = %s;", sqlQuote(id)))
}

// --- Destination Groups CRUD ---

func (db *SocialDB) ListDestinationGroups() ([]DestinationGroup, error) {
	if db == nil || !db.ready {
		return []DestinationGroup{}, nil
	}
	db.mu.Lock()
	defer db.mu.Unlock()

	raw, err := db.queryJSON(`
		SELECT id, name, description, destination_ids_json AS destinationIdsJson,
		       is_favorite AS isFavoriteInt, created_at AS createdAt, updated_at AS updatedAt
		FROM destination_groups
		ORDER BY is_favorite DESC, name ASC;
	`)
	if err != nil {
		return nil, err
	}
	var rows []struct {
		ID                 string `json:"id"`
		Name               string `json:"name"`
		Description        string `json:"description"`
		DestinationIDsJSON string `json:"destinationIdsJson"`
		IsFavoriteInt      int    `json:"isFavoriteInt"`
		CreatedAt          string `json:"createdAt"`
		UpdatedAt          string `json:"updatedAt"`
	}
	if err := json.Unmarshal(raw, &rows); err != nil {
		return nil, err
	}
	out := make([]DestinationGroup, 0, len(rows))
	for _, r := range rows {
		var ids []string
		_ = json.Unmarshal([]byte(r.DestinationIDsJSON), &ids)
		if ids == nil {
			ids = []string{}
		}
		out = append(out, DestinationGroup{
			ID:             r.ID,
			Name:           r.Name,
			Description:    r.Description,
			DestinationIDs: ids,
			IsFavorite:     r.IsFavoriteInt != 0,
			CreatedAt:      r.CreatedAt,
			UpdatedAt:      r.UpdatedAt,
		})
	}
	return out, nil
}

func (db *SocialDB) UpsertDestinationGroup(g DestinationGroup) error {
	if db == nil || !db.ready {
		return fmt.Errorf("database unavailable")
	}
	db.mu.Lock()
	defer db.mu.Unlock()

	now := time.Now().UTC().Format(time.RFC3339)
	if g.CreatedAt == "" {
		g.CreatedAt = now
	}
	g.UpdatedAt = now
	idsJSON, _ := json.Marshal(g.DestinationIDs)
	favInt := 0
	if g.IsFavorite {
		favInt = 1
	}
	q := fmt.Sprintf(`
INSERT OR REPLACE INTO destination_groups
(id, name, description, destination_ids_json, is_favorite, created_at, updated_at)
VALUES (%s, %s, %s, %s, %d, %s, %s);
`, sqlQuote(g.ID), sqlQuote(g.Name), sqlQuote(g.Description), sqlQuote(string(idsJSON)), favInt, sqlQuote(g.CreatedAt), sqlQuote(g.UpdatedAt))
	return db.execSQL(q)
}

func (db *SocialDB) DeleteDestinationGroup(id string) error {
	if db == nil || !db.ready {
		return nil
	}
	db.mu.Lock()
	defer db.mu.Unlock()
	return db.execSQL(fmt.Sprintf("DELETE FROM destination_groups WHERE id = %s;", sqlQuote(id)))
}

// --- Campaigns & Independent Jobs CRUD ---

func (db *SocialDB) CreateCampaignWithJobs(c PublishCampaign, jobs []CampaignJob) error {
	if db == nil || !db.ready {
		return fmt.Errorf("database unavailable")
	}
	db.mu.Lock()
	defer db.mu.Unlock()

	now := time.Now().UTC().Format(time.RFC3339)
	if c.CreatedAt == "" {
		c.CreatedAt = now
	}
	c.UpdatedAt = now
	useThumb := 0
	if c.UseThumbnail {
		useThumb = 1
	}
	ovJSON, _ := json.Marshal(c.PlatformOverrides)
	if len(ovJSON) == 0 {
		ovJSON = []byte("{}")
	}

	var b strings.Builder
	b.WriteString("BEGIN IMMEDIATE;\n")
	b.WriteString(fmt.Sprintf(`
INSERT INTO publish_campaigns
(id, project_slug, title, base_caption, first_comment, use_thumbnail, platform_overrides_json, scheduled_at, timezone, approval_status, status, created_at, updated_at)
VALUES (%s, %s, %s, %s, %s, %d, %s, %s, %s, %s, %s, %s, %s);
`,
		sqlQuote(c.ID), sqlQuote(c.ProjectSlug), sqlQuote(c.Title), sqlQuote(c.BaseCaption),
		sqlQuote(c.FirstComment), useThumb, sqlQuote(string(ovJSON)), sqlQuote(c.ScheduledAt),
		sqlQuote(c.Timezone), sqlQuote(c.ApprovalStatus), sqlQuote(c.Status),
		sqlQuote(c.CreatedAt), sqlQuote(c.UpdatedAt),
	))

	for _, j := range jobs {
		if j.CreatedAt == "" {
			j.CreatedAt = now
		}
		j.UpdatedAt = now
		if j.MaxAttempts <= 0 {
			j.MaxAttempts = 3
		}
		b.WriteString(fmt.Sprintf(`
INSERT OR IGNORE INTO campaign_jobs
(id, campaign_id, destination_id, platform, destination_name, idempotency_key, status, attempts, max_attempts, next_retry_at, remote_post_id, remote_url, error_message, published_at, created_at, updated_at)
VALUES (%s, %s, %s, %s, %s, %s, %s, %d, %d, %s, %s, %s, %s, %s, %s, %s);
`,
			sqlQuote(j.ID), sqlQuote(c.ID), sqlQuote(j.DestinationID), sqlQuote(j.Platform),
			sqlQuote(j.DestinationName), sqlQuote(j.IdempotencyKey), sqlQuote(j.Status),
			j.Attempts, j.MaxAttempts, sqlQuote(j.NextRetryAt), sqlQuote(j.RemotePostID),
			sqlQuote(j.RemoteURL), sqlQuote(j.ErrorMessage), sqlQuote(j.PublishedAt),
			sqlQuote(j.CreatedAt), sqlQuote(j.UpdatedAt),
		))
	}
	b.WriteString("COMMIT;\n")
	return db.execSQL(b.String())
}

func (db *SocialDB) ListCampaigns(limit int) ([]PublishCampaign, error) {
	if db == nil || !db.ready {
		return []PublishCampaign{}, nil
	}
	if limit <= 0 || limit > 200 {
		limit = 50
	}
	db.mu.Lock()
	defer db.mu.Unlock()

	raw, err := db.queryJSON(fmt.Sprintf(`
		SELECT id, project_slug AS projectSlug, title, base_caption AS baseCaption,
		       first_comment AS firstComment, use_thumbnail AS useThumbnailInt,
		       platform_overrides_json AS platformOverridesJson, scheduled_at AS scheduledAt,
		       timezone, approval_status AS approvalStatus, status,
		       created_at AS createdAt, updated_at AS updatedAt
		FROM publish_campaigns
		ORDER BY created_at DESC
		LIMIT %d;
	`, limit))
	if err != nil {
		return nil, err
	}
	var cRows []struct {
		ID                    string `json:"id"`
		ProjectSlug           string `json:"projectSlug"`
		Title                 string `json:"title"`
		BaseCaption           string `json:"baseCaption"`
		FirstComment          string `json:"firstComment"`
		UseThumbnailInt       int    `json:"useThumbnailInt"`
		PlatformOverridesJSON string `json:"platformOverridesJson"`
		ScheduledAt           string `json:"scheduledAt"`
		Timezone              string `json:"timezone"`
		ApprovalStatus        string `json:"approvalStatus"`
		Status                string `json:"status"`
		CreatedAt             string `json:"createdAt"`
		UpdatedAt             string `json:"updatedAt"`
	}
	if err := json.Unmarshal(raw, &cRows); err != nil {
		return nil, err
	}

	jRaw, err := db.queryJSON(`
		SELECT id, campaign_id AS campaignId, destination_id AS destinationId,
		       platform, destination_name AS destinationName, idempotency_key AS idempotencyKey,
		       status, attempts, max_attempts AS maxAttempts, next_retry_at AS nextRetryAt,
		       remote_post_id AS remotePostId, remote_url AS remoteUrl,
		       error_message AS errorMessage, published_at AS publishedAt,
		       created_at AS createdAt, updated_at AS updatedAt
		FROM campaign_jobs
		ORDER BY created_at ASC;
	`)
	if err != nil {
		return nil, err
	}
	var allJobs []CampaignJob
	_ = json.Unmarshal(jRaw, &allJobs)

	jobsByCampaign := make(map[string][]CampaignJob)
	for _, j := range allJobs {
		jobsByCampaign[j.CampaignID] = append(jobsByCampaign[j.CampaignID], j)
	}

	out := make([]PublishCampaign, 0, len(cRows))
	for _, r := range cRows {
		overrides := map[string]PlatformOverride{}
		_ = json.Unmarshal([]byte(r.PlatformOverridesJSON), &overrides)
		jobs := jobsByCampaign[r.ID]
		if jobs == nil {
			jobs = []CampaignJob{}
		}
		out = append(out, PublishCampaign{
			ID:                r.ID,
			ProjectSlug:       r.ProjectSlug,
			Title:             r.Title,
			BaseCaption:       r.BaseCaption,
			FirstComment:      r.FirstComment,
			UseThumbnail:      r.UseThumbnailInt != 0,
			PlatformOverrides: overrides,
			ScheduledAt:       r.ScheduledAt,
			Timezone:          r.Timezone,
			ApprovalStatus:    r.ApprovalStatus,
			Status:            r.Status,
			CreatedAt:         r.CreatedAt,
			UpdatedAt:         r.UpdatedAt,
			Jobs:              jobs,
		})
	}
	return out, nil
}

func (db *SocialDB) UpdateJob(j CampaignJob) error {
	if db == nil || !db.ready {
		return nil
	}
	db.mu.Lock()
	defer db.mu.Unlock()

	j.UpdatedAt = time.Now().UTC().Format(time.RFC3339)
	q := fmt.Sprintf(`
UPDATE campaign_jobs
SET status = %s, attempts = %d, next_retry_at = %s, remote_post_id = %s, remote_url = %s,
    error_message = %s, published_at = %s, updated_at = %s
WHERE id = %s;
`,
		sqlQuote(j.Status), j.Attempts, sqlQuote(j.NextRetryAt), sqlQuote(j.RemotePostID),
		sqlQuote(j.RemoteURL), sqlQuote(j.ErrorMessage), sqlQuote(j.PublishedAt),
		sqlQuote(j.UpdatedAt), sqlQuote(j.ID),
	)
	return db.execSQL(q)
}

func (db *SocialDB) UpdateCampaignStatus(id, approvalStatus, status string) error {
	if db == nil || !db.ready {
		return nil
	}
	db.mu.Lock()
	defer db.mu.Unlock()

	now := time.Now().UTC().Format(time.RFC3339)
	var sets []string
	if approvalStatus != "" {
		sets = append(sets, fmt.Sprintf("approval_status = %s", sqlQuote(approvalStatus)))
	}
	if status != "" {
		sets = append(sets, fmt.Sprintf("status = %s", sqlQuote(status)))
	}
	sets = append(sets, fmt.Sprintf("updated_at = %s", sqlQuote(now)))
	return db.execSQL(fmt.Sprintf("UPDATE publish_campaigns SET %s WHERE id = %s;", strings.Join(sets, ", "), sqlQuote(id)))
}

func (db *SocialDB) UpdateCampaignContent(id, title, baseCaption, firstComment, scheduledAt string) error {
	if db == nil || !db.ready {
		return fmt.Errorf("database unavailable")
	}
	db.mu.Lock()
	defer db.mu.Unlock()

	now := time.Now().UTC().Format(time.RFC3339)
	q := fmt.Sprintf(`
UPDATE publish_campaigns
SET title = %s, base_caption = %s, first_comment = %s, scheduled_at = %s, updated_at = %s
WHERE id = %s;
`, sqlQuote(title), sqlQuote(baseCaption), sqlQuote(firstComment), sqlQuote(scheduledAt), sqlQuote(now), sqlQuote(id))
	return db.execSQL(q)
}

func (db *SocialDB) DeleteCampaign(id string) error {
	if db == nil || !db.ready {
		return fmt.Errorf("database unavailable")
	}
	db.mu.Lock()
	defer db.mu.Unlock()

	q := fmt.Sprintf(`
BEGIN IMMEDIATE;
DELETE FROM campaign_jobs WHERE campaign_id = %s;
DELETE FROM publish_campaigns WHERE id = %s;
COMMIT;
`, sqlQuote(id), sqlQuote(id))
	return db.execSQL(q)
}

func (db *SocialDB) RecomputeCampaignStatus(campaignID string) error {
	campaigns, err := db.ListCampaigns(100)
	if err != nil {
		return err
	}
	for _, c := range campaigns {
		if c.ID != campaignID {
			continue
		}
		if c.ApprovalStatus == "canceled" {
			return db.UpdateCampaignStatus(campaignID, "canceled", "canceled")
		}
		total := len(c.Jobs)
		if total == 0 {
			return db.UpdateCampaignStatus(campaignID, "", "completed")
		}
		var okCount, failCount, activeCount int
		for _, j := range c.Jobs {
			switch j.Status {
			case "published", "scheduled_remote":
				okCount++
			case "failed":
				failCount++
			case "queued", "publishing":
				activeCount++
			}
		}
		nextStatus := "pending"
		if activeCount > 0 {
			nextStatus = "running"
		} else if okCount == total {
			nextStatus = "completed"
		} else if failCount == total {
			nextStatus = "failed"
		} else if okCount > 0 && failCount > 0 {
			nextStatus = "partial_failed"
		}
		return db.UpdateCampaignStatus(campaignID, "", nextStatus)
	}
	return nil
}

// --- Automation Config & Runs ---

func (db *SocialDB) GetAutomationConfig() (AutomationConfig, error) {
	def := AutomationConfig{
		Preset:                "one_per_day",
		Enabled:               false,
		RequireApproval:       true,
		Timezone:              "Asia/Phnom_Penh",
		Times:                 []string{"19:30"},
		DefaultDestinationIDs: []string{},
		AutoGenEnabled:        false,
		AutoGenNiche:          "Khmer tech, AI tools, coding comedy & digital safety for Cambodia",
		AutoGenStyle:          "AI recommendation",
		AutoGenFormat:         "9:16",
		AutoGenDuration:       "45-60s",
		AutoGenDailyTarget:    1,
		AutoGenScheduleAfter:  true,
	}
	if db == nil || !db.ready {
		return def, nil
	}
	db.mu.Lock()
	defer db.mu.Unlock()

	raw, err := db.queryJSON(`
		SELECT preset, enabled AS enabledInt, require_approval AS requireApprovalInt,
		       timezone, times_json AS timesJson, default_group_id AS defaultGroupId,
		       default_destination_ids_json AS defaultDestinationIdsJson,
		       auto_gen_enabled AS autoGenEnabledInt, auto_gen_niche AS autoGenNiche,
		       auto_gen_style AS autoGenStyle, auto_gen_format AS autoGenFormat,
		       auto_gen_duration AS autoGenDuration, auto_gen_daily_target AS autoGenDailyTarget,
		       auto_gen_schedule_after AS autoGenScheduleAfterInt, updated_at AS updatedAt
		FROM automation_config WHERE id = 1 LIMIT 1;
	`)
	if err != nil {
		return def, err
	}
	var rows []struct {
		Preset                  string `json:"preset"`
		EnabledInt              int    `json:"enabledInt"`
		RequireApprovalInt      int    `json:"requireApprovalInt"`
		Timezone                string `json:"timezone"`
		TimesJSON               string `json:"timesJson"`
		DefaultGroupID          string `json:"defaultGroupId"`
		DefaultDestinationIDsJS string `json:"defaultDestinationIdsJson"`
		AutoGenEnabledInt       int    `json:"autoGenEnabledInt"`
		AutoGenNiche            string `json:"autoGenNiche"`
		AutoGenStyle            string `json:"autoGenStyle"`
		AutoGenFormat           string `json:"autoGenFormat"`
		AutoGenDuration         string `json:"autoGenDuration"`
		AutoGenDailyTarget      int    `json:"autoGenDailyTarget"`
		AutoGenScheduleAfterInt int    `json:"autoGenScheduleAfterInt"`
		UpdatedAt               string `json:"updatedAt"`
	}
	if err := json.Unmarshal(raw, &rows); err != nil || len(rows) == 0 {
		return def, nil
	}
	r := rows[0]
	var times []string
	_ = json.Unmarshal([]byte(r.TimesJSON), &times)
	if len(times) == 0 {
		times = []string{"19:30"}
	}
	var destIDs []string
	_ = json.Unmarshal([]byte(r.DefaultDestinationIDsJS), &destIDs)
	if destIDs == nil {
		destIDs = []string{}
	}
	if r.AutoGenNiche == "" {
		r.AutoGenNiche = def.AutoGenNiche
	}
	if r.AutoGenStyle == "" {
		r.AutoGenStyle = def.AutoGenStyle
	}
	if r.AutoGenFormat == "" {
		r.AutoGenFormat = def.AutoGenFormat
	}
	if r.AutoGenDuration == "" {
		r.AutoGenDuration = def.AutoGenDuration
	}
	if r.AutoGenDailyTarget <= 0 {
		r.AutoGenDailyTarget = 1
	}
	return AutomationConfig{
		Preset:                r.Preset,
		Enabled:               r.EnabledInt != 0,
		RequireApproval:       r.RequireApprovalInt != 0,
		Timezone:              r.Timezone,
		Times:                 times,
		DefaultGroupID:        r.DefaultGroupID,
		DefaultDestinationIDs: destIDs,
		AutoGenEnabled:        r.AutoGenEnabledInt != 0,
		AutoGenNiche:          r.AutoGenNiche,
		AutoGenStyle:          r.AutoGenStyle,
		AutoGenFormat:         r.AutoGenFormat,
		AutoGenDuration:       r.AutoGenDuration,
		AutoGenDailyTarget:    r.AutoGenDailyTarget,
		AutoGenScheduleAfter:  r.AutoGenScheduleAfterInt != 0,
		UpdatedAt:             r.UpdatedAt,
	}, nil
}

func (db *SocialDB) SaveAutomationConfig(cfg AutomationConfig) error {
	if db == nil || !db.ready {
		return fmt.Errorf("database unavailable")
	}
	db.mu.Lock()
	defer db.mu.Unlock()

	now := time.Now().UTC().Format(time.RFC3339)
	if cfg.Timezone == "" {
		cfg.Timezone = "Asia/Phnom_Penh"
	}
	if len(cfg.Times) == 0 {
		cfg.Times = []string{"19:30"}
	}
	if strings.TrimSpace(cfg.AutoGenNiche) == "" {
		cfg.AutoGenNiche = "Khmer tech, AI tools, coding comedy & digital safety for Cambodia"
	}
	if strings.TrimSpace(cfg.AutoGenStyle) == "" {
		cfg.AutoGenStyle = "AI recommendation"
	}
	if strings.TrimSpace(cfg.AutoGenFormat) == "" {
		cfg.AutoGenFormat = "9:16"
	}
	if strings.TrimSpace(cfg.AutoGenDuration) == "" {
		cfg.AutoGenDuration = "45-60s"
	}
	if cfg.AutoGenDailyTarget <= 0 {
		cfg.AutoGenDailyTarget = 1
	}
	timesJSON, _ := json.Marshal(cfg.Times)
	destJSON, _ := json.Marshal(cfg.DefaultDestinationIDs)
	enInt, reqInt, autoGenInt, schedAfterInt := 0, 0, 0, 0
	if cfg.Enabled {
		enInt = 1
	}
	if cfg.RequireApproval {
		reqInt = 1
	}
	if cfg.AutoGenEnabled {
		autoGenInt = 1
	}
	if cfg.AutoGenScheduleAfter {
		schedAfterInt = 1
	}
	q := fmt.Sprintf(`
INSERT OR REPLACE INTO automation_config
(id, preset, enabled, require_approval, timezone, times_json, default_group_id, default_destination_ids_json,
 auto_gen_enabled, auto_gen_niche, auto_gen_style, auto_gen_format, auto_gen_duration, auto_gen_daily_target, auto_gen_schedule_after, updated_at)
VALUES (1, %s, %d, %d, %s, %s, %s, %s, %d, %s, %s, %s, %s, %d, %d, %s);
`,
		sqlQuote(cfg.Preset), enInt, reqInt, sqlQuote(cfg.Timezone), sqlQuote(string(timesJSON)), sqlQuote(cfg.DefaultGroupID), sqlQuote(string(destJSON)),
		autoGenInt, sqlQuote(cfg.AutoGenNiche), sqlQuote(cfg.AutoGenStyle), sqlQuote(cfg.AutoGenFormat), sqlQuote(cfg.AutoGenDuration), cfg.AutoGenDailyTarget, schedAfterInt, sqlQuote(now),
	)
	return db.execSQL(q)
}

func (db *SocialDB) InsertAutomationRun(r AutomationRun) error {
	if db == nil || !db.ready {
		return nil
	}
	db.mu.Lock()
	defer db.mu.Unlock()

	now := time.Now().UTC().Format(time.RFC3339)
	if r.StartedAt == "" {
		r.StartedAt = now
	}
	if r.FinishedAt == "" {
		r.FinishedAt = now
	}
	if r.StepsJSON == "" {
		r.StepsJSON = "[]"
	}
	q := fmt.Sprintf(`
INSERT INTO automation_runs (run_type, topic, status, steps_json, project_slug, campaign_id, error_message, started_at, finished_at)
VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s);
`, sqlQuote(r.RunType), sqlQuote(r.Topic), sqlQuote(r.Status), sqlQuote(r.StepsJSON), sqlQuote(r.ProjectSlug), sqlQuote(r.CampaignID), sqlQuote(r.ErrorMessage), sqlQuote(r.StartedAt), sqlQuote(r.FinishedAt))
	return db.execSQL(q)
}

func (db *SocialDB) ListAutomationRuns(limit int) ([]AutomationRun, error) {
	if db == nil || !db.ready {
		return []AutomationRun{}, nil
	}
	if limit <= 0 || limit > 100 {
		limit = 30
	}
	db.mu.Lock()
	defer db.mu.Unlock()

	raw, err := db.queryJSON(fmt.Sprintf(`
		SELECT id, run_type AS runType, topic, status, steps_json AS stepsJson,
		       project_slug AS projectSlug, campaign_id AS campaignId,
		       error_message AS errorMessage, started_at AS startedAt, finished_at AS finishedAt
		FROM automation_runs
		ORDER BY id DESC
		LIMIT %d;
	`, limit))
	if err != nil {
		return nil, err
	}
	var out []AutomationRun
	if err := json.Unmarshal(raw, &out); err != nil {
		return nil, err
	}
	return out, nil
}

// --- Analytics Snapshots (Cached in SQLite) ---

func (db *SocialDB) UpsertAnalyticsSnapshots(snaps []AnalyticsSnapshot) error {
	if db == nil || !db.ready || len(snaps) == 0 {
		return nil
	}
	db.mu.Lock()
	defer db.mu.Unlock()

	now := time.Now().UTC().Format(time.RFC3339)
	var b strings.Builder
	b.WriteString("BEGIN IMMEDIATE;\n")
	for _, s := range snaps {
		synced := s.SyncedAt
		if synced == "" {
			synced = now
		}
		b.WriteString(fmt.Sprintf(`
INSERT OR REPLACE INTO analytics_snapshots
(destination_id, platform, account_name, remote_post_id, title, url, views, likes, comments, shares, reach, synced_at)
VALUES (%s, %s, %s, %s, %s, %s, %d, %d, %d, %d, %d, %s);
`,
			sqlQuote(s.DestinationID), sqlQuote(s.Platform), sqlQuote(s.AccountName),
			sqlQuote(s.RemotePostID), sqlQuote(s.Title), sqlQuote(s.URL),
			s.Views, s.Likes, s.Comments, s.Shares, s.Reach, sqlQuote(synced),
		))
	}
	b.WriteString("COMMIT;\n")
	return db.execSQL(b.String())
}

func (db *SocialDB) ListAnalyticsSnapshots(platform string) ([]AnalyticsSnapshot, error) {
	if db == nil || !db.ready {
		return []AnalyticsSnapshot{}, nil
	}
	db.mu.Lock()
	defer db.mu.Unlock()

	where := ""
	if strings.TrimSpace(platform) != "" && platform != "all" {
		where = fmt.Sprintf("WHERE platform = %s", sqlQuote(platform))
	}
	raw, err := db.queryJSON(fmt.Sprintf(`
		SELECT id, destination_id AS destinationId, platform, account_name AS accountName,
		       remote_post_id AS remotePostId, title, url, views, likes, comments, shares, reach,
		       synced_at AS syncedAt
		FROM analytics_snapshots
		%s
		ORDER BY views DESC, likes DESC, synced_at DESC
		LIMIT 100;
	`, where))
	if err != nil {
		return nil, err
	}
	var out []AnalyticsSnapshot
	if err := json.Unmarshal(raw, &out); err != nil {
		return nil, err
	}
	return out, nil
}
