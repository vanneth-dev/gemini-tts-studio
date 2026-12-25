package youtube

import (
	"bytes"
	"context"
	"crypto/rand"
	"encoding/hex"
	"encoding/json"
	"fmt"
	"gemini-tts-studio/go/internal/config"
	"gemini-tts-studio/go/internal/crypto"
	"gemini-tts-studio/go/internal/db"
	"gemini-tts-studio/go/internal/httpjson"
	"gemini-tts-studio/go/internal/projects"
	"image"
	"image/draw"
	"image/jpeg"
	"image/png"
	"io"
	"math"
	"net/http"
	"net/url"
	"os"
	"path/filepath"
	"sort"
	"strconv"
	"strings"
	"time"
)

const (
	ytMaxUploadMemory   = 64 << 20
	ytMaxThumbnailBytes = 2 << 20
)

type Handler struct {
	cfg        config.AppConfig
	socialDB   *db.SocialDB
	cipher     *crypto.TokenCipher
	projects   *projects.Handler
	httpClient *http.Client
}

func NewHandler(cfg config.AppConfig, socialDB *db.SocialDB, cipher *crypto.TokenCipher, proj *projects.Handler, httpClient *http.Client) *Handler {
	return &Handler{cfg: cfg, socialDB: socialDB, cipher: cipher, projects: proj, httpClient: httpClient}
}

func (h *Handler) Register(mux *http.ServeMux) {
	mux.HandleFunc("GET /api/youtube/config", h.handleYouTubeConfig)
	mux.HandleFunc("GET /api/youtube/scheduled-videos", h.handleYouTubeListScheduled)
	mux.HandleFunc("POST /api/youtube/videos/schedule", h.handleYouTubeScheduleVideo)
	mux.HandleFunc("DELETE /api/youtube/videos/{videoId}", h.handleYouTubeDeleteVideo)
	mux.HandleFunc("GET /api/youtube/playlists", h.handleYouTubeListPlaylists)
	mux.HandleFunc("POST /api/youtube/playlists", h.handleYouTubeCreatePlaylist)
	mux.HandleFunc("POST /api/youtube/playlists/{playlistId}/items", h.handleYouTubeAddPlaylistItems)
	mux.HandleFunc("POST /api/youtube/playlists/{playlistId}/image", h.handleYouTubeUploadPlaylistImage)
	mux.HandleFunc("DELETE /api/youtube/playlists/{playlistId}", h.handleYouTubeDeletePlaylist)
}

type ytScheduleVideoJSONRequest struct {
	ProjectSlug   string   `json:"projectSlug"`
	Title         string   `json:"title"`
	Description   string   `json:"description"`
	FirstComment  string   `json:"firstComment,omitempty"`
	Tags          []string `json:"tags,omitempty"`
	CategoryID    string   `json:"categoryId,omitempty"`
	PublishAt     string   `json:"publishAt,omitempty"` // RFC3339 timestamp for scheduled publish
	PublishNow    bool     `json:"publishNow,omitempty"`
	PrivacyStatus string   `json:"privacyStatus,omitempty"` // public | unlisted | private (when publishNow=true)
	MadeForKids   bool     `json:"madeForKids,omitempty"`
	UseThumbnail  *bool    `json:"useThumbnail,omitempty"`
	AccessToken   string   `json:"accessToken,omitempty"`
}

type ytAPIErrorEnvelope struct {
	Error *struct {
		Code    int    `json:"code"`
		Message string `json:"message"`
	} `json:"error,omitempty"`
}

func (h *Handler) APIBase() string {
	base := strings.TrimRight(strings.TrimSpace(h.cfg.YouTube.APIBaseURL), "/")
	if base == "" {
		base = "https://www.googleapis.com"
	}
	return base
}

func (h *Handler) OAuthURL() string {
	u := strings.TrimSpace(h.cfg.YouTube.OAuthTokenURL)
	if u == "" {
		u = "https://oauth2.googleapis.com/token"
	}
	return u
}

func ParseError(body []byte, statusCode int) string {
	var env ytAPIErrorEnvelope
	if err := json.Unmarshal(body, &env); err == nil && env.Error != nil && env.Error.Message != "" {
		return fmt.Sprintf("YouTube API error (%d): %s", env.Error.Code, env.Error.Message)
	}
	var oauthErr struct {
		Error            string `json:"error"`
		ErrorDescription string `json:"error_description"`
	}
	if err := json.Unmarshal(body, &oauthErr); err == nil && oauthErr.Error != "" {
		if oauthErr.ErrorDescription != "" {
			return fmt.Sprintf("YouTube OAuth error (%s): %s", oauthErr.Error, oauthErr.ErrorDescription)
		}
		return "YouTube OAuth error: " + oauthErr.Error
	}
	text := strings.TrimSpace(string(body))
	if text == "" {
		return fmt.Sprintf("YouTube API returned HTTP %d", statusCode)
	}
	return fmt.Sprintf("YouTube API HTTP %d: %s", statusCode, text)
}

func detectImageContentType(filename string, data []byte) string {
	ext := strings.ToLower(filepath.Ext(filename))
	switch ext {
	case ".jpg", ".jpeg":
		return "image/jpeg"
	case ".png":
		return "image/png"
	case ".webp":
		return "image/webp"
	default:
		if ct := http.DetectContentType(data); strings.HasPrefix(ct, "image/") {
			return ct
		}
		return "image/png"
	}
}

func (h *Handler) uploadYouTubeThumbnail(ctx context.Context, videoID, token, filename string, imgBytes []byte) error {
	endpoint := fmt.Sprintf("%s/upload/youtube/v3/thumbnails/set?videoId=%s", h.APIBase(), url.QueryEscape(videoID))
	req, err := http.NewRequestWithContext(ctx, http.MethodPost, endpoint, bytes.NewReader(imgBytes))
	if err != nil {
		return err
	}
	req.Header.Set("Authorization", "Bearer "+token)
	req.Header.Set("Content-Type", detectImageContentType(filename, imgBytes))
	req.ContentLength = int64(len(imgBytes))

	resp, err := h.httpClient.Do(req)
	if err != nil {
		return err
	}
	defer resp.Body.Close()

	body, _ := io.ReadAll(io.LimitReader(resp.Body, 2<<20))
	if resp.StatusCode < 200 || resp.StatusCode >= 300 {
		return fmt.Errorf("%s", ParseError(body, resp.StatusCode))
	}
	return nil
}

func detectSRTLanguage(srtBytes []byte) (langCode, trackName string) {
	for _, r := range string(srtBytes) {
		if r >= 0x1780 && r <= 0x17FF {
			return "km", "Khmer"
		}
	}
	return "en", "English"
}

// UploadCaptions uploads an SRT subtitle track to a YouTube video via captions.insert (multipart/related).
// Requires the https://www.googleapis.com/auth/youtube.force-ssl OAuth scope.
func (h *Handler) UploadCaptions(ctx context.Context, videoID, accessToken string, srtBytes []byte) error {
	if strings.TrimSpace(videoID) == "" || len(bytes.TrimSpace(srtBytes)) == 0 {
		return nil
	}
	lang, name := detectSRTLanguage(srtBytes)
	metaJSON, err := json.Marshal(map[string]any{
		"snippet": map[string]any{
			"videoId":  videoID,
			"language": lang,
			"name":     name,
			"isDraft":  false,
		},
	})
	if err != nil {
		return err
	}

	var randBuf [16]byte
	_, _ = rand.Read(randBuf[:])
	boundary := "yt_captions_srt_" + hex.EncodeToString(randBuf[:])

	var body bytes.Buffer
	fmt.Fprintf(&body, "--%s\r\n", boundary)
	body.WriteString("Content-Type: application/json; charset=UTF-8\r\n\r\n")
	body.Write(metaJSON)
	body.WriteString("\r\n")
	fmt.Fprintf(&body, "--%s\r\n", boundary)
	body.WriteString("Content-Type: application/octet-stream\r\n\r\n")
	body.Write(srtBytes)
	fmt.Fprintf(&body, "\r\n--%s--\r\n", boundary)

	endpoint := h.APIBase() + "/upload/youtube/v3/captions?uploadType=multipart&part=snippet&sync=false"
	req, err := http.NewRequestWithContext(ctx, http.MethodPost, endpoint, &body)
	if err != nil {
		return err
	}
	req.Header.Set("Authorization", "Bearer "+accessToken)
	req.Header.Set("Content-Type", "multipart/related; boundary="+boundary)
	req.ContentLength = int64(body.Len())

	resp, err := h.httpClient.Do(req)
	if err != nil {
		return err
	}
	defer resp.Body.Close()

	respBody, _ := io.ReadAll(io.LimitReader(resp.Body, 2<<20))
	if resp.StatusCode < 200 || resp.StatusCode >= 300 {
		return fmt.Errorf("%s", ParseError(respBody, resp.StatusCode))
	}
	return nil
}

