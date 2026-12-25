package facebook

import (
	"bytes"
	"context"
	"encoding/json"
	"fmt"
	"gemini-tts-studio/go/internal/captionfmt"
	"gemini-tts-studio/go/internal/config"
	"gemini-tts-studio/go/internal/crypto"
	"gemini-tts-studio/go/internal/db"
	"gemini-tts-studio/go/internal/httpjson"
	"gemini-tts-studio/go/internal/projects"
	"io"
	"mime/multipart"
	"net/http"
	"net/url"
	"os"
	"path/filepath"
	"strconv"
	"strings"
	"time"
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
	mux.HandleFunc("GET /api/facebook/config", h.handleFacebookConfig)
	mux.HandleFunc("POST /api/facebook/pages/discover", h.handleFacebookDiscoverPages)
	mux.HandleFunc("POST /api/facebook/pages/sync", h.handleFacebookSyncPages)
	mux.HandleFunc("GET /api/facebook/scheduled-posts", h.handleFacebookListScheduled)
	mux.HandleFunc("POST /api/facebook/posts/schedule", h.handleFacebookSchedulePost)
	mux.HandleFunc("POST /api/facebook/reels/schedule", h.handleFacebookScheduleReel)
	mux.HandleFunc("GET /api/facebook/reels/status/{videoId}", h.handleFacebookReelStatus)
	mux.HandleFunc("GET /api/facebook/playlists", h.handleFacebookListPlaylists)
	mux.HandleFunc("DELETE /api/facebook/posts/{postId}", h.handleFacebookDeletePost)
}

const (
	fbMinLeadSeconds  = 10 * 60
	fbFeedMaxDays     = 30
	fbReelsMaxDays    = 29
	fbVideoMaxDays    = 180
	fbMaxUploadMemory = 64 << 20 // 64 MiB multipart form buffer
	maxThumbnailBytes = 10 << 20 // 10 MiB max thumbnail
)

type fbScheduleFeedRequest struct {
	Message              string `json:"message"`
	Link                 string `json:"link,omitempty"`
	FirstComment         string `json:"firstComment,omitempty"`
	ScheduledPublishTime int64  `json:"scheduledPublishTime,omitempty"`
	PublishNow           bool   `json:"publishNow,omitempty"`
	PageID               string `json:"pageId,omitempty"`
	AccessToken          string `json:"accessToken,omitempty"`
}

type fbScheduleReelJSONRequest struct {
	ProjectSlug          string `json:"projectSlug"`
	Title                string `json:"title,omitempty"`
	Description          string `json:"description"`
	FirstComment         string `json:"firstComment,omitempty"`
	ScheduledPublishTime int64  `json:"scheduledPublishTime,omitempty"`
	PublishNow           bool   `json:"publishNow,omitempty"`
	UseThumbnail         *bool  `json:"useThumbnail,omitempty"`
	PageID               string `json:"pageId,omitempty"`
	AccessToken          string `json:"accessToken,omitempty"`
}

type fbGraphErrorEnvelope struct {
	Error *struct {
		Message string `json:"message"`
		Type    string `json:"type"`
		Code    int    `json:"code"`
		Subcode int    `json:"error_subcode"`
	} `json:"error,omitempty"`
}

func (h *Handler) fbGraphRoot() string {
	base := strings.TrimRight(strings.TrimSpace(h.cfg.Facebook.GraphBaseURL), "/")
	if base == "" {
		base = "https://graph.facebook.com"
	}
	ver := strings.Trim(strings.TrimSpace(h.cfg.Facebook.GraphAPIVersion), "/")
	if ver == "" {
		ver = "v26.0"
	}
	return base + "/" + ver
}

func (h *Handler) resolveFacebookAccountFallback() (string, string) {
	if h.socialDB == nil || h.cipher == nil {
		return "", ""
	}
	dests, err := h.socialDB.ListDestinations()
	if err != nil {
		return "", ""
	}
	for _, pass := range []bool{true, false} {
		for _, d := range dests {
			if d.Platform != "facebook" || !d.Enabled || !d.HasCredentials {
				continue
			}
			if pass && d.Status != "connected" {
				continue
			}
			creds, err := h.cipher.DecryptMap(d.EncryptedCreds)
			if err != nil {
				continue
			}
			pid := db.FirstNonEmpty(creds["pageId"], d.AccountIdentifier)
			tok := strings.TrimSpace(creds["accessToken"])
			if pid != "" && tok != "" {
				return pid, tok
			}
		}
	}
	return "", ""
}