func (h *Handler) postYouTubeComment(ctx context.Context, videoID, token, text string) (string, error) {
	payload, err := json.Marshal(map[string]any{
		"snippet": map[string]any{
			"videoId": videoID,
			"topLevelComment": map[string]any{
				"snippet": map[string]any{
					"textOriginal": text,
				},
			},
		},
	})
	if err != nil {
		return "", err
	}
	endpoint := h.APIBase() + "/youtube/v3/commentThreads?part=snippet"
	req, err := http.NewRequestWithContext(ctx, http.MethodPost, endpoint, bytes.NewReader(payload))
	if err != nil {
		return "", err
	}
	req.Header.Set("Authorization", "Bearer "+token)
	req.Header.Set("Content-Type", "application/json; charset=UTF-8")

	resp, err := h.httpClient.Do(req)
	if err != nil {
		return "", err
	}
	defer resp.Body.Close()

	body, _ := io.ReadAll(io.LimitReader(resp.Body, 2<<20))
	if resp.StatusCode < 200 || resp.StatusCode >= 300 {
		return "", fmt.Errorf("%s", ParseError(body, resp.StatusCode))
	}
	var decoded map[string]any
	_ = json.Unmarshal(body, &decoded)
	id, _ := decoded["id"].(string)
	return id, nil
}

func (h *Handler) resolveYouTubeOAuthCreds() (clientID, clientSecret, refreshToken string, source string) {
	cfg := h.cfg.YouTube
	if cfg.ClientID != "" && cfg.ClientSecret != "" && cfg.RefreshToken != "" {
		return cfg.ClientID, cfg.ClientSecret, cfg.RefreshToken, "env"
	}
	if h.socialDB != nil && h.cipher != nil {
		if dests, err := h.socialDB.ListDestinations(); err == nil {
			// Prefer connected & enabled YouTube destinations first, then any enabled YouTube destination with credentials
			for _, pass := range []bool{true, false} {
				for _, d := range dests {
					if d.Platform != "youtube" || !d.Enabled || !d.HasCredentials {
						continue
					}
					if pass && d.Status != "connected" {
						continue
					}
					creds, err := h.cipher.DecryptMap(d.EncryptedCreds)
					if err != nil {
						continue
					}
					cid := strings.TrimSpace(creds["clientId"])
					csec := strings.TrimSpace(creds["clientSecret"])
					rtok := strings.TrimSpace(creds["refreshToken"])
					if cid != "" && csec != "" && rtok != "" {
						return cid, csec, rtok, "accounts:" + d.Name
					}
				}
			}
		}
	}
	return cfg.ClientID, cfg.ClientSecret, cfg.RefreshToken, ""
}

// resolveYouTubeAccessToken uses an explicit Bearer token override if provided,
// otherwise exchanges YOUTUBE_REFRESH_TOKEN (from .env or a connected YouTube account in /accounts) via Google OAuth2.
func (h *Handler) ResolveAccessToken(ctx context.Context, r *http.Request, bodyToken string) (string, error) {
	if tok := strings.TrimSpace(bodyToken); tok != "" {
		return tok, nil
	}
	if tok := strings.TrimSpace(r.Header.Get("X-YouTube-Access-Token")); tok != "" {
		return tok, nil
	}

	clientID, clientSecret, refreshToken, _ := h.resolveYouTubeOAuthCreds()
	if clientID == "" || clientSecret == "" || refreshToken == "" {
		return "", fmt.Errorf("YouTube OAuth credentials missing. Add a YouTube account in Accounts (/accounts), set YOUTUBE_CLIENT_ID/YOUTUBE_CLIENT_SECRET/YOUTUBE_REFRESH_TOKEN in .env, or provide an Access Token override")
	}

	form := url.Values{}
	form.Set("client_id", clientID)
	form.Set("client_secret", clientSecret)
	form.Set("refresh_token", refreshToken)
	form.Set("grant_type", "refresh_token")

	req, err := http.NewRequestWithContext(ctx, http.MethodPost, h.OAuthURL(), strings.NewReader(form.Encode()))
	if err != nil {
		return "", err
	}
	req.Header.Set("Content-Type", "application/x-www-form-urlencoded")

	resp, err := h.httpClient.Do(req)
	if err != nil {
		return "", err
	}
	defer resp.Body.Close()

	raw, _ := io.ReadAll(io.LimitReader(resp.Body, 1<<20))
	if resp.StatusCode < 200 || resp.StatusCode >= 300 {
		return "", fmt.Errorf("%s", ParseError(raw, resp.StatusCode))
	}

	var parsed struct {
		AccessToken string `json:"access_token"`
	}
	if err := json.Unmarshal(raw, &parsed); err != nil || parsed.AccessToken == "" {
		return "", fmt.Errorf("failed to parse YouTube OAuth access_token")
	}
	return parsed.AccessToken, nil
}

func (h *Handler) ytDoJSON(ctx context.Context, method, endpoint, accessToken string) (map[string]any, int, error) {
	req, err := http.NewRequestWithContext(ctx, method, endpoint, nil)
	if err != nil {
		return nil, http.StatusInternalServerError, err
	}
	req.Header.Set("Authorization", "Bearer "+accessToken)

	resp, err := h.httpClient.Do(req)
	if err != nil {
		return nil, http.StatusBadGateway, err
	}
	defer resp.Body.Close()

	raw, _ := io.ReadAll(io.LimitReader(resp.Body, 4<<20))
	if resp.StatusCode == http.StatusNoContent {
		return map[string]any{"ok": true}, http.StatusOK, nil
	}
	if resp.StatusCode < 200 || resp.StatusCode >= 300 {
		return nil, resp.StatusCode, fmt.Errorf("%s", ParseError(raw, resp.StatusCode))
	}

	var decoded map[string]any
	if len(bytes.TrimSpace(raw)) == 0 {
		return map[string]any{"ok": true}, resp.StatusCode, nil
	}
	if err := json.Unmarshal(raw, &decoded); err != nil {
		return nil, http.StatusBadGateway, fmt.Errorf("failed to parse YouTube response: %w", err)
	}
	return decoded, resp.StatusCode, nil
}

func (h *Handler) handleYouTubeConfig(w http.ResponseWriter, r *http.Request) {
	clientID, clientSecret, refreshToken, source := h.resolveYouTubeOAuthCreds()
	base := h.APIBase()
	configured := clientID != "" && clientSecret != "" && refreshToken != ""

	httpjson.Write(w, http.StatusOK, map[string]any{
		"configured":      configured,
		"source":          source,
		"hasClientId":     clientID != "",
		"hasClientSecret": clientSecret != "",
		"hasRefreshToken": refreshToken != "",
		"apiBaseUrl":      base,
		"oauthTokenUrl":   h.OAuthURL(),
		"endpoints": map[string]string{
			"upload":     base + "/upload/youtube/v3/videos?uploadType=resumable&part=snippet,status",
			"thumbnails": base + "/upload/youtube/v3/thumbnails/set",
			"videos":     base + "/youtube/v3/videos",
			"channels":   base + "/youtube/v3/channels",
		},
	})
}