func (h *Handler) resolveFacebookCreds(r *http.Request, bodyPageID, bodyToken string) (string, string) {
	pageID := strings.TrimSpace(bodyPageID)
	if pageID == "" {
		pageID = strings.TrimSpace(r.Header.Get("X-Facebook-Page-Id"))
	}
	if pageID == "" {
		pageID = strings.TrimSpace(r.URL.Query().Get("pageId"))
	}
	if pageID == "" {
		pageID = h.cfg.Facebook.PageID
	}

	token := strings.TrimSpace(bodyToken)
	if token == "" {
		token = strings.TrimSpace(r.Header.Get("X-Facebook-Access-Token"))
	}
	if token == "" {
		token = h.cfg.Facebook.PageAccessToken
	}

	if pageID == "" || token == "" {
		fbPageID, fbToken := h.resolveFacebookAccountFallback()
		if pageID == "" {
			pageID = fbPageID
		}
		if token == "" {
			token = fbToken
		}
	}

	return pageID, token
}

func validateFacebookScheduleWindow(unixSec int64, maxDays int) error {
	now := time.Now().Unix()
	minAllowed := now + fbMinLeadSeconds
	maxAllowed := now + int64(maxDays)*24*60*60
	if unixSec < minAllowed {
		return fmt.Errorf("scheduledPublishTime must be at least 10 minutes in the future")
	}
	if unixSec > maxAllowed {
		return fmt.Errorf("scheduledPublishTime must be within %d days from now", maxDays)
	}
	return nil
}

func parseFBGraphError(body []byte, statusCode int) string {
	var env fbGraphErrorEnvelope
	if err := json.Unmarshal(body, &env); err == nil && env.Error != nil && env.Error.Message != "" {
		if env.Error.Code != 0 {
			return fmt.Sprintf("Facebook Graph API error (%d): %s", env.Error.Code, env.Error.Message)
		}
		return "Facebook Graph API error: " + env.Error.Message
	}
	text := strings.TrimSpace(string(body))
	if text == "" {
		return fmt.Sprintf("Facebook Graph API returned HTTP %d", statusCode)
	}
	return fmt.Sprintf("Facebook Graph API HTTP %d: %s", statusCode, text)
}

func (h *Handler) fbDoJSON(ctx context.Context, method, endpoint string, payload any) (map[string]any, int, error) {
	var bodyReader io.Reader
	if payload != nil {
		raw, err := json.Marshal(payload)
		if err != nil {
			return nil, http.StatusInternalServerError, err
		}
		bodyReader = bytes.NewReader(raw)
	}

	req, err := http.NewRequestWithContext(ctx, method, endpoint, bodyReader)
	if err != nil {
		return nil, http.StatusInternalServerError, err
	}
	if payload != nil {
		req.Header.Set("Content-Type", "application/json")
	}

	resp, err := h.httpClient.Do(req)
	if err != nil {
		return nil, http.StatusBadGateway, err
	}
	defer resp.Body.Close()

	respBytes, err := io.ReadAll(io.LimitReader(resp.Body, 4<<20))
	if err != nil {
		return nil, http.StatusBadGateway, err
	}
	if resp.StatusCode < 200 || resp.StatusCode >= 300 {
		return nil, resp.StatusCode, fmt.Errorf("%s", parseFBGraphError(respBytes, resp.StatusCode))
	}

	var decoded map[string]any
	if err := json.Unmarshal(respBytes, &decoded); err != nil {
		return nil, http.StatusBadGateway, fmt.Errorf("failed to parse Facebook response: %w", err)
	}
	return decoded, resp.StatusCode, nil
}

func (h *Handler) uploadFacebookVideoThumbnail(ctx context.Context, videoID, token, filename string, imgBytes []byte) error {
	var buf bytes.Buffer
	writer := multipart.NewWriter(&buf)
	_ = writer.WriteField("access_token", token)
	_ = writer.WriteField("is_preferred", "true")

	if strings.TrimSpace(filename) == "" {
		filename = "thumbnail.png"
	}
	part, err := writer.CreateFormFile("source", filepath.Base(filename))
	if err != nil {
		return err
	}
	if _, err := part.Write(imgBytes); err != nil {
		return err
	}
	if err := writer.Close(); err != nil {
		return err
	}

	endpoint := fmt.Sprintf("%s/%s/thumbnails", h.fbGraphRoot(), url.PathEscape(videoID))
	req, err := http.NewRequestWithContext(ctx, http.MethodPost, endpoint, &buf)
	if err != nil {
		return err
	}
	req.Header.Set("Content-Type", writer.FormDataContentType())

	resp, err := h.httpClient.Do(req)
	if err != nil {
		return err
	}
	defer resp.Body.Close()

	body, _ := io.ReadAll(io.LimitReader(resp.Body, 2<<20))
	if resp.StatusCode < 200 || resp.StatusCode >= 300 {
		return fmt.Errorf("%s", parseFBGraphError(body, resp.StatusCode))
	}
	return nil
}

func (h *Handler) postFacebookComment(ctx context.Context, objectID, token, message string) (string, error) {
	endpoint := fmt.Sprintf("%s/%s/comments", h.fbGraphRoot(), url.PathEscape(objectID))
	data, _, err := h.fbDoJSON(ctx, http.MethodPost, endpoint, map[string]any{
		"message":      message,
		"access_token": token,
	})
	if err != nil {
		return "", err
	}
	commentID, _ := data["id"].(string)
	return commentID, nil
}

func (h *Handler) handleFacebookConfig(w http.ResponseWriter, r *http.Request) {
	root := h.fbGraphRoot()
	pageID, token := h.resolveFacebookCreds(r, "", "")
	pageTokenSet := token != ""
	pageRef := pageID
	if pageRef == "" {
		pageRef = "{page-id}"
	}

	httpjson.Write(w, http.StatusOK, map[string]any{
		"configured":      pageID != "" && pageTokenSet,
		"hasPageId":       pageID != "",
		"hasAccessToken":  pageTokenSet,
		"pageId":          pageID,
		"graphBaseUrl":    h.cfg.Facebook.GraphBaseURL,
		"graphApiVersion": h.cfg.Facebook.GraphAPIVersion,
		"endpoints": map[string]string{
			"feed":           fmt.Sprintf("%s/%s/feed", root, pageRef),
			"scheduledPosts": fmt.Sprintf("%s/%s/scheduled_posts", root, pageRef),
			"videoReels":     fmt.Sprintf("%s/%s/video_reels", root, pageRef),
		},
	})
}

func (h *Handler) handleFacebookListScheduled(w http.ResponseWriter, r *http.Request) {
	refresh := strings.EqualFold(strings.TrimSpace(r.URL.Query().Get("refresh")), "true")
	pageID, token := h.resolveFacebookCreds(r, "", "")

	// Default: serve directly from local SQLite cache to save Facebook API calls
	if !refresh {
		cached, lastSynced, err := h.socialDB.ListCachedItems("facebook")
		if err == nil {
			posts := make([]map[string]any, 0, len(cached))
			for _, c := range cached {
				posts = append(posts, map[string]any{
					"id":                     c.ItemID,
					"message":                c.Message,
					"scheduled_publish_time": c.ScheduledUnix,
					"permalink_url":          c.URL,
					"full_picture":           c.ThumbnailURL,
					"created_time":           c.SyncedAt,
				})
			}
			httpjson.Write(w, http.StatusOK, map[string]any{
				"ok":           true,
				"pageId":       pageID,
				"posts":        posts,
				"source":       "sqlite",
				"cached":       true,
				"lastSyncedAt": lastSynced,
			})
			return
		}
	}

	if pageID == "" || token == "" {
		httpjson.Error(w, http.StatusBadRequest, "Facebook Page ID and Page Access Token are required. Set FACEBOOK_PAGE_ID and FACEBOOK_PAGE_ACCESS_TOKEN in .env or provide override credentials.")
		return
	}

	params := url.Values{}
	params.Set("fields", "id,message,created_time,scheduled_publish_time,permalink_url,full_picture")
	params.Set("limit", "50")
	params.Set("access_token", token)

	endpoint := fmt.Sprintf("%s/%s/scheduled_posts?%s", h.fbGraphRoot(), url.PathEscape(pageID), params.Encode())
	data, status, err := h.fbDoJSON(r.Context(), http.MethodGet, endpoint, nil)
	if err != nil {
		_ = h.socialDB.InsertLog(db.PublishLogEntry{
			Platform: "facebook",
			Action:   "sync",
			Status:   "error",
			Detail:   err.Error(),
		})
		httpjson.Error(w, status, err.Error())
		return
	}

	rawList, _ := data["data"].([]any)
	cacheItems := make([]db.CachedSocialItem, 0, len(rawList))
	for _, raw := range rawList {
		m, _ := raw.(map[string]any)
		id, _ := m["id"].(string)
		if id == "" {
			continue
		}
		msg, _ := m["message"].(string)
		permalink, _ := m["permalink_url"].(string)
		pic, _ := m["full_picture"].(string)
		var schedUnix int64
		if v, ok := m["scheduled_publish_time"].(float64); ok {
			schedUnix = int64(v)
		}
		rawJSONBytes, _ := json.Marshal(m)
		cacheItems = append(cacheItems, db.CachedSocialItem{
			Platform:      "facebook",
			ItemID:        id,
			AccountID:     pageID,
			Message:       msg,
			Status:        "scheduled",
			ScheduledUnix: schedUnix,
			URL:           permalink,
			ThumbnailURL:  pic,
			RawJSON:       string(rawJSONBytes),
		})
	}
	syncedAt, _ := h.socialDB.ReplacePlatformCache("facebook", cacheItems)
	_ = h.socialDB.InsertLog(db.PublishLogEntry{
		Platform: "facebook",
		Action:   "sync",
		Status:   "ok",
		Detail:   fmt.Sprintf("Synced %d scheduled posts from Facebook API", len(cacheItems)),
	})

	httpjson.Write(w, http.StatusOK, map[string]any{
		"ok":           true,
		"pageId":       pageID,
		"posts":        data["data"],
		"paging":       data["paging"],
		"source":       "api",
		"cached":       false,
		"lastSyncedAt": syncedAt,
	})
}