func pickYouTubeThumbnailURL(snippet map[string]any, videoID string) string {
	if thumbs, ok := snippet["thumbnails"].(map[string]any); ok {
		for _, key := range []string{"maxres", "standard", "high", "medium", "default"} {
			if t, ok := thumbs[key].(map[string]any); ok {
				if u, _ := t["url"].(string); u != "" {
					return u
				}
			}
		}
	}
	if videoID != "" {
		return "https://i.ytimg.com/vi/" + videoID + "/hqdefault.jpg"
	}
	return ""
}

func sortYouTubeVideoEntries(entries []map[string]any) {
	sort.SliceStable(entries, func(i, j int) bool {
		pi, _ := entries[i]["publishAt"].(string)
		pj, _ := entries[j]["publishAt"].(string)
		if pi != "" && pj != "" {
			return pi < pj
		}
		if pi != "" {
			return true
		}
		if pj != "" {
			return false
		}
		pubI, _ := entries[i]["publishedAt"].(string)
		pubJ, _ := entries[j]["publishedAt"].(string)
		return pubI > pubJ
	})
}

func buildYouTubeEntryFromCache(c db.CachedSocialItem) map[string]any {
	entry := map[string]any{}
	if strings.TrimSpace(c.RawJSON) != "" && c.RawJSON != "{}" {
		_ = json.Unmarshal([]byte(c.RawJSON), &entry)
	}
	watchURL := c.URL
	if watchURL == "" {
		watchURL = "https://youtu.be/" + c.ItemID
	}
	thumbURL := c.ThumbnailURL
	if thumbURL == "" {
		if rawThumb, _ := entry["thumbnailUrl"].(string); rawThumb != "" {
			thumbURL = rawThumb
		} else if c.ItemID != "" {
			thumbURL = "https://i.ytimg.com/vi/" + c.ItemID + "/hqdefault.jpg"
		}
	}
	entry["id"] = c.ItemID
	entry["title"] = c.Title
	entry["description"] = c.Message
	entry["privacyStatus"] = c.Status
	entry["publishAt"] = c.PublishAt
	entry["watchUrl"] = watchURL
	entry["shortsUrl"] = "https://youtube.com/shorts/" + c.ItemID
	entry["thumbnailUrl"] = thumbURL
	if _, ok := entry["publishedAt"]; !ok {
		entry["publishedAt"] = ""
	}
	return entry
}

func (h *Handler) SyncEditToCache(videoID, title, description, publishAt string) {
	if h.socialDB == nil || strings.TrimSpace(videoID) == "" {
		return
	}
	existing, err := h.socialDB.GetCachedItem("youtube", videoID)
	var item db.CachedSocialItem
	if err == nil && existing != nil {
		item = *existing
	} else {
		item = db.CachedSocialItem{
			Platform:     "youtube",
			ItemID:       videoID,
			AccountID:    "mine",
			URL:          "https://youtu.be/" + videoID,
			ThumbnailURL: "https://i.ytimg.com/vi/" + videoID + "/hqdefault.jpg",
		}
	}
	if strings.TrimSpace(title) != "" {
		item.Title = strings.TrimSpace(title)
	}
	if strings.TrimSpace(description) != "" {
		item.Message = strings.TrimSpace(description)
	}
	if strings.TrimSpace(publishAt) != "" {
		item.PublishAt = strings.TrimSpace(publishAt)
		if pt, pErr := time.Parse(time.RFC3339, item.PublishAt); pErr == nil {
			item.ScheduledUnix = pt.Unix()
		}
	}
	entry := buildYouTubeEntryFromCache(item)
	if rawBytes, mErr := json.Marshal(entry); mErr == nil {
		item.RawJSON = string(rawBytes)
	}
	_ = h.socialDB.UpsertCacheItem(item)
}

func (h *Handler) handleYouTubeListScheduled(w http.ResponseWriter, r *http.Request) {
	refresh := strings.EqualFold(strings.TrimSpace(r.URL.Query().Get("refresh")), "true")

	// Default: serve directly from local SQLite cache (100% identical shape to YouTube API response)
	if !refresh {
		cached, lastSynced, err := h.socialDB.ListCachedItems("youtube")
		if err == nil {
			videos := make([]map[string]any, 0, len(cached))
			for _, c := range cached {
				videos = append(videos, buildYouTubeEntryFromCache(c))
			}
			sortYouTubeVideoEntries(videos)
			httpjson.Write(w, http.StatusOK, map[string]any{
				"ok":           true,
				"videos":       videos,
				"source":       "sqlite",
				"cached":       true,
				"lastSyncedAt": lastSynced,
			})
			return
		}
	}

	token, err := h.ResolveAccessToken(r.Context(), r, "")
	if err != nil {
		httpjson.Error(w, http.StatusBadRequest, err.Error())
		return
	}

	base := h.APIBase()
	chEndpoint := base + "/youtube/v3/channels?part=contentDetails,snippet&mine=true"
	chData, status, err := h.ytDoJSON(r.Context(), http.MethodGet, chEndpoint, token)
	if err != nil {
		_ = h.socialDB.InsertLog(db.PublishLogEntry{
			Platform:     "youtube",
			Action:       "sync",
			Status:       "error",
			ErrorMessage: err.Error(),
			Detail:       err.Error(),
		})
		httpjson.Error(w, status, err.Error())
		return
	}

	items, _ := chData["items"].([]any)
	if len(items) == 0 {
		syncedAt, _ := h.socialDB.ReplacePlatformCache("youtube", nil)
		httpjson.Write(w, http.StatusOK, map[string]any{"ok": true, "videos": []any{}, "source": "api", "cached": false, "lastSyncedAt": syncedAt})
		return
	}
	firstCh, _ := items[0].(map[string]any)
	chID, _ := firstCh["id"].(string)
	contentDetails, _ := firstCh["contentDetails"].(map[string]any)
	related, _ := contentDetails["relatedPlaylists"].(map[string]any)
	uploadsID, _ := related["uploads"].(string)
	if uploadsID == "" {
		syncedAt, _ := h.socialDB.ReplacePlatformCache("youtube", nil)
		httpjson.Write(w, http.StatusOK, map[string]any{"ok": true, "videos": []any{}, "source": "api", "cached": false, "lastSyncedAt": syncedAt})
		return
	}

	plEndpoint := fmt.Sprintf("%s/youtube/v3/playlistItems?part=contentDetails&maxResults=50&playlistId=%s", base, url.QueryEscape(uploadsID))
	plData, status, err := h.ytDoJSON(r.Context(), http.MethodGet, plEndpoint, token)
	if err != nil {
		httpjson.Error(w, status, err.Error())
		return
	}

	plItems, _ := plData["items"].([]any)
	var ids []string
	for _, rawItem := range plItems {
		m, _ := rawItem.(map[string]any)
		cd, _ := m["contentDetails"].(map[string]any)
		if vid, _ := cd["videoId"].(string); vid != "" {
			ids = append(ids, vid)
		}
	}
	if len(ids) == 0 {
		syncedAt, _ := h.socialDB.ReplacePlatformCache("youtube", nil)
		httpjson.Write(w, http.StatusOK, map[string]any{"ok": true, "videos": []any{}, "source": "api", "cached": false, "lastSyncedAt": syncedAt})
		return
	}

	vidEndpoint := fmt.Sprintf("%s/youtube/v3/videos?part=snippet,status,statistics,contentDetails&id=%s", base, url.QueryEscape(strings.Join(ids, ",")))
	vidData, status, err := h.ytDoJSON(r.Context(), http.MethodGet, vidEndpoint, token)
	if err != nil {
		httpjson.Error(w, status, err.Error())
		return
	}

	rawVideos, _ := vidData["items"].([]any)
	entries := make([]map[string]any, 0, len(rawVideos))
	cacheItems := make([]db.CachedSocialItem, 0, len(rawVideos))
	for _, rv := range rawVideos {
		v, _ := rv.(map[string]any)
		id, _ := v["id"].(string)
		snippet, _ := v["snippet"].(map[string]any)
		st, _ := v["status"].(map[string]any)
		stats, _ := v["statistics"].(map[string]any)
		cd, _ := v["contentDetails"].(map[string]any)

		title, _ := snippet["title"].(string)
		desc, _ := snippet["description"].(string)
		publishedAt, _ := snippet["publishedAt"].(string)
		categoryID, _ := snippet["categoryId"].(string)
		channelTitle, _ := snippet["channelTitle"].(string)
		channelID, _ := snippet["channelId"].(string)
		if channelID == "" {
			channelID = chID
		}
		var tags []string
		if rawTags, ok := snippet["tags"].([]any); ok {
			for _, rt := range rawTags {
				if ts, ok := rt.(string); ok && ts != "" {
					tags = append(tags, ts)
				}
			}
		}
		privacyStatus, _ := st["privacyStatus"].(string)
		publishAt, _ := st["publishAt"].(string)
		uploadStatus, _ := st["uploadStatus"].(string)
		duration, _ := cd["duration"].(string)
		viewCount, _ := stats["viewCount"].(string)
		likeCount, _ := stats["likeCount"].(string)
		commentCount, _ := stats["commentCount"].(string)
		watchURL := "https://youtu.be/" + id
		shortsURL := "https://youtube.com/shorts/" + id
		thumbURL := pickYouTubeThumbnailURL(snippet, id)

		entry := map[string]any{
			"id":            id,
			"title":         title,
			"description":   desc,
			"publishedAt":   publishedAt,
			"privacyStatus": privacyStatus,
			"publishAt":     publishAt,
			"uploadStatus":  uploadStatus,
			"categoryId":    categoryID,
			"tags":          tags,
			"channelId":     channelID,
			"channelTitle":  channelTitle,
			"thumbnailUrl":  thumbURL,
			"duration":      duration,
			"viewCount":     viewCount,
			"likeCount":     likeCount,
			"commentCount":  commentCount,
			"watchUrl":      watchURL,
			"shortsUrl":     shortsURL,
		}
		entries = append(entries, entry)

		var schedUnix int64
		if publishAt != "" {
			if pt, pErr := time.Parse(time.RFC3339, publishAt); pErr == nil {
				schedUnix = pt.Unix()
			}
		}
		rawJSONBytes, _ := json.Marshal(entry)
		cacheItems = append(cacheItems, db.CachedSocialItem{
			Platform:      "youtube",
			ItemID:        id,
			AccountID:     db.FirstNonEmpty(channelID, "mine"),
			Title:         title,
			Message:       desc,
			Status:        privacyStatus,
			ScheduledUnix: schedUnix,
			PublishAt:     publishAt,
			URL:           watchURL,
			ThumbnailURL:  thumbURL,
			RawJSON:       string(rawJSONBytes),
		})
	}

	sortYouTubeVideoEntries(entries)
	syncedAt, _ := h.socialDB.ReplacePlatformCache("youtube", cacheItems)
	_ = h.socialDB.InsertLog(db.PublishLogEntry{
		Platform: "youtube",
		Action:   "sync",
		Status:   "ok",
		Detail:   fmt.Sprintf("Synced %d videos (snippet, status, statistics, thumbnails) from YouTube API", len(cacheItems)),
	})

	httpjson.Write(w, http.StatusOK, map[string]any{
		"ok":           true,
		"videos":       entries,
		"source":       "api",
		"cached":       false,
		"lastSyncedAt": syncedAt,
	})
}