func (h *Handler) handleFacebookSchedulePost(w http.ResponseWriter, r *http.Request) {
	var req fbScheduleFeedRequest
	if err := json.NewDecoder(io.LimitReader(r.Body, 2<<20)).Decode(&req); err != nil {
		httpjson.Error(w, http.StatusBadRequest, "Invalid JSON request body.")
		return
	}

	pageID, token := h.resolveFacebookCreds(r, req.PageID, req.AccessToken)
	if pageID == "" || token == "" {
		httpjson.Error(w, http.StatusBadRequest, "Facebook Page ID and Page Access Token are required. Configure them in .env or override credentials.")
		return
	}

	req.Message = captionfmt.FormatForPlatform(req.Message, "facebook")
	req.Link = strings.TrimSpace(req.Link)
	if req.Message == "" && req.Link == "" {
		httpjson.Error(w, http.StatusBadRequest, "Either message or link is required.")
		return
	}

	payload := map[string]any{
		"access_token": token,
	}
	if req.Message != "" {
		payload["message"] = req.Message
	}
	if req.Link != "" {
		payload["link"] = req.Link
	}

	if req.PublishNow {
		payload["published"] = true
	} else {
		if err := validateFacebookScheduleWindow(req.ScheduledPublishTime, fbFeedMaxDays); err != nil {
			httpjson.Error(w, http.StatusBadRequest, err.Error())
			return
		}
		payload["published"] = false
		payload["scheduled_publish_time"] = req.ScheduledPublishTime
	}

	endpoint := fmt.Sprintf("%s/%s/feed", h.fbGraphRoot(), url.PathEscape(pageID))
	result, status, err := h.fbDoJSON(r.Context(), http.MethodPost, endpoint, payload)
	if err != nil {
		httpjson.Error(w, status, err.Error())
		return
	}

	postID, _ := result["id"].(string)
	// First comment is kept in post.txt for manual copy/paste and skipped on publish.
	_ = req.FirstComment
	firstCommentID := ""
	firstCommentWarning := ""

	if !req.PublishNow && postID != "" {
		_ = h.socialDB.UpsertCacheItem(db.CachedSocialItem{
			Platform:      "facebook",
			ItemID:        postID,
			AccountID:     pageID,
			Message:       req.Message,
			Status:        "scheduled",
			ScheduledUnix: req.ScheduledPublishTime,
			URL:           req.Link,
		})
	}
	action := "schedule_feed"
	schedStr := ""
	if req.PublishNow {
		action = "publish_feed"
	} else if req.ScheduledPublishTime > 0 {
		schedStr = time.Unix(req.ScheduledPublishTime, 0).UTC().Format(time.RFC3339)
	}
	_ = h.socialDB.InsertLog(db.PublishLogEntry{
		Platform:       "facebook",
		Action:         action,
		RemoteID:       postID,
		Caption:        req.Message,
		ScheduledAt:    schedStr,
		Status:         "ok",
		FirstCommentID: firstCommentID,
		Detail:         firstCommentWarning,
	})

	respObj := map[string]any{
		"ok":                   true,
		"postId":               result["id"],
		"pageId":               pageID,
		"published":            req.PublishNow,
		"scheduledPublishTime": req.ScheduledPublishTime,
		"raw":                  result,
	}
	if firstCommentID != "" {
		respObj["firstCommentId"] = firstCommentID
	}
	if firstCommentWarning != "" {
		respObj["firstCommentWarning"] = firstCommentWarning
	}
	httpjson.Write(w, http.StatusOK, respObj)
}