func (h *Handler) handleYouTubeScheduleVideo(w http.ResponseWriter, r *http.Request) {
	var (
		projectSlug   string
		title         string
		description   string
		firstComment  string
		tags          []string
		categoryID    string
		publishAt     string
		publishNow    bool
		privacyStatus string
		madeForKids   bool
		useThumbnail  = true
		bodyToken     string
		videoReader   io.Reader
		videoSize     int64
		thumbBytes    []byte
		thumbFilename string
		cleanup       func()
	)

	ct := strings.ToLower(r.Header.Get("Content-Type"))
	if strings.HasPrefix(ct, "multipart/form-data") {
		if err := r.ParseMultipartForm(ytMaxUploadMemory); err != nil {
			httpjson.Error(w, http.StatusBadRequest, "Failed to parse multipart form: "+err.Error())
			return
		}
		projectSlug = strings.TrimSpace(r.FormValue("projectSlug"))
		title = strings.TrimSpace(r.FormValue("title"))
		description = strings.TrimSpace(r.FormValue("description"))
		firstComment = strings.TrimSpace(r.FormValue("firstComment"))
		categoryID = strings.TrimSpace(r.FormValue("categoryId"))
		publishAt = strings.TrimSpace(r.FormValue("publishAt"))
		publishNow = strings.EqualFold(strings.TrimSpace(r.FormValue("publishNow")), "true")
		privacyStatus = strings.TrimSpace(r.FormValue("privacyStatus"))
		madeForKids = strings.EqualFold(strings.TrimSpace(r.FormValue("madeForKids")), "true")
		if rawUse := strings.TrimSpace(r.FormValue("useThumbnail")); rawUse != "" {
			useThumbnail = !strings.EqualFold(rawUse, "false")
		}
		bodyToken = r.FormValue("accessToken")
		if rawTags := strings.TrimSpace(r.FormValue("tags")); rawTags != "" {
			for _, t := range strings.Split(rawTags, ",") {
				if trimmed := strings.TrimSpace(t); trimmed != "" {
					tags = append(tags, trimmed)
				}
			}
		}

		// Optional custom thumbnail file
		if tf, th, err := r.FormFile("thumbnail"); err == nil {
			data, readErr := io.ReadAll(io.LimitReader(tf, ytMaxThumbnailBytes))
			_ = tf.Close()
			if readErr == nil && len(data) > 0 {
				thumbBytes = data
				thumbFilename = th.Filename
			}
		}

		if file, header, err := r.FormFile("video"); err == nil {
			videoReader = file
			videoSize = header.Size
			cleanup = func() { _ = file.Close() }
		} else if projectSlug != "" {
			videoPath, ok := h.projects.ResolveVideoPath(projectSlug)
			if !ok {
				httpjson.Error(w, http.StatusNotFound, "Rendered MP4 not found for project: "+projectSlug)
				return
			}
			f, err := os.Open(videoPath)
			if err != nil {
				httpjson.Error(w, http.StatusInternalServerError, "Failed to open project video: "+err.Error())
				return
			}
			info, err := f.Stat()
			if err != nil {
				_ = f.Close()
				httpjson.Error(w, http.StatusInternalServerError, "Failed to inspect project video: "+err.Error())
				return
			}
			videoReader = f
			videoSize = info.Size()
			cleanup = func() { _ = f.Close() }
		} else {
			httpjson.Error(w, http.StatusBadRequest, "Either 'video' file or 'projectSlug' is required.")
			return
		}
	} else {
		var req ytScheduleVideoJSONRequest
		if err := json.NewDecoder(io.LimitReader(r.Body, 2<<20)).Decode(&req); err != nil {
			httpjson.Error(w, http.StatusBadRequest, "Invalid JSON request body.")
			return
		}
		projectSlug = strings.TrimSpace(req.ProjectSlug)
		if projectSlug == "" {
			httpjson.Error(w, http.StatusBadRequest, "projectSlug is required (or upload an MP4 via multipart/form-data).")
			return
		}
		videoPath, ok := h.projects.ResolveVideoPath(projectSlug)
		if !ok {
			httpjson.Error(w, http.StatusNotFound, "Rendered MP4 not found for project: "+projectSlug)
			return
		}
		f, err := os.Open(videoPath)
		if err != nil {
			httpjson.Error(w, http.StatusInternalServerError, "Failed to open project video: "+err.Error())
			return
		}
		info, err := f.Stat()
		if err != nil {
			_ = f.Close()
			httpjson.Error(w, http.StatusInternalServerError, "Failed to inspect project video: "+err.Error())
			return
		}
		videoReader = f
		videoSize = info.Size()
		cleanup = func() { _ = f.Close() }

		title = strings.TrimSpace(req.Title)
		description = strings.TrimSpace(req.Description)
		firstComment = strings.TrimSpace(req.FirstComment)
		tags = req.Tags
		categoryID = strings.TrimSpace(req.CategoryID)
		publishAt = strings.TrimSpace(req.PublishAt)
		publishNow = req.PublishNow
		privacyStatus = strings.TrimSpace(req.PrivacyStatus)
		madeForKids = req.MadeForKids
		if req.UseThumbnail != nil {
			useThumbnail = *req.UseThumbnail
		}
		bodyToken = req.AccessToken
	}
	if cleanup != nil {
		defer cleanup()
	}

	// Auto-load project's output/thumbnail.png if enabled and no custom thumbnail uploaded
	if useThumbnail && len(thumbBytes) == 0 && projectSlug != "" {
		if thumbPath, ok := h.projects.ResolveThumbnailPath(projectSlug); ok {
			if data, err := os.ReadFile(thumbPath); err == nil && len(data) > 0 && len(data) <= ytMaxThumbnailBytes {
				thumbBytes = data
				thumbFilename = filepath.Base(thumbPath)
			}
		}
	}

	// Auto-load project's output/captions.srt if present
	var captionsBytes []byte
	if projectSlug != "" {
		if srtPath, ok := h.projects.ResolveCaptionsPath(projectSlug); ok {
			if data, err := os.ReadFile(srtPath); err == nil && len(bytes.TrimSpace(data)) > 0 {
				captionsBytes = data
			}
		}
	}

	if title == "" {
		httpjson.Error(w, http.StatusBadRequest, "Video title is required.")
		return
	}
	if categoryID == "" {
		categoryID = "28" // Science & Technology
	}

	token, err := h.ResolveAccessToken(r.Context(), r, bodyToken)
	if err != nil {
		httpjson.Error(w, http.StatusBadRequest, err.Error())
		return
	}

	statusObj := map[string]any{
		"selfDeclaredMadeForKids": madeForKids,
	}
	if publishNow {
		if privacyStatus != "public" && privacyStatus != "unlisted" && privacyStatus != "private" {
			privacyStatus = "public"
		}
		statusObj["privacyStatus"] = privacyStatus
	} else {
		parsedTime, err := time.Parse(time.RFC3339, publishAt)
		if err != nil {
			httpjson.Error(w, http.StatusBadRequest, "publishAt must be a valid RFC3339 timestamp (e.g. 2026-12-24T12:30:00Z).")
			return
		}
		if parsedTime.Before(time.Now().Add(5 * time.Minute)) {
			httpjson.Error(w, http.StatusBadRequest, "publishAt must be at least 5 minutes in the future.")
			return
		}
		// YouTube requires privacyStatus="private" alongside publishAt for scheduled publishing
		statusObj["privacyStatus"] = "private"
		statusObj["publishAt"] = parsedTime.UTC().Format(time.RFC3339)
	}

	snippetObj := map[string]any{
		"title":       title,
		"description": description,
		"categoryId":  categoryID,
	}
	if len(tags) > 0 {
		snippetObj["tags"] = tags
	}

	metaBody, err := json.Marshal(map[string]any{
		"snippet": snippetObj,
		"status":  statusObj,
	})
	if err != nil {
		httpjson.Error(w, http.StatusInternalServerError, err.Error())
		return
	}

	// Step 1: Initialize resumable upload session
	initURL := h.APIBase() + "/upload/youtube/v3/videos?uploadType=resumable&part=snippet,status"
	initReq, err := http.NewRequestWithContext(r.Context(), http.MethodPost, initURL, bytes.NewReader(metaBody))
	if err != nil {
		httpjson.Error(w, http.StatusInternalServerError, err.Error())
		return
	}
	initReq.Header.Set("Authorization", "Bearer "+token)
	initReq.Header.Set("Content-Type", "application/json; charset=UTF-8")
	initReq.Header.Set("X-Upload-Content-Length", strconv.FormatInt(videoSize, 10))
	initReq.Header.Set("X-Upload-Content-Type", "video/mp4")

	initResp, err := h.httpClient.Do(initReq)
	if err != nil {
		httpjson.Error(w, http.StatusBadGateway, "YouTube upload init failed: "+err.Error())
		return
	}
	initRespBody, _ := io.ReadAll(io.LimitReader(initResp.Body, 2<<20))
	_ = initResp.Body.Close()
	if initResp.StatusCode < 200 || initResp.StatusCode >= 300 {
		httpjson.Error(w, initResp.StatusCode, ParseError(initRespBody, initResp.StatusCode))
		return
	}

	uploadLocation := initResp.Header.Get("Location")
	if uploadLocation == "" {
		httpjson.Error(w, http.StatusBadGateway, "YouTube did not return a resumable upload Location header.")
		return
	}

	// Step 2: PUT the MP4 binary stream to YouTube's upload session URL
	putReq, err := http.NewRequestWithContext(r.Context(), http.MethodPut, uploadLocation, videoReader)
	if err != nil {
		httpjson.Error(w, http.StatusInternalServerError, err.Error())
		return
	}
	putReq.Header.Set("Authorization", "Bearer "+token)
	putReq.Header.Set("Content-Type", "video/mp4")
	putReq.ContentLength = videoSize

	putResp, err := h.httpClient.Do(putReq)
	if err != nil {
		httpjson.Error(w, http.StatusBadGateway, "YouTube binary upload failed: "+err.Error())
		return
	}
	putRespBody, _ := io.ReadAll(io.LimitReader(putResp.Body, 4<<20))
	_ = putResp.Body.Close()
	if putResp.StatusCode < 200 || putResp.StatusCode >= 300 {
		httpjson.Error(w, putResp.StatusCode, ParseError(putRespBody, putResp.StatusCode))
		return
	}

	var uploaded map[string]any
	if err := json.Unmarshal(putRespBody, &uploaded); err != nil {
		httpjson.Error(w, http.StatusBadGateway, "Failed to parse YouTube upload response: "+err.Error())
		return
	}

	videoID, _ := uploaded["id"].(string)

	// Step 3 (optional): Upload custom thumbnail via /upload/youtube/v3/thumbnails/set
	thumbnailUploaded := false
	thumbnailWarning := ""
	if useThumbnail && len(thumbBytes) > 0 && videoID != "" {
		if err := h.uploadYouTubeThumbnail(r.Context(), videoID, token, thumbFilename, thumbBytes); err != nil {
			thumbnailWarning = err.Error()
		} else {
			thumbnailUploaded = true
		}
	}

	// Step 3b (optional): Upload SRT closed captions via /upload/youtube/v3/captions
	captionsUploaded := false
	captionsWarning := ""
	if len(captionsBytes) > 0 && videoID != "" {
		if err := h.UploadCaptions(r.Context(), videoID, token, captionsBytes); err != nil {
			captionsWarning = err.Error()
		} else {
			captionsUploaded = true
		}
	}

	// Step 4: First comment is kept in post.txt for manual copy/paste and skipped on publish.
	_ = firstComment
	firstCommentID := ""
	firstCommentWarning := ""

	pubAtStr, _ := statusObj["publishAt"].(string)
	privStr, _ := statusObj["privacyStatus"].(string)
	var schedUnix int64
	if pubAtStr != "" {
		if pt, pErr := time.Parse(time.RFC3339, pubAtStr); pErr == nil {
			schedUnix = pt.Unix()
		}
	}
	if videoID != "" {
		watchURL := "https://youtu.be/" + videoID
		shortsURL := "https://youtube.com/shorts/" + videoID
		thumbURL := "https://i.ytimg.com/vi/" + videoID + "/hqdefault.jpg"
		nowISO := time.Now().UTC().Format(time.RFC3339)
		cacheEntry := map[string]any{
			"id":            videoID,
			"title":         title,
			"description":   description,
			"publishedAt":   nowISO,
			"privacyStatus": privStr,
			"publishAt":     pubAtStr,
			"uploadStatus":  "uploaded",
			"categoryId":    categoryID,
			"tags":          tags,
			"thumbnailUrl":  thumbURL,
			"watchUrl":      watchURL,
			"shortsUrl":     shortsURL,
		}
		rawJSONBytes, _ := json.Marshal(cacheEntry)
		_ = h.socialDB.UpsertCacheItem(db.CachedSocialItem{
			Platform:      "youtube",
			ItemID:        videoID,
			AccountID:     "mine",
			Title:         title,
			Message:       description,
			Status:        privStr,
			ScheduledUnix: schedUnix,
			PublishAt:     pubAtStr,
			URL:           watchURL,
			ThumbnailURL:  thumbURL,
			RawJSON:       string(rawJSONBytes),
		})
	}
	action := "schedule_video"
	if publishNow {
		action = "publish_video"
	}
	var detailParts []string
	if thumbnailWarning != "" {
		detailParts = append(detailParts, "thumb: "+thumbnailWarning)
	}
	if captionsUploaded {
		detailParts = append(detailParts, "cc: uploaded")
	} else if captionsWarning != "" {
		detailParts = append(detailParts, "cc: "+captionsWarning)
	}
	if firstCommentWarning != "" {
		detailParts = append(detailParts, "comment: "+firstCommentWarning)
	}
	_ = h.socialDB.InsertLog(db.PublishLogEntry{
		Platform:          "youtube",
		Action:            action,
		ProjectSlug:       projectSlug,
		RemoteID:          videoID,
		Title:             title,
		Caption:           description,
		ScheduledAt:       pubAtStr,
		Status:            "ok",
		ThumbnailUploaded: thumbnailUploaded,
		FirstCommentID:    firstCommentID,
		Detail:            strings.Join(detailParts, " | "),
	})

	respObj := map[string]any{
		"ok":                true,
		"videoId":           videoID,
		"watchUrl":          "https://youtu.be/" + videoID,
		"shortsUrl":         "https://youtube.com/shorts/" + videoID,
		"privacyStatus":     statusObj["privacyStatus"],
		"publishAt":         statusObj["publishAt"],
		"thumbnailUploaded": thumbnailUploaded,
		"captionsUploaded":  captionsUploaded,
		"raw":               uploaded,
	}
	if thumbnailWarning != "" {
		respObj["thumbnailWarning"] = thumbnailWarning
	}
	if captionsWarning != "" {
		respObj["captionsWarning"] = captionsWarning
	}
	if firstCommentID != "" {
		respObj["firstCommentId"] = firstCommentID
	}
	if firstCommentWarning != "" {
		respObj["firstCommentWarning"] = firstCommentWarning
	}
	httpjson.Write(w, http.StatusOK, respObj)
}

func (h *Handler) handleYouTubeDeleteVideo(w http.ResponseWriter, r *http.Request) {
	videoID := strings.TrimSpace(r.PathValue("videoId"))
	if videoID == "" {
		httpjson.Error(w, http.StatusBadRequest, "videoId is required.")
		return
	}
	token, err := h.ResolveAccessToken(r.Context(), r, "")
	if err != nil {
		httpjson.Error(w, http.StatusBadRequest, err.Error())
		return
	}

	endpoint := fmt.Sprintf("%s/youtube/v3/videos?id=%s", h.APIBase(), url.QueryEscape(videoID))
	_, status, err := h.ytDoJSON(r.Context(), http.MethodDelete, endpoint, token)
	if err != nil {
		httpjson.Error(w, status, err.Error())
		return
	}
	_ = h.socialDB.DeleteCacheItem("youtube", videoID)
	_ = h.socialDB.InsertLog(db.PublishLogEntry{
		Platform: "youtube",
		Action:   "delete",
		RemoteID: videoID,
		Status:   "ok",
	})
	httpjson.Write(w, http.StatusOK, map[string]any{
		"ok":      true,
		"videoId": videoID,
	})
}

func (h *Handler) ytPostJSON(ctx context.Context, endpoint, accessToken string, payload any) (map[string]any, int, error) {
	bodyBytes, err := json.Marshal(payload)
	if err != nil {
		return nil, http.StatusInternalServerError, err
	}
	req, err := http.NewRequestWithContext(ctx, http.MethodPost, endpoint, bytes.NewReader(bodyBytes))
	if err != nil {
		return nil, http.StatusInternalServerError, err
	}
	req.Header.Set("Authorization", "Bearer "+accessToken)
	req.Header.Set("Content-Type", "application/json; charset=UTF-8")

	resp, err := h.httpClient.Do(req)
	if err != nil {
		return nil, http.StatusBadGateway, err
	}
	defer resp.Body.Close()

	raw, _ := io.ReadAll(io.LimitReader(resp.Body, 4<<20))
	if resp.StatusCode < 200 || resp.StatusCode >= 300 {
		return nil, resp.StatusCode, fmt.Errorf("%s", ParseError(raw, resp.StatusCode))
	}
	var decoded map[string]any
	if len(bytes.TrimSpace(raw)) == 0 {
		return map[string]any{"ok": true}, resp.StatusCode, nil
	}
	if err := json.Unmarshal(raw, &decoded); err != nil {
		return nil, http.StatusBadGateway, fmt.Errorf("failed to parse YouTube response: %w", err)
	}
	return decoded, resp.StatusCode, nil
}