func (h *Handler) handleFacebookScheduleReel(w http.ResponseWriter, r *http.Request) {
	var (
		projectSlug          string
		title                string
		description          string
		firstComment         string
		scheduledPublishTime int64
		publishNow           bool
		useThumbnail         = true
		bodyPageID           string
		bodyToken            string
		videoPath            string
		videoReader          io.Reader
		videoSize            int64
		thumbBytes           []byte
		thumbFilename        string
		cleanup              func()
	)

	ct := strings.ToLower(r.Header.Get("Content-Type"))
	if strings.HasPrefix(ct, "multipart/form-data") {
		if err := r.ParseMultipartForm(fbMaxUploadMemory); err != nil {
			httpjson.Error(w, http.StatusBadRequest, "Failed to parse multipart form: "+err.Error())
			return
		}
		projectSlug = strings.TrimSpace(r.FormValue("projectSlug"))
		title = strings.TrimSpace(r.FormValue("title"))
		description = strings.TrimSpace(r.FormValue("description"))
		firstComment = strings.TrimSpace(r.FormValue("firstComment"))
		publishNow = strings.EqualFold(strings.TrimSpace(r.FormValue("publishNow")), "true")
		if rawUse := strings.TrimSpace(r.FormValue("useThumbnail")); rawUse != "" {
			useThumbnail = !strings.EqualFold(rawUse, "false")
		}
		bodyPageID = r.FormValue("pageId")
		bodyToken = r.FormValue("accessToken")
		if rawTime := strings.TrimSpace(r.FormValue("scheduledPublishTime")); rawTime != "" {
			parsed, err := strconv.ParseInt(rawTime, 10, 64)
			if err != nil {
				httpjson.Error(w, http.StatusBadRequest, "scheduledPublishTime must be a valid Unix timestamp in seconds.")
				return
			}
			scheduledPublishTime = parsed
		}

		// Optional custom thumbnail file
		if tf, th, err := r.FormFile("thumbnail"); err == nil {
			data, readErr := io.ReadAll(io.LimitReader(tf, maxThumbnailBytes))
			_ = tf.Close()
			if readErr == nil && len(data) > 0 {
				thumbBytes = data
				thumbFilename = th.Filename
			}
		}

		if file, header, err := r.FormFile("video"); err == nil {
			tmpFile, tmpErr := os.CreateTemp("", "fb-upload-*.mp4")
			if tmpErr != nil {
				_ = file.Close()
				httpjson.Error(w, http.StatusInternalServerError, "Failed to buffer uploaded video: "+tmpErr.Error())
				return
			}
			written, copyErr := io.Copy(tmpFile, file)
			_ = file.Close()
			if copyErr != nil {
				_ = tmpFile.Close()
				_ = os.Remove(tmpFile.Name())
				httpjson.Error(w, http.StatusInternalServerError, "Failed to read uploaded video: "+copyErr.Error())
				return
			}
			if _, seekErr := tmpFile.Seek(0, io.SeekStart); seekErr != nil {
				_ = tmpFile.Close()
				_ = os.Remove(tmpFile.Name())
				httpjson.Error(w, http.StatusInternalServerError, "Failed to rewind uploaded video: "+seekErr.Error())
				return
			}
			videoPath = tmpFile.Name()
			videoReader = tmpFile
			videoSize = written
			if videoSize == 0 {
				videoSize = header.Size
			}
			cleanup = func() {
				_ = tmpFile.Close()
				_ = os.Remove(tmpFile.Name())
			}
		} else if projectSlug != "" {
			resolvedPath, ok := h.projects.ResolveVideoPath(projectSlug)
			if !ok {
				httpjson.Error(w, http.StatusNotFound, "Rendered MP4 not found for project: "+projectSlug)
				return
			}
			f, err := os.Open(resolvedPath)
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
			videoPath = resolvedPath
			videoReader = f
			videoSize = info.Size()
			cleanup = func() { _ = f.Close() }
		} else {
			httpjson.Error(w, http.StatusBadRequest, "Either 'video' file or 'projectSlug' is required.")
			return
		}
	} else {
		var req fbScheduleReelJSONRequest
		if err := json.NewDecoder(io.LimitReader(r.Body, 2<<20)).Decode(&req); err != nil {
			httpjson.Error(w, http.StatusBadRequest, "Invalid JSON request body.")
			return
		}
		projectSlug = strings.TrimSpace(req.ProjectSlug)
		if projectSlug == "" {
			httpjson.Error(w, http.StatusBadRequest, "projectSlug is required (or upload an MP4 via multipart/form-data).")
			return
		}
		resolvedPath, ok := h.projects.ResolveVideoPath(projectSlug)
		if !ok {
			httpjson.Error(w, http.StatusNotFound, "Rendered MP4 not found for project: "+projectSlug)
			return
		}
		f, err := os.Open(resolvedPath)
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
		videoPath = resolvedPath
		videoReader = f
		videoSize = info.Size()
		cleanup = func() { _ = f.Close() }
		title = strings.TrimSpace(req.Title)
		description = strings.TrimSpace(req.Description)
		firstComment = strings.TrimSpace(req.FirstComment)
		scheduledPublishTime = req.ScheduledPublishTime
		publishNow = req.PublishNow
		if req.UseThumbnail != nil {
			useThumbnail = *req.UseThumbnail
		}
		bodyPageID = req.PageID
		bodyToken = req.AccessToken
	}
	if cleanup != nil {
		defer cleanup()
	}
	description = captionfmt.StripLeadingTitle(captionfmt.FormatForPlatform(description, "facebook"), title)

	// Load project's output/thumbnail.png automatically if enabled and no custom upload was given
	if useThumbnail && len(thumbBytes) == 0 && projectSlug != "" {
		if thumbPath, ok := h.projects.ResolveThumbnailPath(projectSlug); ok {
			if data, err := os.ReadFile(thumbPath); err == nil && len(data) > 0 && len(data) <= maxThumbnailBytes {
				thumbBytes = data
				thumbFilename = filepath.Base(thumbPath)
			}
		}
	}

	pageID, token := h.resolveFacebookCreds(r, bodyPageID, bodyToken)
	if pageID == "" || token == "" {
		httpjson.Error(w, http.StatusBadRequest, "Facebook Page ID and Page Access Token are required. Configure them in .env or override credentials.")
		return
	}

	publishAsVideo := false
	if videoPath != "" {
		if meta, probeErr := ProbeVideoMeta(r.Context(), videoPath); probeErr == nil && ShouldPublishAsPageVideo(meta) {
			publishAsVideo = true
		}
	}

	if !publishNow {
		maxDays := fbReelsMaxDays
		if publishAsVideo {
			maxDays = fbVideoMaxDays
		}
		if err := validateFacebookScheduleWindow(scheduledPublishTime, maxDays); err != nil {
			httpjson.Error(w, http.StatusBadRequest, err.Error())
			return
		}
	}

	var (
		videoID    string
		videoState string
		finishResp map[string]any
	)

	if publishAsVideo {
		uploadRes, err := UploadPageVideoResumable(r.Context(), h.httpClient, PageVideoUploadParams{
			GraphBaseURL:         h.cfg.Facebook.GraphBaseURL,
			GraphAPIVersion:      h.cfg.Facebook.GraphAPIVersion,
			PageID:               pageID,
			AccessToken:          token,
			VideoPath:            videoPath,
			Title:                title,
			Description:          description,
			PublishNow:           publishNow,
			ScheduledPublishTime: scheduledPublishTime,
		})
		if err != nil {
			httpjson.Error(w, http.StatusBadGateway, err.Error())
			return
		}
		videoID = uploadRes.VideoID
		videoState = uploadRes.VideoState
		finishResp = uploadRes.Raw
	} else {
		reelsEndpoint := fmt.Sprintf("%s/%s/video_reels", h.fbGraphRoot(), url.PathEscape(pageID))

		startResp, status, err := h.fbDoJSON(r.Context(), http.MethodPost, reelsEndpoint, map[string]any{
			"upload_phase": "start",
			"access_token": token,
		})
		if err != nil {
			httpjson.Error(w, status, "Reel start phase failed: "+err.Error())
			return
		}

		videoID, _ = startResp["video_id"].(string)
		uploadURL, _ := startResp["upload_url"].(string)
		if videoID == "" || uploadURL == "" {
			httpjson.Error(w, http.StatusBadGateway, "Facebook did not return video_id and upload_url.")
			return
		}

		uploadReq, err := http.NewRequestWithContext(r.Context(), http.MethodPost, uploadURL, videoReader)
		if err != nil {
			httpjson.Error(w, http.StatusInternalServerError, "Failed to build Reel upload request: "+err.Error())
			return
		}
		uploadReq.Header.Set("Authorization", "OAuth "+token)
		uploadReq.Header.Set("offset", "0")
		uploadReq.Header.Set("file_size", strconv.FormatInt(videoSize, 10))
		uploadReq.Header.Set("Content-Type", "application/octet-stream")
		uploadReq.ContentLength = videoSize

		uploadResp, err := h.httpClient.Do(uploadReq)
		if err != nil {
			httpjson.Error(w, http.StatusBadGateway, "Reel binary upload failed: "+err.Error())
			return
		}
		uploadBody, _ := io.ReadAll(io.LimitReader(uploadResp.Body, 2<<20))
		_ = uploadResp.Body.Close()
		if uploadResp.StatusCode < 200 || uploadResp.StatusCode >= 300 {
			httpjson.Error(w, uploadResp.StatusCode, "Reel upload phase failed: "+parseFBGraphError(uploadBody, uploadResp.StatusCode))
			return
		}

		finishPayload := map[string]any{
			"upload_phase": "finish",
			"video_id":     videoID,
			"access_token": token,
		}
		if description != "" {
			finishPayload["description"] = description
		}
		if publishNow {
			videoState = "PUBLISHED"
			finishPayload["video_state"] = videoState
		} else {
			videoState = "SCHEDULED"
			finishPayload["video_state"] = videoState
			finishPayload["scheduled_publish_time"] = scheduledPublishTime
		}

		finishResp, status, err = h.fbDoJSON(r.Context(), http.MethodPost, reelsEndpoint, finishPayload)
		if err != nil {
			httpjson.Error(w, status, "Reel finish phase failed: "+err.Error())
			return
		}
	}

	// Step 4 (optional): Upload custom preferred thumbnail via /{video_id}/thumbnails
	thumbnailUploaded := false
	thumbnailWarning := ""
	if useThumbnail && len(thumbBytes) > 0 {
		if err := h.uploadFacebookVideoThumbnail(r.Context(), videoID, token, thumbFilename, thumbBytes); err != nil {
			thumbnailWarning = err.Error()
		} else {
			thumbnailUploaded = true
		}
	}

	// Step 5: First comment is kept in post.txt for manual copy/paste and skipped on publish.
	_ = firstComment
	firstCommentID := ""
	firstCommentWarning := ""

	if !publishNow && videoID != "" {
		_ = h.socialDB.UpsertCacheItem(db.CachedSocialItem{
			Platform:      "facebook",
			ItemID:        videoID,
			AccountID:     pageID,
			Title:         projectSlug,
			Message:       description,
			Status:        "scheduled",
			ScheduledUnix: scheduledPublishTime,
		})
	}
	publishType := "reel"
	action := "schedule_reel"
	if publishAsVideo {
		publishType = "video"
		action = "schedule_video"
	}
	schedStr := ""
	if publishNow {
		if publishAsVideo {
			action = "publish_video"
		} else {
			action = "publish_reel"
		}
	} else if scheduledPublishTime > 0 {
		schedStr = time.Unix(scheduledPublishTime, 0).UTC().Format(time.RFC3339)
	}
	var detailParts []string
	if thumbnailWarning != "" {
		detailParts = append(detailParts, "thumb: "+thumbnailWarning)
	}
	if firstCommentWarning != "" {
		detailParts = append(detailParts, "comment: "+firstCommentWarning)
	}
	_ = h.socialDB.InsertLog(db.PublishLogEntry{
		Platform:          "facebook",
		Action:            action,
		ProjectSlug:       projectSlug,
		RemoteID:          videoID,
		Caption:           description,
		ScheduledAt:       schedStr,
		Status:            "ok",
		ThumbnailUploaded: thumbnailUploaded,
		FirstCommentID:    firstCommentID,
		Detail:            strings.Join(detailParts, " | "),
	})

	respObj := map[string]any{
		"ok":                   true,
		"videoId":              videoID,
		"pageId":               pageID,
		"publishType":          publishType,
		"videoState":           videoState,
		"scheduledPublishTime": scheduledPublishTime,
		"thumbnailUploaded":    thumbnailUploaded,
		"raw":                  finishResp,
	}
	if thumbnailWarning != "" {
		respObj["thumbnailWarning"] = thumbnailWarning
	}
	if firstCommentID != "" {
		respObj["firstCommentId"] = firstCommentID
	}
	if firstCommentWarning != "" {
		respObj["firstCommentWarning"] = firstCommentWarning
	}
	httpjson.Write(w, http.StatusOK, respObj)
}