func (h *Handler) AddVideoToPlaylist(ctx context.Context, playlistID, videoID, accessToken string) (string, error) {
	endpoint := h.APIBase() + "/youtube/v3/playlistItems?part=snippet"
	payload := map[string]any{
		"snippet": map[string]any{
			"playlistId": playlistID,
			"resourceId": map[string]any{
				"kind":    "youtube#video",
				"videoId": videoID,
			},
		},
	}
	decoded, _, err := h.ytPostJSON(ctx, endpoint, accessToken, payload)
	if err != nil {
		return "", err
	}
	id, _ := decoded["id"].(string)
	return id, nil
}

func (h *Handler) handleYouTubeListPlaylists(w http.ResponseWriter, r *http.Request) {
	token, err := h.ResolveAccessToken(r.Context(), r, "")
	if err != nil {
		httpjson.Error(w, http.StatusBadRequest, err.Error())
		return
	}

	endpoint := h.APIBase() + "/youtube/v3/playlists?part=snippet,status,contentDetails&mine=true&maxResults=50"
	data, status, err := h.ytDoJSON(r.Context(), http.MethodGet, endpoint, token)
	if err != nil {
		httpjson.Error(w, status, err.Error())
		return
	}

	rawItems, _ := data["items"].([]any)
	playlists := make([]map[string]any, 0, len(rawItems))
	for _, ri := range rawItems {
		item, _ := ri.(map[string]any)
		id, _ := item["id"].(string)
		snippet, _ := item["snippet"].(map[string]any)
		st, _ := item["status"].(map[string]any)
		cd, _ := item["contentDetails"].(map[string]any)

		title, _ := snippet["title"].(string)
		desc, _ := snippet["description"].(string)
		publishedAt, _ := snippet["publishedAt"].(string)
		channelTitle, _ := snippet["channelTitle"].(string)
		privacyStatus, _ := st["privacyStatus"].(string)
		itemCount := 0
		if cnt, ok := cd["itemCount"].(float64); ok {
			itemCount = int(cnt)
		}
		thumbURL := pickYouTubeThumbnailURL(snippet, "")

		playlists = append(playlists, map[string]any{
			"id":            id,
			"title":         title,
			"description":   desc,
			"privacyStatus": privacyStatus,
			"itemCount":     itemCount,
			"publishedAt":   publishedAt,
			"channelTitle":  channelTitle,
			"thumbnailUrl":  thumbURL,
			"url":           "https://www.youtube.com/playlist?list=" + id,
		})
	}

	httpjson.Write(w, http.StatusOK, map[string]any{
		"ok":        true,
		"playlists": playlists,
	})
}