func (h *Handler) handleFacebookReelStatus(w http.ResponseWriter, r *http.Request) {
	videoID := strings.TrimSpace(r.PathValue("videoId"))
	if videoID == "" {
		httpjson.Error(w, http.StatusBadRequest, "videoId is required.")
		return
	}
	_, token := h.resolveFacebookCreds(r, "", "")
	if token == "" {
		httpjson.Error(w, http.StatusBadRequest, "Facebook Page Access Token is required.")
		return
	}

	params := url.Values{}
	params.Set("fields", "status")
	params.Set("access_token", token)

	endpoint := fmt.Sprintf("%s/%s?%s", h.fbGraphRoot(), url.PathEscape(videoID), params.Encode())
	data, status, err := h.fbDoJSON(r.Context(), http.MethodGet, endpoint, nil)
	if err != nil {
		httpjson.Error(w, status, err.Error())
		return
	}
	httpjson.Write(w, http.StatusOK, map[string]any{
		"ok":      true,
		"videoId": videoID,
		"status":  data["status"],
	})
}

func (h *Handler) handleFacebookDeletePost(w http.ResponseWriter, r *http.Request) {
	postID := strings.TrimSpace(r.PathValue("postId"))
	if postID == "" {
		httpjson.Error(w, http.StatusBadRequest, "postId is required.")
		return
	}
	_, token := h.resolveFacebookCreds(r, "", "")
	if token == "" {
		httpjson.Error(w, http.StatusBadRequest, "Facebook Page Access Token is required.")
		return
	}

	params := url.Values{}
	params.Set("access_token", token)
	endpoint := fmt.Sprintf("%s/%s?%s", h.fbGraphRoot(), url.PathEscape(postID), params.Encode())

	data, status, err := h.fbDoJSON(r.Context(), http.MethodDelete, endpoint, nil)
	if err != nil {
		httpjson.Error(w, status, err.Error())
		return
	}
	_ = h.socialDB.DeleteCacheItem("facebook", postID)
	_ = h.socialDB.InsertLog(db.PublishLogEntry{
		Platform: "facebook",
		Action:   "delete",
		RemoteID: postID,
		Status:   "ok",
	})
	httpjson.Write(w, http.StatusOK, map[string]any{
		"ok":     true,
		"postId": postID,
		"raw":    data,
	})
}