func (h *Handler) handleYouTubeCreatePlaylist(w http.ResponseWriter, r *http.Request) {
	var req struct {
		Title         string   `json:"title"`
		Description   string   `json:"description,omitempty"`
		PrivacyStatus string   `json:"privacyStatus,omitempty"`
		VideoIDs      []string `json:"videoIds,omitempty"`
		AccessToken   string   `json:"accessToken,omitempty"`
	}
	if err := json.NewDecoder(io.LimitReader(r.Body, 1<<20)).Decode(&req); err != nil {
		httpjson.Error(w, http.StatusBadRequest, "Invalid JSON request body.")
		return
	}
	title := strings.TrimSpace(req.Title)
	if title == "" {
		httpjson.Error(w, http.StatusBadRequest, "Playlist title is required.")
		return
	}
	privacy := strings.TrimSpace(strings.ToLower(req.PrivacyStatus))
	if privacy != "public" && privacy != "unlisted" && privacy != "private" {
		privacy = "public"
	}

	token, err := h.ResolveAccessToken(r.Context(), r, req.AccessToken)
	if err != nil {
		httpjson.Error(w, http.StatusBadRequest, err.Error())
		return
	}

	endpoint := h.APIBase() + "/youtube/v3/playlists?part=snippet,status"
	payload := map[string]any{
		"snippet": map[string]any{
			"title":       title,
			"description": strings.TrimSpace(req.Description),
		},
		"status": map[string]any{
			"privacyStatus": privacy,
		},
	}
	created, status, err := h.ytPostJSON(r.Context(), endpoint, token, payload)
	if err != nil {
		httpjson.Error(w, status, err.Error())
		return
	}

	playlistID, _ := created["id"].(string)
	addedCount := 0
	var failedVideos []map[string]string
	seen := make(map[string]bool)
	for _, rawVid := range req.VideoIDs {
		vid := strings.TrimSpace(rawVid)
		if vid == "" || seen[vid] || playlistID == "" {
			continue
		}
		seen[vid] = true
		if _, addErr := h.AddVideoToPlaylist(r.Context(), playlistID, vid, token); addErr != nil {
			failedVideos = append(failedVideos, map[string]string{
				"videoId": vid,
				"error":   addErr.Error(),
			})
		} else {
			addedCount++
		}
	}

	if h.socialDB != nil {
		_ = h.socialDB.InsertLog(db.PublishLogEntry{
			Platform: "youtube",
			Action:   "create_playlist",
			RemoteID: playlistID,
			Title:    title,
			Status:   "ok",
			Detail:   fmt.Sprintf("Created %s playlist (%d video(s) added)", privacy, addedCount),
		})
	}

	httpjson.Write(w, http.StatusOK, map[string]any{
		"ok": true,
		"playlist": map[string]any{
			"id":            playlistID,
			"title":         title,
			"description":   strings.TrimSpace(req.Description),
			"privacyStatus": privacy,
			"itemCount":     addedCount,
			"url":           "https://www.youtube.com/playlist?list=" + playlistID,
		},
		"addedCount":   addedCount,
		"failedVideos": failedVideos,
	})
}

func (h *Handler) handleYouTubeAddPlaylistItems(w http.ResponseWriter, r *http.Request) {
	playlistID := strings.TrimSpace(r.PathValue("playlistId"))
	if playlistID == "" {
		httpjson.Error(w, http.StatusBadRequest, "playlistId is required.")
		return
	}
	var req struct {
		VideoID     string   `json:"videoId,omitempty"`
		VideoIDs    []string `json:"videoIds,omitempty"`
		AccessToken string   `json:"accessToken,omitempty"`
	}
	if err := json.NewDecoder(io.LimitReader(r.Body, 1<<20)).Decode(&req); err != nil {
		httpjson.Error(w, http.StatusBadRequest, "Invalid JSON request body.")
		return
	}
	ids := make([]string, 0, len(req.VideoIDs)+1)
	seen := make(map[string]bool)
	if v := strings.TrimSpace(req.VideoID); v != "" {
		seen[v] = true
		ids = append(ids, v)
	}
	for _, raw := range req.VideoIDs {
		if v := strings.TrimSpace(raw); v != "" && !seen[v] {
			seen[v] = true
			ids = append(ids, v)
		}
	}
	if len(ids) == 0 {
		httpjson.Error(w, http.StatusBadRequest, "At least one videoId is required.")
		return
	}

	token, err := h.ResolveAccessToken(r.Context(), r, req.AccessToken)
	if err != nil {
		httpjson.Error(w, http.StatusBadRequest, err.Error())
		return
	}

	addedCount := 0
	var failed []map[string]string
	for _, vid := range ids {
		if _, addErr := h.AddVideoToPlaylist(r.Context(), playlistID, vid, token); addErr != nil {
			failed = append(failed, map[string]string{
				"videoId": vid,
				"error":   addErr.Error(),
			})
		} else {
			addedCount++
		}
	}

	if addedCount == 0 && len(failed) > 0 {
		httpjson.Error(w, http.StatusBadGateway, failed[0]["error"])
		return
	}

	httpjson.Write(w, http.StatusOK, map[string]any{
		"ok":           true,
		"playlistId":   playlistID,
		"addedCount":   addedCount,
		"failedVideos": failed,
	})
}

func (h *Handler) handleYouTubeDeletePlaylist(w http.ResponseWriter, r *http.Request) {
	playlistID := strings.TrimSpace(r.PathValue("playlistId"))
	if playlistID == "" {
		httpjson.Error(w, http.StatusBadRequest, "playlistId is required.")
		return
	}
	token, err := h.ResolveAccessToken(r.Context(), r, "")
	if err != nil {
		httpjson.Error(w, http.StatusBadRequest, err.Error())
		return
	}

	endpoint := fmt.Sprintf("%s/youtube/v3/playlists?id=%s", h.APIBase(), url.QueryEscape(playlistID))
	_, status, err := h.ytDoJSON(r.Context(), http.MethodDelete, endpoint, token)
	if err != nil {
		httpjson.Error(w, status, err.Error())
		return
	}
	if h.socialDB != nil {
		_ = h.socialDB.InsertLog(db.PublishLogEntry{
			Platform: "youtube",
			Action:   "delete_playlist",
			RemoteID: playlistID,
			Status:   "ok",
		})
	}
	httpjson.Write(w, http.StatusOK, map[string]any{
		"ok":         true,
		"playlistId": playlistID,
	})
}

const maxPlaylistImageBytes = 20 << 20 // 20 MiB

// normalizePlaylistImage ensures the image is JPEG or PNG and conforms to YouTube's 1:1 square requirement.
func normalizePlaylistImage(raw []byte, filename string) (outBytes []byte, contentType string, width int, height int, cropped bool, err error) {
	img, format, decErr := image.Decode(bytes.NewReader(raw))
	if decErr != nil {
		return nil, "", 0, 0, false, fmt.Errorf("unsupported or invalid image file (please upload JPG or PNG): %w", decErr)
	}
	b := img.Bounds()
	w, h := b.Dx(), b.Dy()
	if w <= 0 || h <= 0 {
		return nil, "", 0, 0, false, fmt.Errorf("image has invalid dimensions")
	}

	// YouTube playlistImages API requires 1:1 aspect ratio within 5% tolerance.
	maxDim := float64(w)
	if float64(h) > maxDim {
		maxDim = float64(h)
	}
	needsCrop := math.Abs(float64(w-h))/maxDim > 0.045
	isJPEGOrPNG := format == "jpeg" || format == "png"

	if !needsCrop && isJPEGOrPNG {
		ct := "image/jpeg"
		if format == "png" {
			ct = "image/png"
		}
		return raw, ct, w, h, false, nil
	}

	side := w
	if h < side {
		side = h
	}
	x0 := b.Min.X + (w-side)/2
	y0 := b.Min.Y + (h-side)/2
	square := image.NewRGBA(image.Rect(0, 0, side, side))
	draw.Draw(square, square.Bounds(), img, image.Pt(x0, y0), draw.Src)

	var buf bytes.Buffer
	ext := strings.ToLower(filepath.Ext(filename))
	if format == "png" || ext == ".png" {
		if encErr := png.Encode(&buf, square); encErr != nil {
			return nil, "", 0, 0, false, fmt.Errorf("failed to encode PNG: %w", encErr)
		}
		return buf.Bytes(), "image/png", side, side, needsCrop, nil
	}
	if encErr := jpeg.Encode(&buf, square, &jpeg.Options{Quality: 92}); encErr != nil {
		return nil, "", 0, 0, false, fmt.Errorf("failed to encode JPEG: %w", encErr)
	}
	return buf.Bytes(), "image/jpeg", side, side, needsCrop, nil
}