func (h *Handler) handleFacebookListPlaylists(w http.ResponseWriter, r *http.Request) {
	pageID, token := h.resolveFacebookCreds(r, "", "")
	if pageID == "" || token == "" {
		httpjson.Write(w, http.StatusOK, map[string]any{
			"ok":        true,
			"pageId":    pageID,
			"playlists": []map[string]any{},
		})
		return
	}

	params := url.Values{}
	params.Set("fields", "id,title,description,thumbnail,videos.limit(0).summary(true)")
	params.Set("limit", "50")
	params.Set("access_token", token)

	endpoint := fmt.Sprintf("%s/%s/video_lists?%s", h.fbGraphRoot(), url.PathEscape(pageID), params.Encode())
	data, _, err := h.fbDoJSON(r.Context(), http.MethodGet, endpoint, nil)
	if err != nil {
		httpjson.Write(w, http.StatusOK, map[string]any{
			"ok":        true,
			"pageId":    pageID,
			"playlists": []map[string]any{},
			"warning":   err.Error(),
		})
		return
	}

	rawList, _ := data["data"].([]any)
	playlists := make([]map[string]any, 0, len(rawList))
	for _, raw := range rawList {
		m, _ := raw.(map[string]any)
		id, _ := m["id"].(string)
		if id == "" {
			continue
		}
		title, _ := m["title"].(string)
		desc, _ := m["description"].(string)
		thumb, _ := m["thumbnail"].(string)
		itemCount := 0
		if videosMap, ok := m["videos"].(map[string]any); ok {
			if summary, ok := videosMap["summary"].(map[string]any); ok {
				if total, ok := summary["total_count"].(float64); ok {
					itemCount = int(total)
				}
			}
		}
		playlists = append(playlists, map[string]any{
			"id":           id,
			"title":        title,
			"description":  desc,
			"thumbnailUrl": thumb,
			"itemCount":    itemCount,
		})
	}

	httpjson.Write(w, http.StatusOK, map[string]any{
		"ok":        true,
		"pageId":    pageID,
		"playlists": playlists,
	})
}