func (h *Handler) ytUploadPlaylistImageMultipart(ctx context.Context, method, endpoint, accessToken string, metaPayload any, imgContentType string, imgBytes []byte) (map[string]any, int, error) {
	metaJSON, err := json.Marshal(metaPayload)
	if err != nil {
		return nil, http.StatusInternalServerError, err
	}

	var randBuf [16]byte
	_, _ = rand.Read(randBuf[:])
	boundary := "yt_playlist_img_" + hex.EncodeToString(randBuf[:])

	var body bytes.Buffer
	fmt.Fprintf(&body, "--%s\r\n", boundary)
	body.WriteString("Content-Type: application/json; charset=UTF-8\r\n\r\n")
	body.Write(metaJSON)
	body.WriteString("\r\n")
	fmt.Fprintf(&body, "--%s\r\n", boundary)
	fmt.Fprintf(&body, "Content-Type: %s\r\n\r\n", imgContentType)
	body.Write(imgBytes)
	fmt.Fprintf(&body, "\r\n--%s--\r\n", boundary)

	req, err := http.NewRequestWithContext(ctx, method, endpoint, &body)
	if err != nil {
		return nil, http.StatusInternalServerError, err
	}
	req.Header.Set("Authorization", "Bearer "+accessToken)
	req.Header.Set("Content-Type", "multipart/related; boundary="+boundary)
	req.ContentLength = int64(body.Len())

	resp, err := h.httpClient.Do(req)
	if err != nil {
		return nil, http.StatusBadGateway, err
	}
	defer resp.Body.Close()

	raw, _ := io.ReadAll(io.LimitReader(resp.Body, 4<<20))
	if resp.StatusCode < 200 || resp.StatusCode >= 300 {
		return nil, resp.StatusCode, fmt.Errorf("%s", ParseError(raw, resp.StatusCode))
	}

	var decoded map[string]any
	if len(bytes.TrimSpace(raw)) == 0 {
		return map[string]any{"ok": true}, resp.StatusCode, nil
	}
	if err := json.Unmarshal(raw, &decoded); err != nil {
		return nil, http.StatusBadGateway, fmt.Errorf("failed to parse YouTube response: %w", err)
	}
	return decoded, resp.StatusCode, nil
}

func (h *Handler) findExistingYouTubePlaylistHeroImageID(ctx context.Context, playlistID, accessToken string) (string, error) {
	endpoint := fmt.Sprintf("%s/youtube/v3/playlistImages?part=snippet&parent=%s&maxResults=10", h.APIBase(), url.QueryEscape(playlistID))
	data, _, err := h.ytDoJSON(ctx, http.MethodGet, endpoint, accessToken)
	if err != nil {
		return "", err
	}
	items, _ := data["items"].([]any)
	var fallbackID string
	for _, raw := range items {
		item, _ := raw.(map[string]any)
		id, _ := item["id"].(string)
		if id == "" {
			continue
		}
		if fallbackID == "" {
			fallbackID = id
		}
		if snip, ok := item["snippet"].(map[string]any); ok {
			if t, _ := snip["type"].(string); strings.EqualFold(t, "hero") {
				return id, nil
			}
		}
	}
	return fallbackID, nil
}

func (h *Handler) handleYouTubeUploadPlaylistImage(w http.ResponseWriter, r *http.Request) {
	playlistID := strings.TrimSpace(r.PathValue("playlistId"))
	if playlistID == "" {
		httpjson.Error(w, http.StatusBadRequest, "playlistId is required.")
		return
	}
	if err := r.ParseMultipartForm(maxPlaylistImageBytes); err != nil {
		httpjson.Error(w, http.StatusBadRequest, "Failed to parse multipart form: "+err.Error())
		return
	}

	var (
		imgBytes []byte
		filename string
	)
	for _, field := range []string{"image", "photo", "thumbnail"} {
		f, h, err := r.FormFile(field)
		if err == nil {
			data, readErr := io.ReadAll(io.LimitReader(f, maxPlaylistImageBytes+1))
			_ = f.Close()
			if readErr != nil {
				httpjson.Error(w, http.StatusBadRequest, "Failed to read image upload: "+readErr.Error())
				return
			}
			if len(data) > maxPlaylistImageBytes {
				httpjson.Error(w, http.StatusBadRequest, "Image file exceeds 20 MB limit.")
				return
			}
			imgBytes = data
			filename = h.Filename
			break
		}
	}
	if len(imgBytes) == 0 {
		httpjson.Error(w, http.StatusBadRequest, "Image file is required (multipart field 'image').")
		return
	}

	normBytes, imgCT, width, height, cropped, err := normalizePlaylistImage(imgBytes, filename)
	if err != nil {
		httpjson.Error(w, http.StatusBadRequest, err.Error())
		return
	}

	token, err := h.ResolveAccessToken(r.Context(), r, r.FormValue("accessToken"))
	if err != nil {
		httpjson.Error(w, http.StatusBadRequest, err.Error())
		return
	}

	// Try playlistImages.insert first (POST /upload/youtube/v3/playlistImages?uploadType=multipart&part=snippet).
	// If a hero image already exists (409 imageTypeAlreadyExists), fetch its ID and call playlistImages.update (PUT).
	insertURL := h.APIBase() + "/upload/youtube/v3/playlistImages?uploadType=multipart&part=snippet"
	insertMeta := map[string]any{
		"snippet": map[string]any{
			"playlistId": playlistID,
			"type":       "hero",
		},
	}

	action := "insert"
	result, status, uploadErr := h.ytUploadPlaylistImageMultipart(r.Context(), http.MethodPost, insertURL, token, insertMeta, imgCT, normBytes)
	if uploadErr != nil && status == http.StatusConflict {
		existingID, listErr := h.findExistingYouTubePlaylistHeroImageID(r.Context(), playlistID, token)
		if listErr != nil || existingID == "" {
			msg := uploadErr.Error()
			if listErr != nil {
				msg = listErr.Error()
			}
			httpjson.Error(w, http.StatusBadGateway, "Playlist already has a cover image, but failed to look up its image ID for update: "+msg)
			return
		}
		// Per YouTube Data API v3 playlistImages.update spec: PUT with id only (no snippet, no part query param).
		updateURL := h.APIBase() + "/upload/youtube/v3/playlistImages?uploadType=multipart"
		updateMeta := map[string]any{
			"id": existingID,
		}
		action = "update"
		result, status, uploadErr = h.ytUploadPlaylistImageMultipart(r.Context(), http.MethodPut, updateURL, token, updateMeta, imgCT, normBytes)
	}

	if uploadErr != nil {
		if h.socialDB != nil {
			_ = h.socialDB.InsertLog(db.PublishLogEntry{
				Platform:     "youtube",
				Action:       "upload_playlist_image",
				RemoteID:     playlistID,
				Status:       "error",
				ErrorMessage: uploadErr.Error(),
				Detail:       uploadErr.Error(),
			})
		}
		httpjson.Error(w, status, uploadErr.Error())
		return
	}

	imageID, _ := result["id"].(string)
	if h.socialDB != nil {
		_ = h.socialDB.InsertLog(db.PublishLogEntry{
			Platform: "youtube",
			Action:   "upload_playlist_image",
			RemoteID: playlistID,
			Status:   "ok",
			Detail:   fmt.Sprintf("Uploaded playlist cover image (%s, %dx%d)", action, width, height),
		})
	}

	httpjson.Write(w, http.StatusOK, map[string]any{
		"ok":              true,
		"playlistId":      playlistID,
		"imageId":         imageID,
		"action":          action,
		"width":           width,
		"height":          height,
		"croppedToSquare": cropped,
	})
}
