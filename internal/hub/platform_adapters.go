package hub

import (
	"bytes"
	"context"
	"encoding/json"
	"fmt"
	"gemini-tts-studio/go/internal/captionfmt"
	"gemini-tts-studio/go/internal/db"
	"gemini-tts-studio/go/internal/facebook"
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

type AdapterCheckResult struct {
	Status             string
	Handle             string
	PermissionsSummary string
	ErrorMessage       string
}

type AdapterPublishRequest struct {
	ProjectSlug   string
	VideoPath     string
	ThumbnailPath string
	CaptionsPath  string
	Title         string
	Caption       string
	FirstComment  string
	PrivacyLevel  string
	PlaylistID    string
	UseThumbnail  bool
	ScheduledAt   *time.Time
}

type AdapterPublishResult struct {
	Status            string // published | scheduled_remote
	RemoteID          string
	RemoteURL         string
	ThumbnailUploaded bool
	CaptionsUploaded  bool
	FirstCommentID    string
	Warning           string
}

func (h *Handler) telegramBase() (string, error) {
	if h.cfg.TelegramAPIBase != "" {
		return h.cfg.TelegramAPIBase, nil
	}
	return "", fmt.Errorf("TELEGRAM_API_BASE_URL is not configured in .env")
}

func (h *Handler) tiktokBase() (string, error) {
	if h.cfg.TikTokAPIBase != "" {
		return h.cfg.TikTokAPIBase, nil
	}
	return "", fmt.Errorf("TIKTOK_API_BASE_URL is not configured in .env")
}

// --- Connection & Permission Verification ---

func (h *Handler) CheckDestinationConnection(ctx context.Context, d db.SocialDestination) AdapterCheckResult {
	creds, err := h.cipher.DecryptMap(d.EncryptedCreds)
	if err != nil {
		return AdapterCheckResult{Status: "error", ErrorMessage: "Failed to decrypt credentials: " + err.Error()}
	}
	switch d.Platform {
	case "facebook":
		return h.checkFacebookDest(ctx, d, creds)
	case "youtube":
		return h.checkYouTubeDest(ctx, d, creds)
	case "telegram":
		return h.checkTelegramDest(ctx, d, creds)
	case "tiktok":
		return h.checkTikTokDest(ctx, d, creds)
	case "instagram":
		return h.checkInstagramDest(ctx, d, creds)
	default:
		return AdapterCheckResult{Status: "error", ErrorMessage: "Unsupported platform: " + d.Platform}
	}
}

func (h *Handler) checkFacebookDest(ctx context.Context, d db.SocialDestination, creds map[string]string) AdapterCheckResult {
	pageID := firstNonEmpty(creds["pageId"], d.AccountIdentifier)
	token := creds["accessToken"]
	if pageID == "" || token == "" {
		return AdapterCheckResult{Status: "needs_reconnect", ErrorMessage: "Missing pageId or accessToken"}
	}
	endpoint := fmt.Sprintf("%s/%s/%s?fields=id,name,fan_count,followers_count&access_token=%s",
		h.cfg.Facebook.GraphBaseURL, h.cfg.Facebook.GraphAPIVersion, url.PathEscape(pageID), url.QueryEscape(token))
	req, _ := http.NewRequestWithContext(ctx, http.MethodGet, endpoint, nil)
	resp, err := h.httpClient.Do(req)
	if err != nil {
		return AdapterCheckResult{Status: "error", ErrorMessage: err.Error()}
	}
	defer resp.Body.Close()
	raw, _ := io.ReadAll(io.LimitReader(resp.Body, 1<<20))
	if resp.StatusCode < 200 || resp.StatusCode >= 300 {
		return AdapterCheckResult{Status: "needs_reconnect", ErrorMessage: fmt.Sprintf("Meta Graph HTTP %d: %s", resp.StatusCode, truncateErr(raw))}
	}
	var payload struct {
		ID             string `json:"id"`
		Name           string `json:"name"`
		FollowersCount int64  `json:"followers_count"`
		FanCount       int64  `json:"fan_count"`
	}
	_ = json.Unmarshal(raw, &payload)
	followers := payload.FollowersCount
	if followers == 0 {
		followers = payload.FanCount
	}
	return AdapterCheckResult{
		Status:             "connected",
		Handle:             firstNonEmpty(payload.Name, pageID),
		PermissionsSummary: fmt.Sprintf("Page verified (%d followers) · Graph %s Reels & Feed ready", followers, h.cfg.Facebook.GraphAPIVersion),
	}
}

func (h *Handler) checkYouTubeDest(ctx context.Context, d db.SocialDestination, creds map[string]string) AdapterCheckResult {
	accessToken, err := h.exchangeYouTubeRefreshToken(ctx, creds["clientId"], creds["clientSecret"], creds["refreshToken"])
	if err != nil {
		return AdapterCheckResult{Status: "needs_reconnect", ErrorMessage: err.Error()}
	}
	endpoint := fmt.Sprintf("%s/youtube/v3/channels?part=snippet,statistics&mine=true", h.cfg.YouTube.APIBaseURL)
	req, _ := http.NewRequestWithContext(ctx, http.MethodGet, endpoint, nil)
	req.Header.Set("Authorization", "Bearer "+accessToken)
	resp, err := h.httpClient.Do(req)
	if err != nil {
		return AdapterCheckResult{Status: "error", ErrorMessage: err.Error()}
	}
	defer resp.Body.Close()
	raw, _ := io.ReadAll(io.LimitReader(resp.Body, 1<<20))
	if resp.StatusCode < 200 || resp.StatusCode >= 300 {
		return AdapterCheckResult{Status: "needs_reconnect", ErrorMessage: fmt.Sprintf("YouTube API HTTP %d: %s", resp.StatusCode, truncateErr(raw))}
	}
	var payload struct {
		Items []struct {
			ID      string `json:"id"`
			Snippet struct {
				Title     string `json:"title"`
				CustomURL string `json:"customUrl"`
			} `json:"snippet"`
			Statistics struct {
				SubscriberCount string `json:"subscriberCount"`
			} `json:"statistics"`
		} `json:"items"`
	}
	_ = json.Unmarshal(raw, &payload)
	if len(payload.Items) == 0 {
		return AdapterCheckResult{Status: "error", ErrorMessage: "OAuth succeeded but no YouTube channel found for this Google account"}
	}
	ch := payload.Items[0]
	return AdapterCheckResult{
		Status:             "connected",
		Handle:             firstNonEmpty(ch.Snippet.CustomURL, ch.Snippet.Title, ch.ID),
		PermissionsSummary: fmt.Sprintf("Channel %s (%s subscribers) · Data API v3 upload & schedule ready", ch.Snippet.Title, ch.Statistics.SubscriberCount),
	}
}

func (h *Handler) checkTelegramDest(ctx context.Context, d db.SocialDestination, creds map[string]string) AdapterCheckResult {
	botToken := creds["botToken"]
	chatID := firstNonEmpty(creds["chatId"], d.AccountIdentifier)
	if botToken == "" || chatID == "" {
		return AdapterCheckResult{Status: "needs_reconnect", ErrorMessage: "Missing botToken or chatId (@channel or -100...)"}
	}
	base, err := h.telegramBase()
	if err != nil {
		return AdapterCheckResult{Status: "error", ErrorMessage: err.Error()}
	}
	endpoint := fmt.Sprintf("%s/bot%s/getChat?chat_id=%s", base, botToken, url.QueryEscape(chatID))
	req, _ := http.NewRequestWithContext(ctx, http.MethodGet, endpoint, nil)
	resp, err := h.httpClient.Do(req)
	if err != nil {
		return AdapterCheckResult{Status: "error", ErrorMessage: err.Error()}
	}
	defer resp.Body.Close()
	raw, _ := io.ReadAll(io.LimitReader(resp.Body, 1<<20))
	var payload struct {
		OK          bool   `json:"ok"`
		Description string `json:"description"`
		Result      struct {
			ID       int64  `json:"id"`
			Title    string `json:"title"`
			Username string `json:"username"`
			Type     string `json:"type"`
		} `json:"result"`
	}
	_ = json.Unmarshal(raw, &payload)
	if !payload.OK {
		return AdapterCheckResult{Status: "needs_reconnect", ErrorMessage: firstNonEmpty(payload.Description, truncateErr(raw))}
	}
	handle := chatID
	if payload.Result.Username != "" {
		handle = "@" + payload.Result.Username
	}
	return AdapterCheckResult{
		Status:             "connected",
		Handle:             handle,
		PermissionsSummary: fmt.Sprintf("Telegram %s %q verified · Bot API sendVideo (<=50MB) ready", payload.Result.Type, payload.Result.Title),
	}
}

func (h *Handler) checkTikTokDest(ctx context.Context, d db.SocialDestination, creds map[string]string) AdapterCheckResult {
	accessToken := creds["accessToken"]
	if accessToken == "" {
		return AdapterCheckResult{Status: "needs_reconnect", ErrorMessage: "Missing TikTok OAuth accessToken (video.publish or video.upload scope)"}
	}
	base, err := h.tiktokBase()
	if err != nil {
		return AdapterCheckResult{Status: "error", ErrorMessage: err.Error()}
	}
	endpoint := fmt.Sprintf("%s/v2/post/publish/creator_info/query/", base)
	req, _ := http.NewRequestWithContext(ctx, http.MethodPost, endpoint, bytes.NewReader([]byte("{}")))
	req.Header.Set("Authorization", "Bearer "+accessToken)
	req.Header.Set("Content-Type", "application/json; charset=UTF-8")
	resp, err := h.httpClient.Do(req)
	if err != nil {
		return AdapterCheckResult{Status: "error", ErrorMessage: err.Error()}
	}
	defer resp.Body.Close()
	raw, _ := io.ReadAll(io.LimitReader(resp.Body, 1<<20))
	var payload struct {
		Data struct {
			CreatorUsername     string   `json:"creator_username"`
			CreatorNickname     string   `json:"creator_nickname"`
			PrivacyLevelOptions []string `json:"privacy_level_options"`
		} `json:"data"`
		Error struct {
			Code    string `json:"code"`
			Message string `json:"message"`
		} `json:"error"`
	}
	_ = json.Unmarshal(raw, &payload)
	if resp.StatusCode >= 300 || (payload.Error.Code != "" && payload.Error.Code != "ok") {
		return AdapterCheckResult{Status: "needs_reconnect", ErrorMessage: fmt.Sprintf("TikTok API (%s): %s", payload.Error.Code, firstNonEmpty(payload.Error.Message, truncateErr(raw)))}
	}
	handle := payload.Data.CreatorUsername
	if handle != "" && !strings.HasPrefix(handle, "@") {
		handle = "@" + handle
	}
	return AdapterCheckResult{
		Status:             "connected",
		Handle:             firstNonEmpty(handle, payload.Data.CreatorNickname, d.Handle),
		PermissionsSummary: fmt.Sprintf("TikTok Content Posting API v2 verified · privacy options: %s", strings.Join(payload.Data.PrivacyLevelOptions, ", ")),
	}
}

func (h *Handler) checkInstagramDest(ctx context.Context, d db.SocialDestination, creds map[string]string) AdapterCheckResult {
	igUserID := firstNonEmpty(creds["igUserId"], d.AccountIdentifier)
	token := creds["accessToken"]
	if igUserID == "" || token == "" {
		return AdapterCheckResult{Status: "needs_reconnect", ErrorMessage: "Missing igUserId or accessToken"}
	}
	endpoint := fmt.Sprintf("%s/%s/%s?fields=id,username,followers_count,media_count&access_token=%s",
		h.cfg.Facebook.GraphBaseURL, h.cfg.Facebook.GraphAPIVersion, url.PathEscape(igUserID), url.QueryEscape(token))
	req, _ := http.NewRequestWithContext(ctx, http.MethodGet, endpoint, nil)
	resp, err := h.httpClient.Do(req)
	if err != nil {
		return AdapterCheckResult{Status: "error", ErrorMessage: err.Error()}
	}
	defer resp.Body.Close()
	raw, _ := io.ReadAll(io.LimitReader(resp.Body, 1<<20))
	if resp.StatusCode < 200 || resp.StatusCode >= 300 {
		return AdapterCheckResult{Status: "needs_reconnect", ErrorMessage: fmt.Sprintf("Instagram Graph HTTP %d: %s", resp.StatusCode, truncateErr(raw))}
	}
	var payload struct {
		ID             string `json:"id"`
		Username       string `json:"username"`
		FollowersCount int64  `json:"followers_count"`
		MediaCount     int64  `json:"media_count"`
	}
	_ = json.Unmarshal(raw, &payload)
	handle := payload.Username
	if handle != "" && !strings.HasPrefix(handle, "@") {
		handle = "@" + handle
	}
	return AdapterCheckResult{
		Status:             "connected",
		Handle:             firstNonEmpty(handle, igUserID),
		PermissionsSummary: fmt.Sprintf("IG Professional (%d followers, %d posts) · Reels resumable publish ready", payload.FollowersCount, payload.MediaCount),
	}
}

// --- Multi-Platform Real Publishing Adapters ---

func (h *Handler) PublishToDestination(ctx context.Context, d db.SocialDestination, req AdapterPublishRequest) (AdapterPublishResult, error) {
	creds, err := h.cipher.DecryptMap(d.EncryptedCreds)
	if err != nil {
		return AdapterPublishResult{}, fmt.Errorf("failed to decrypt credentials: %w", err)
	}
	switch d.Platform {
	case "facebook":
		return h.publishFacebookAuto(ctx, d, creds, req)
	case "youtube":
		return h.publishYouTubeVideo(ctx, d, creds, req)
	case "telegram":
		return h.publishTelegramVideo(ctx, d, creds, req)
	case "tiktok":
		return h.publishTikTokVideo(ctx, d, creds, req)
	case "instagram":
		return h.publishInstagramReel(ctx, d, creds, req)
	default:
		return AdapterPublishResult{}, fmt.Errorf("unsupported platform: %s", d.Platform)
	}
}

func (h *Handler) publishFacebookAuto(ctx context.Context, d db.SocialDestination, creds map[string]string, req AdapterPublishRequest) (AdapterPublishResult, error) {
	meta, err := facebook.ProbeVideoMeta(ctx, req.VideoPath)
	if err == nil && facebook.ShouldPublishAsPageVideo(meta) {
		return h.publishFacebookPageVideo(ctx, d, creds, req)
	}
	return h.publishFacebookReel(ctx, d, creds, req)
}

func (h *Handler) publishFacebookPageVideo(ctx context.Context, d db.SocialDestination, creds map[string]string, req AdapterPublishRequest) (AdapterPublishResult, error) {
	pageID := firstNonEmpty(creds["pageId"], d.AccountIdentifier)
	token := creds["accessToken"]
	if pageID == "" || token == "" {
		return AdapterPublishResult{}, fmt.Errorf("missing Facebook pageId or accessToken")
	}

	desc := captionfmt.StripLeadingTitle(captionfmt.FormatForPlatform(req.Caption, "facebook"), req.Title)
	publishNow := true
	var scheduledUnix int64
	if req.ScheduledAt != nil && req.ScheduledAt.After(time.Now().UTC().Add(10*time.Minute)) {
		publishNow = false
		scheduledUnix = req.ScheduledAt.Unix()
	}

	res, err := facebook.UploadPageVideoResumable(ctx, h.httpClient, facebook.PageVideoUploadParams{
		GraphBaseURL:         h.cfg.Facebook.GraphBaseURL,
		GraphAPIVersion:      h.cfg.Facebook.GraphAPIVersion,
		PageID:               pageID,
		AccessToken:          token,
		VideoPath:            req.VideoPath,
		Title:                req.Title,
		Description:          desc,
		PublishNow:           publishNow,
		ScheduledPublishTime: scheduledUnix,
	})
	if err != nil {
		return AdapterPublishResult{}, err
	}

	status := "published"
	if res.VideoState == "SCHEDULED" {
		status = "scheduled_remote"
	}

	var warnings []string
	thumbOK := false
	if req.UseThumbnail && req.ThumbnailPath != "" {
		if err := h.uploadFacebookThumbnailWithToken(ctx, res.VideoID, req.ThumbnailPath, token); err != nil {
			warnings = append(warnings, "thumbnail: "+err.Error())
		} else {
			thumbOK = true
		}
	}

	webBase := strings.Replace(strings.TrimRight(h.cfg.Facebook.GraphBaseURL, "/"), "graph.", "www.", 1)
	return AdapterPublishResult{
		Status:            status,
		RemoteID:          res.VideoID,
		RemoteURL:         fmt.Sprintf("%s/%s/videos/%s/", webBase, url.PathEscape(pageID), url.PathEscape(res.VideoID)),
		ThumbnailUploaded: thumbOK,
		FirstCommentID:    "",
		Warning:           strings.Join(warnings, "; "),
	}, nil
}

// 1. Facebook Page Reels (Meta Graph API 3-phase upload + optional thumbnail + optional first comment)
func (h *Handler) publishFacebookReel(ctx context.Context, d db.SocialDestination, creds map[string]string, req AdapterPublishRequest) (AdapterPublishResult, error) {
	pageID := firstNonEmpty(creds["pageId"], d.AccountIdentifier)
	token := creds["accessToken"]
	if pageID == "" || token == "" {
		return AdapterPublishResult{}, fmt.Errorf("missing Facebook pageId or accessToken")
	}

	fi, err := os.Stat(req.VideoPath)
	if err != nil {
		return AdapterPublishResult{}, fmt.Errorf("video file unreadable: %w", err)
	}

	baseURL := fmt.Sprintf("%s/%s/%s/video_reels", h.cfg.Facebook.GraphBaseURL, h.cfg.Facebook.GraphAPIVersion, url.PathEscape(pageID))

	// Phase 1: start upload session
	startForm := url.Values{}
	startForm.Set("upload_phase", "start")
	startForm.Set("access_token", token)
	startReq, _ := http.NewRequestWithContext(ctx, http.MethodPost, baseURL, strings.NewReader(startForm.Encode()))
	startReq.Header.Set("Content-Type", "application/x-www-form-urlencoded")
	startResp, err := h.httpClient.Do(startReq)
	if err != nil {
		return AdapterPublishResult{}, err
	}
	startRaw, _ := io.ReadAll(io.LimitReader(startResp.Body, 1<<20))
	_ = startResp.Body.Close()
	if startResp.StatusCode >= 300 {
		return AdapterPublishResult{}, fmt.Errorf("FB Reels start failed (%d): %s", startResp.StatusCode, truncateErr(startRaw))
	}
	var startData struct {
		VideoID   string `json:"video_id"`
		UploadURL string `json:"upload_url"`
	}
	if err := json.Unmarshal(startRaw, &startData); err != nil || startData.VideoID == "" || startData.UploadURL == "" {
		return AdapterPublishResult{}, fmt.Errorf("FB Reels start returned invalid response: %s", truncateErr(startRaw))
	}

	// Phase 2: binary upload to Graph-returned upload_url
	vf, err := os.Open(req.VideoPath)
	if err != nil {
		return AdapterPublishResult{}, err
	}
	defer vf.Close()
	upReq, _ := http.NewRequestWithContext(ctx, http.MethodPost, startData.UploadURL, vf)
	upReq.ContentLength = fi.Size()
	upReq.Header.Set("Authorization", "OAuth "+token)
	upReq.Header.Set("offset", "0")
	upReq.Header.Set("file_size", strconv.FormatInt(fi.Size(), 10))
	upResp, err := h.httpClient.Do(upReq)
	if err != nil {
		return AdapterPublishResult{}, err
	}
	upRaw, _ := io.ReadAll(io.LimitReader(upResp.Body, 1<<20))
	_ = upResp.Body.Close()
	if upResp.StatusCode >= 300 {
		return AdapterPublishResult{}, fmt.Errorf("FB Reels binary upload failed (%d): %s", upResp.StatusCode, truncateErr(upRaw))
	}

	// Phase 3: finish (publish immediately or schedule remotely if >= 10m in future)
	finishForm := url.Values{}
	finishForm.Set("upload_phase", "finish")
	finishForm.Set("video_id", startData.VideoID)
	finishForm.Set("access_token", token)
	desc := captionfmt.StripLeadingTitle(captionfmt.FormatForPlatform(req.Caption, "facebook"), req.Title)
	finishForm.Set("description", desc)

	status := "published"
	if req.ScheduledAt != nil && req.ScheduledAt.After(time.Now().UTC().Add(10*time.Minute)) {
		finishForm.Set("video_state", "SCHEDULED")
		finishForm.Set("scheduled_publish_time", strconv.FormatInt(req.ScheduledAt.Unix(), 10))
		status = "scheduled_remote"
	} else {
		finishForm.Set("video_state", "PUBLISHED")
	}

	finReq, _ := http.NewRequestWithContext(ctx, http.MethodPost, baseURL, strings.NewReader(finishForm.Encode()))
	finReq.Header.Set("Content-Type", "application/x-www-form-urlencoded")
	finResp, err := h.httpClient.Do(finReq)
	if err != nil {
		return AdapterPublishResult{}, err
	}
	finRaw, _ := io.ReadAll(io.LimitReader(finResp.Body, 1<<20))
	_ = finResp.Body.Close()
	if finResp.StatusCode >= 300 {
		return AdapterPublishResult{}, fmt.Errorf("FB Reels finish failed (%d): %s", finResp.StatusCode, truncateErr(finRaw))
	}

	var warnings []string
	thumbOK := false
	if req.UseThumbnail && req.ThumbnailPath != "" {
		if err := h.uploadFacebookThumbnailWithToken(ctx, startData.VideoID, req.ThumbnailPath, token); err != nil {
			warnings = append(warnings, "thumbnail: "+err.Error())
		} else {
			thumbOK = true
		}
	}
	// First comment is kept in post.txt for manual copy/paste and skipped on publish.
	commentID := ""

	return AdapterPublishResult{
		Status:            status,
		RemoteID:          startData.VideoID,
		RemoteURL:         strings.Replace(h.cfg.Facebook.GraphBaseURL, "graph.", "www.", 1) + "/reel/" + startData.VideoID,
		ThumbnailUploaded: thumbOK,
		FirstCommentID:    commentID,
		Warning:           strings.Join(warnings, "; "),
	}, nil
}

// 2. YouTube Channel Resumable Upload (Data API v3 + custom thumbnail + optional first comment)
func (h *Handler) publishYouTubeVideo(ctx context.Context, d db.SocialDestination, creds map[string]string, req AdapterPublishRequest) (AdapterPublishResult, error) {
	accessToken, err := h.exchangeYouTubeRefreshToken(ctx, creds["clientId"], creds["clientSecret"], creds["refreshToken"])
	if err != nil {
		return AdapterPublishResult{}, err
	}

	fi, err := os.Stat(req.VideoPath)
	if err != nil {
		return AdapterPublishResult{}, fmt.Errorf("video file unreadable: %w", err)
	}

	title := strings.TrimSpace(req.Title)
	if title == "" {
		title = req.ProjectSlug
	}
	if len([]rune(title)) > 98 {
		title = string([]rune(title)[:98])
	}

	statusObj := map[string]any{
		"selfDeclaredMadeForKids": false,
	}
	pubStatus := "published"
	if req.ScheduledAt != nil && req.ScheduledAt.After(time.Now().UTC().Add(5*time.Minute)) {
		statusObj["privacyStatus"] = "private"
		statusObj["publishAt"] = req.ScheduledAt.UTC().Format(time.RFC3339)
		pubStatus = "scheduled_remote"
	} else {
		priv := firstNonEmpty(strings.ToLower(req.PrivacyLevel), "public")
		statusObj["privacyStatus"] = priv
	}

	metaBody, _ := json.Marshal(map[string]any{
		"snippet": map[string]any{
			"title":       title,
			"description": req.Caption,
			"categoryId":  "22",
		},
		"status": statusObj,
	})

	initURL := fmt.Sprintf("%s/upload/youtube/v3/videos?uploadType=resumable&part=snippet,status", h.cfg.YouTube.APIBaseURL)
	initReq, _ := http.NewRequestWithContext(ctx, http.MethodPost, initURL, bytes.NewReader(metaBody))
	initReq.Header.Set("Authorization", "Bearer "+accessToken)
	initReq.Header.Set("Content-Type", "application/json; charset=UTF-8")
	initReq.Header.Set("X-Upload-Content-Length", strconv.FormatInt(fi.Size(), 10))
	initReq.Header.Set("X-Upload-Content-Type", "video/mp4")
	initResp, err := h.httpClient.Do(initReq)
	if err != nil {
		return AdapterPublishResult{}, err
	}
	initRaw, _ := io.ReadAll(io.LimitReader(initResp.Body, 1<<20))
	_ = initResp.Body.Close()
	if initResp.StatusCode >= 300 {
		return AdapterPublishResult{}, fmt.Errorf("YouTube resumable init failed (%d): %s", initResp.StatusCode, truncateErr(initRaw))
	}
	uploadLoc := initResp.Header.Get("Location")
	if uploadLoc == "" {
		return AdapterPublishResult{}, fmt.Errorf("YouTube resumable init missing Location header")
	}

	vf, err := os.Open(req.VideoPath)
	if err != nil {
		return AdapterPublishResult{}, err
	}
	defer vf.Close()
	putReq, _ := http.NewRequestWithContext(ctx, http.MethodPut, uploadLoc, vf)
	putReq.ContentLength = fi.Size()
	putReq.Header.Set("Authorization", "Bearer "+accessToken)
	putReq.Header.Set("Content-Type", "video/mp4")
	putResp, err := h.httpClient.Do(putReq)
	if err != nil {
		return AdapterPublishResult{}, err
	}
	putRaw, _ := io.ReadAll(io.LimitReader(putResp.Body, 1<<20))
	_ = putResp.Body.Close()
	if putResp.StatusCode >= 300 {
		return AdapterPublishResult{}, fmt.Errorf("YouTube video upload failed (%d): %s", putResp.StatusCode, truncateErr(putRaw))
	}
	var vidResp struct {
		ID string `json:"id"`
	}
	if err := json.Unmarshal(putRaw, &vidResp); err != nil || vidResp.ID == "" {
		return AdapterPublishResult{}, fmt.Errorf("YouTube upload returned no video id: %s", truncateErr(putRaw))
	}

	var warnings []string
	thumbOK := false
	if req.UseThumbnail && req.ThumbnailPath != "" {
		if err := h.uploadYouTubeThumbnailWithToken(ctx, vidResp.ID, req.ThumbnailPath, accessToken); err != nil {
			warnings = append(warnings, "thumbnail: "+err.Error())
		} else {
			thumbOK = true
		}
	}
	captionsOK := false
	if req.CaptionsPath != "" && h.youtube != nil {
		if srtBytes, err := os.ReadFile(req.CaptionsPath); err == nil && len(bytes.TrimSpace(srtBytes)) > 0 {
			if err := h.youtube.UploadCaptions(ctx, vidResp.ID, accessToken, srtBytes); err != nil {
				warnings = append(warnings, "captions: "+err.Error())
			} else {
				captionsOK = true
			}
		}
	}
	if plID := strings.TrimSpace(req.PlaylistID); plID != "" {
		if _, err := h.youtube.AddVideoToPlaylist(ctx, plID, vidResp.ID, accessToken); err != nil {
			warnings = append(warnings, "playlist: "+err.Error())
		}
	}
	// First comment is kept in post.txt for manual copy/paste and skipped on publish.
	commentID := ""

	// Keep local SQLite YouTube cache 100% in sync with Multi-Platform Hub uploads
	if h.socialDB != nil && vidResp.ID != "" {
		pubAtStr, _ := statusObj["publishAt"].(string)
		privStr, _ := statusObj["privacyStatus"].(string)
		var schedUnix int64
		if pubAtStr != "" {
			if pt, pErr := time.Parse(time.RFC3339, pubAtStr); pErr == nil {
				schedUnix = pt.Unix()
			}
		}
		watchURL := "https://youtu.be/" + vidResp.ID
		shortsURL := "https://youtube.com/shorts/" + vidResp.ID
		thumbURL := "https://i.ytimg.com/vi/" + vidResp.ID + "/hqdefault.jpg"
		cacheEntry := map[string]any{
			"id":            vidResp.ID,
			"title":         title,
			"description":   req.Caption,
			"publishedAt":   time.Now().UTC().Format(time.RFC3339),
			"privacyStatus": privStr,
			"publishAt":     pubAtStr,
			"uploadStatus":  "uploaded",
			"categoryId":    "22",
			"channelTitle":  d.Name,
			"thumbnailUrl":  thumbURL,
			"watchUrl":      watchURL,
			"shortsUrl":     shortsURL,
		}
		rawJSONBytes, _ := json.Marshal(cacheEntry)
		_ = h.socialDB.UpsertCacheItem(db.CachedSocialItem{
			Platform:      "youtube",
			ItemID:        vidResp.ID,
			AccountID:     firstNonEmpty(d.AccountIdentifier, "mine"),
			Title:         title,
			Message:       req.Caption,
			Status:        privStr,
			ScheduledUnix: schedUnix,
			PublishAt:     pubAtStr,
			URL:           watchURL,
			ThumbnailURL:  thumbURL,
			RawJSON:       string(rawJSONBytes),
		})
	}

	return AdapterPublishResult{
		Status:            pubStatus,
		RemoteID:          vidResp.ID,
		RemoteURL:         "https://www.youtube.com/shorts/" + vidResp.ID,
		ThumbnailUploaded: thumbOK,
		CaptionsUploaded:  captionsOK,
		FirstCommentID:    commentID,
		Warning:           strings.Join(warnings, "; "),
	}, nil
}

// 3. Telegram Channel / Group (Official Bot API sendVideo, <= 50 MB)
func (h *Handler) publishTelegramVideo(ctx context.Context, d db.SocialDestination, creds map[string]string, req AdapterPublishRequest) (AdapterPublishResult, error) {
	botToken := creds["botToken"]
	chatID := firstNonEmpty(creds["chatId"], d.AccountIdentifier)
	if botToken == "" || chatID == "" {
		return AdapterPublishResult{}, fmt.Errorf("missing Telegram botToken or chatId")
	}
	base, err := h.telegramBase()
	if err != nil {
		return AdapterPublishResult{}, err
	}

	fi, err := os.Stat(req.VideoPath)
	if err != nil {
		return AdapterPublishResult{}, err
	}
	if fi.Size() > 50*1024*1024 {
		return AdapterPublishResult{}, fmt.Errorf("video is %.1f MB; standard Telegram Bot API sendVideo limit is 50 MB", float64(fi.Size())/(1024*1024))
	}

	var body bytes.Buffer
	mw := multipart.NewWriter(&body)
	_ = mw.WriteField("chat_id", chatID)
	_ = mw.WriteField("supports_streaming", "true")

	caption := captionfmt.FormatForPlatform(req.Caption, "telegram")
	if req.Title != "" && !strings.Contains(caption, req.Title) {
		caption = strings.TrimSpace(req.Title + "\n\n" + caption)
	}
	if len([]rune(caption)) > 1020 {
		caption = string([]rune(caption)[:1020]) + "..."
	}
	if caption != "" {
		_ = mw.WriteField("caption", caption)
	}

	vf, err := os.Open(req.VideoPath)
	if err != nil {
		return AdapterPublishResult{}, err
	}
	defer vf.Close()
	part, err := mw.CreateFormFile("video", filepath.Base(req.VideoPath))
	if err != nil {
		return AdapterPublishResult{}, err
	}
	if _, err := io.Copy(part, vf); err != nil {
		return AdapterPublishResult{}, err
	}
	_ = mw.Close()

	endpoint := fmt.Sprintf("%s/bot%s/sendVideo", base, botToken)
	httpReq, _ := http.NewRequestWithContext(ctx, http.MethodPost, endpoint, &body)
	httpReq.Header.Set("Content-Type", mw.FormDataContentType())
	resp, err := h.httpClient.Do(httpReq)
	if err != nil {
		return AdapterPublishResult{}, err
	}
	raw, _ := io.ReadAll(io.LimitReader(resp.Body, 1<<20))
	_ = resp.Body.Close()

	var tgResp struct {
		OK          bool   `json:"ok"`
		Description string `json:"description"`
		Result      struct {
			MessageID int64 `json:"message_id"`
			Chat      struct {
				Username string `json:"username"`
			} `json:"chat"`
		} `json:"result"`
	}
	if err := json.Unmarshal(raw, &tgResp); err != nil || !tgResp.OK {
		return AdapterPublishResult{}, fmt.Errorf("Telegram sendVideo failed: %s", firstNonEmpty(tgResp.Description, truncateErr(raw)))
	}

	return AdapterPublishResult{
		Status:   "published",
		RemoteID: strconv.FormatInt(tgResp.Result.MessageID, 10),
	}, nil
}

// 4. TikTok Content Posting API v2 (Direct Post with Inbox fallback when video.publish is unaudited)
func (h *Handler) publishTikTokVideo(ctx context.Context, d db.SocialDestination, creds map[string]string, req AdapterPublishRequest) (AdapterPublishResult, error) {
	accessToken := creds["accessToken"]
	if accessToken == "" {
		return AdapterPublishResult{}, fmt.Errorf("missing TikTok OAuth accessToken")
	}
	base, err := h.tiktokBase()
	if err != nil {
		return AdapterPublishResult{}, err
	}
	fi, err := os.Stat(req.VideoPath)
	if err != nil {
		return AdapterPublishResult{}, err
	}

	mode := strings.ToLower(strings.TrimSpace(creds["publishMode"])) // "direct" (default) or "inbox"
	privacy := firstNonEmpty(req.PrivacyLevel, creds["privacyLevel"], "SELF_ONLY")

	var initURL string
	var initPayload map[string]any
	if mode == "inbox" {
		initURL = fmt.Sprintf("%s/v2/post/publish/inbox/video/init/", base)
		initPayload = map[string]any{
			"source_info": map[string]any{
				"source":            "FILE_UPLOAD",
				"video_size":        fi.Size(),
				"chunk_size":        fi.Size(),
				"total_chunk_count": 1,
			},
		}
	} else {
		initURL = fmt.Sprintf("%s/v2/post/publish/video/init/", base)
		caption := captionfmt.FormatForPlatform(req.Caption, "tiktok")
		if req.Title != "" && !strings.Contains(caption, req.Title) {
			caption = strings.TrimSpace(req.Title + " " + caption)
		}
		if len([]rune(caption)) > 2100 {
			caption = string([]rune(caption)[:2100])
		}
		initPayload = map[string]any{
			"post_info": map[string]any{
				"title":         caption,
				"privacy_level": privacy,
			},
			"source_info": map[string]any{
				"source":            "FILE_UPLOAD",
				"video_size":        fi.Size(),
				"chunk_size":        fi.Size(),
				"total_chunk_count": 1,
			},
		}
	}

	bodyBytes, _ := json.Marshal(initPayload)
	initReq, _ := http.NewRequestWithContext(ctx, http.MethodPost, initURL, bytes.NewReader(bodyBytes))
	initReq.Header.Set("Authorization", "Bearer "+accessToken)
	initReq.Header.Set("Content-Type", "application/json; charset=UTF-8")
	initResp, err := h.httpClient.Do(initReq)
	if err != nil {
		return AdapterPublishResult{}, err
	}
	initRaw, _ := io.ReadAll(io.LimitReader(initResp.Body, 1<<20))
	_ = initResp.Body.Close()

	var ttInit struct {
		Data struct {
			PublishID string `json:"publish_id"`
			UploadURL string `json:"upload_url"`
		} `json:"data"`
		Error struct {
			Code    string `json:"code"`
			Message string `json:"message"`
		} `json:"error"`
	}
	if err := json.Unmarshal(initRaw, &ttInit); err != nil || ttInit.Data.UploadURL == "" || (ttInit.Error.Code != "" && ttInit.Error.Code != "ok") {
		return AdapterPublishResult{}, fmt.Errorf("TikTok init failed (%s): %s", ttInit.Error.Code, firstNonEmpty(ttInit.Error.Message, truncateErr(initRaw)))
	}

	vf, err := os.Open(req.VideoPath)
	if err != nil {
		return AdapterPublishResult{}, err
	}
	defer vf.Close()

	putReq, _ := http.NewRequestWithContext(ctx, http.MethodPut, ttInit.Data.UploadURL, vf)
	putReq.ContentLength = fi.Size()
	putReq.Header.Set("Content-Type", "video/mp4")
	putReq.Header.Set("Content-Range", fmt.Sprintf("bytes 0-%d/%d", fi.Size()-1, fi.Size()))
	putResp, err := h.httpClient.Do(putReq)
	if err != nil {
		return AdapterPublishResult{}, err
	}
	putRaw, _ := io.ReadAll(io.LimitReader(putResp.Body, 1<<20))
	_ = putResp.Body.Close()
	if putResp.StatusCode >= 300 {
		return AdapterPublishResult{}, fmt.Errorf("TikTok binary upload failed (%d): %s", putResp.StatusCode, truncateErr(putRaw))
	}

	warn := ""
	if mode == "inbox" {
		warn = "Uploaded to TikTok Creator Inbox/Drafts — finish posting in TikTok app"
	} else if privacy == "SELF_ONLY" {
		warn = "Published with SELF_ONLY privacy (required by TikTok until app audit approval)"
	}

	return AdapterPublishResult{
		Status:   "published",
		RemoteID: ttInit.Data.PublishID,
		Warning:  warn,
	}, nil
}

// 5. Instagram Professional Account Reels (Instagram Graph API Resumable Upload -> Poll -> Publish)
func (h *Handler) publishInstagramReel(ctx context.Context, d db.SocialDestination, creds map[string]string, req AdapterPublishRequest) (AdapterPublishResult, error) {
	igUserID := firstNonEmpty(creds["igUserId"], d.AccountIdentifier)
	token := creds["accessToken"]
	if igUserID == "" || token == "" {
		return AdapterPublishResult{}, fmt.Errorf("missing Instagram igUserId or accessToken")
	}

	fi, err := os.Stat(req.VideoPath)
	if err != nil {
		return AdapterPublishResult{}, err
	}

	// Step 1: create resumable REELS container
	createURL := fmt.Sprintf("%s/%s/%s/media", h.cfg.Facebook.GraphBaseURL, h.cfg.Facebook.GraphAPIVersion, url.PathEscape(igUserID))
	form := url.Values{}
	form.Set("media_type", "REELS")
	form.Set("upload_type", "resumable")
	caption := captionfmt.FormatForPlatform(req.Caption, "instagram")
	if req.Title != "" && !strings.Contains(caption, req.Title) {
		caption = strings.TrimSpace(req.Title + "\n\n" + caption)
	}
	form.Set("caption", caption)
	form.Set("access_token", token)

	cReq, _ := http.NewRequestWithContext(ctx, http.MethodPost, createURL, strings.NewReader(form.Encode()))
	cReq.Header.Set("Content-Type", "application/x-www-form-urlencoded")
	cResp, err := h.httpClient.Do(cReq)
	if err != nil {
		return AdapterPublishResult{}, err
	}
	cRaw, _ := io.ReadAll(io.LimitReader(cResp.Body, 1<<20))
	_ = cResp.Body.Close()
	if cResp.StatusCode >= 300 {
		return AdapterPublishResult{}, fmt.Errorf("IG container create failed (%d): %s", cResp.StatusCode, truncateErr(cRaw))
	}
	var cData struct {
		ID  string `json:"id"`
		URI string `json:"uri"`
	}
	if err := json.Unmarshal(cRaw, &cData); err != nil || cData.ID == "" {
		return AdapterPublishResult{}, fmt.Errorf("IG container create returned no ID: %s", truncateErr(cRaw))
	}

	// Step 2: upload binary video to Graph-returned upload URI
	uploadURL := cData.URI
	if uploadURL == "" {
		uploadURL = fmt.Sprintf("%s/ig-api-upload/%s/%s", strings.Replace(h.cfg.Facebook.GraphBaseURL, "graph.", "rupload.", 1), h.cfg.Facebook.GraphAPIVersion, cData.ID)
	}
	vf, err := os.Open(req.VideoPath)
	if err != nil {
		return AdapterPublishResult{}, err
	}
	defer vf.Close()
	upReq, _ := http.NewRequestWithContext(ctx, http.MethodPost, uploadURL, vf)
	upReq.ContentLength = fi.Size()
	upReq.Header.Set("Authorization", "OAuth "+token)
	upReq.Header.Set("offset", "0")
	upReq.Header.Set("file_size", strconv.FormatInt(fi.Size(), 10))
	upResp, err := h.httpClient.Do(upReq)
	if err != nil {
		return AdapterPublishResult{}, err
	}
	upRaw, _ := io.ReadAll(io.LimitReader(upResp.Body, 1<<20))
	_ = upResp.Body.Close()
	if upResp.StatusCode >= 300 {
		return AdapterPublishResult{}, fmt.Errorf("IG resumable upload failed (%d): %s", upResp.StatusCode, truncateErr(upRaw))
	}

	// Step 3: poll container status until FINISHED (up to 90s)
	statusURL := fmt.Sprintf("%s/%s/%s?fields=status_code,status&access_token=%s",
		h.cfg.Facebook.GraphBaseURL, h.cfg.Facebook.GraphAPIVersion, cData.ID, url.QueryEscape(token))
	ready := false
	for i := 0; i < 18; i++ {
		time.Sleep(5 * time.Second)
		stReq, _ := http.NewRequestWithContext(ctx, http.MethodGet, statusURL, nil)
		stResp, err := h.httpClient.Do(stReq)
		if err != nil {
			continue
		}
		stRaw, _ := io.ReadAll(io.LimitReader(stResp.Body, 1<<20))
		_ = stResp.Body.Close()
		var st struct {
			StatusCode string `json:"status_code"`
			Status     string `json:"status"`
		}
		_ = json.Unmarshal(stRaw, &st)
		if st.StatusCode == "FINISHED" {
			ready = true
			break
		}
		if st.StatusCode == "ERROR" || st.StatusCode == "EXPIRED" {
			return AdapterPublishResult{}, fmt.Errorf("IG media processing failed: %s (%s)", st.StatusCode, st.Status)
		}
	}
	if !ready {
		return AdapterPublishResult{}, fmt.Errorf("IG media container %s still processing after 90s", cData.ID)
	}

	// Step 4: publish container
	pubURL := fmt.Sprintf("%s/%s/%s/media_publish", h.cfg.Facebook.GraphBaseURL, h.cfg.Facebook.GraphAPIVersion, url.PathEscape(igUserID))
	pubForm := url.Values{}
	pubForm.Set("creation_id", cData.ID)
	pubForm.Set("access_token", token)
	pubReq, _ := http.NewRequestWithContext(ctx, http.MethodPost, pubURL, strings.NewReader(pubForm.Encode()))
	pubReq.Header.Set("Content-Type", "application/x-www-form-urlencoded")
	pubResp, err := h.httpClient.Do(pubReq)
	if err != nil {
		return AdapterPublishResult{}, err
	}
	pubRaw, _ := io.ReadAll(io.LimitReader(pubResp.Body, 1<<20))
	_ = pubResp.Body.Close()
	if pubResp.StatusCode >= 300 {
		return AdapterPublishResult{}, fmt.Errorf("IG media_publish failed (%d): %s", pubResp.StatusCode, truncateErr(pubRaw))
	}
	var pubData struct {
		ID string `json:"id"`
	}
	_ = json.Unmarshal(pubRaw, &pubData)
	return AdapterPublishResult{
		Status:   "published",
		RemoteID: firstNonEmpty(pubData.ID, cData.ID),
	}, nil
}

// --- Analytics Sync Adapters (Called ONLY on explicit user Sync click) ---

func (h *Handler) FetchDestinationAnalytics(ctx context.Context, d db.SocialDestination) ([]db.AnalyticsSnapshot, error) {
	creds, err := h.cipher.DecryptMap(d.EncryptedCreds)
	if err != nil {
		return nil, err
	}
	now := time.Now().UTC().Format(time.RFC3339)

	switch d.Platform {
	case "youtube":
		token, err := h.exchangeYouTubeRefreshToken(ctx, creds["clientId"], creds["clientSecret"], creds["refreshToken"])
		if err != nil {
			return nil, err
		}
		searchURL := fmt.Sprintf("%s/youtube/v3/search?part=id&forMine=true&type=video&order=date&maxResults=15", h.cfg.YouTube.APIBaseURL)
		req, _ := http.NewRequestWithContext(ctx, http.MethodGet, searchURL, nil)
		req.Header.Set("Authorization", "Bearer "+token)
		resp, err := h.httpClient.Do(req)
		if err != nil {
			return nil, err
		}
		raw, _ := io.ReadAll(io.LimitReader(resp.Body, 1<<20))
		_ = resp.Body.Close()
		var sRes struct {
			Items []struct {
				ID struct {
					VideoID string `json:"videoId"`
				} `json:"id"`
			} `json:"items"`
		}
		_ = json.Unmarshal(raw, &sRes)
		var ids []string
		for _, it := range sRes.Items {
			if it.ID.VideoID != "" {
				ids = append(ids, it.ID.VideoID)
			}
		}
		if len(ids) == 0 {
			return []db.AnalyticsSnapshot{}, nil
		}
		vURL := fmt.Sprintf("%s/youtube/v3/videos?part=snippet,statistics&id=%s", h.cfg.YouTube.APIBaseURL, strings.Join(ids, ","))
		vReq, _ := http.NewRequestWithContext(ctx, http.MethodGet, vURL, nil)
		vReq.Header.Set("Authorization", "Bearer "+token)
		vResp, err := h.httpClient.Do(vReq)
		if err != nil {
			return nil, err
		}
		vRaw, _ := io.ReadAll(io.LimitReader(vResp.Body, 2<<20))
		_ = vResp.Body.Close()
		var vRes struct {
			Items []struct {
				ID      string `json:"id"`
				Snippet struct {
					Title string `json:"title"`
				} `json:"snippet"`
				Statistics struct {
					ViewCount    string `json:"viewCount"`
					LikeCount    string `json:"likeCount"`
					CommentCount string `json:"commentCount"`
				} `json:"statistics"`
			} `json:"items"`
		}
		_ = json.Unmarshal(vRaw, &vRes)
		out := make([]db.AnalyticsSnapshot, 0, len(vRes.Items))
		for _, it := range vRes.Items {
			views, _ := strconv.ParseInt(it.Statistics.ViewCount, 10, 64)
			likes, _ := strconv.ParseInt(it.Statistics.LikeCount, 10, 64)
			comments, _ := strconv.ParseInt(it.Statistics.CommentCount, 10, 64)
			out = append(out, db.AnalyticsSnapshot{
				DestinationID: d.ID,
				Platform:      "youtube",
				AccountName:   d.Name,
				RemotePostID:  it.ID,
				Title:         it.Snippet.Title,
				URL:           "https://www.youtube.com/shorts/" + it.ID,
				Views:         views,
				Likes:         likes,
				Comments:      comments,
				Reach:         views,
				SyncedAt:      now,
			})
		}
		return out, nil

	case "facebook":
		pageID := firstNonEmpty(creds["pageId"], d.AccountIdentifier)
		token := creds["accessToken"]
		if pageID == "" || token == "" {
			return nil, fmt.Errorf("missing pageId or accessToken")
		}
		endpoint := fmt.Sprintf("%s/%s/%s/videos?fields=id,title,description,views,likes.summary(true),comments.summary(true),permalink_url&limit=15&access_token=%s",
			h.cfg.Facebook.GraphBaseURL, h.cfg.Facebook.GraphAPIVersion, url.PathEscape(pageID), url.QueryEscape(token))
		req, _ := http.NewRequestWithContext(ctx, http.MethodGet, endpoint, nil)
		resp, err := h.httpClient.Do(req)
		if err != nil {
			return nil, err
		}
		raw, _ := io.ReadAll(io.LimitReader(resp.Body, 2<<20))
		_ = resp.Body.Close()
		if resp.StatusCode >= 300 {
			return nil, fmt.Errorf("FB videos HTTP %d: %s", resp.StatusCode, truncateErr(raw))
		}
		var fbRes struct {
			Data []struct {
				ID           string `json:"id"`
				Title        string `json:"title"`
				Description  string `json:"description"`
				Views        int64  `json:"views"`
				PermalinkURL string `json:"permalink_url"`
				Likes        struct {
					Summary struct {
						TotalCount int64 `json:"total_count"`
					} `json:"summary"`
				} `json:"likes"`
				Comments struct {
					Summary struct {
						TotalCount int64 `json:"total_count"`
					} `json:"summary"`
				} `json:"comments"`
			} `json:"data"`
		}
		_ = json.Unmarshal(raw, &fbRes)
		out := make([]db.AnalyticsSnapshot, 0, len(fbRes.Data))
		for _, v := range fbRes.Data {
			link := v.PermalinkURL
			if strings.HasPrefix(link, "/") {
				link = strings.Replace(h.cfg.Facebook.GraphBaseURL, "graph.", "www.", 1) + link
			}
			out = append(out, db.AnalyticsSnapshot{
				DestinationID: d.ID,
				Platform:      "facebook",
				AccountName:   d.Name,
				RemotePostID:  v.ID,
				Title:         firstNonEmpty(v.Title, truncateText(v.Description, 60), v.ID),
				URL:           link,
				Views:         v.Views,
				Likes:         v.Likes.Summary.TotalCount,
				Comments:      v.Comments.Summary.TotalCount,
				Reach:         v.Views,
				SyncedAt:      now,
			})
		}
		return out, nil

	case "instagram":
		igUserID := firstNonEmpty(creds["igUserId"], d.AccountIdentifier)
		token := creds["accessToken"]
		if igUserID == "" || token == "" {
			return nil, fmt.Errorf("missing igUserId or accessToken")
		}
		endpoint := fmt.Sprintf("%s/%s/%s/media?fields=id,caption,permalink,like_count,comments_count&limit=15&access_token=%s",
			h.cfg.Facebook.GraphBaseURL, h.cfg.Facebook.GraphAPIVersion, url.PathEscape(igUserID), url.QueryEscape(token))
		req, _ := http.NewRequestWithContext(ctx, http.MethodGet, endpoint, nil)
		resp, err := h.httpClient.Do(req)
		if err != nil {
			return nil, err
		}
		raw, _ := io.ReadAll(io.LimitReader(resp.Body, 2<<20))
		_ = resp.Body.Close()
		if resp.StatusCode >= 300 {
			return nil, fmt.Errorf("IG media HTTP %d: %s", resp.StatusCode, truncateErr(raw))
		}
		var igRes struct {
			Data []struct {
				ID            string `json:"id"`
				Caption       string `json:"caption"`
				Permalink     string `json:"permalink"`
				LikeCount     int64  `json:"like_count"`
				CommentsCount int64  `json:"comments_count"`
			} `json:"data"`
		}
		_ = json.Unmarshal(raw, &igRes)
		out := make([]db.AnalyticsSnapshot, 0, len(igRes.Data))
		for _, m := range igRes.Data {
			out = append(out, db.AnalyticsSnapshot{
				DestinationID: d.ID,
				Platform:      "instagram",
				AccountName:   d.Name,
				RemotePostID:  m.ID,
				Title:         firstNonEmpty(truncateText(m.Caption, 60), m.ID),
				URL:           m.Permalink,
				Likes:         m.LikeCount,
				Comments:      m.CommentsCount,
				SyncedAt:      now,
			})
		}
		return out, nil

	case "telegram":
		botToken := creds["botToken"]
		chatID := firstNonEmpty(creds["chatId"], d.AccountIdentifier)
		if botToken == "" || chatID == "" {
			return nil, nil
		}
		base, err := h.telegramBase()
		if err != nil {
			return nil, err
		}
		endpoint := fmt.Sprintf("%s/bot%s/getChatMemberCount?chat_id=%s", base, botToken, url.QueryEscape(chatID))
		req, _ := http.NewRequestWithContext(ctx, http.MethodGet, endpoint, nil)
		resp, err := h.httpClient.Do(req)
		if err != nil {
			return nil, err
		}
		raw, _ := io.ReadAll(io.LimitReader(resp.Body, 1<<20))
		_ = resp.Body.Close()
		var cnt struct {
			OK     bool  `json:"ok"`
			Result int64 `json:"result"`
		}
		_ = json.Unmarshal(raw, &cnt)
		if !cnt.OK {
			return nil, nil
		}
		return []db.AnalyticsSnapshot{{
			DestinationID: d.ID,
			Platform:      "telegram",
			AccountName:   d.Name,
			RemotePostID:  "channel_members",
			Title:         d.Name + " (Channel Subscribers)",
			Reach:         cnt.Result,
			SyncedAt:      now,
		}}, nil

	default:
		return []db.AnalyticsSnapshot{}, nil
	}
}

// --- Shared Token-Scoped Helpers ---

func (h *Handler) exchangeYouTubeRefreshToken(ctx context.Context, clientID, clientSecret, refreshToken string) (string, error) {
	if clientID == "" || clientSecret == "" || refreshToken == "" {
		return "", fmt.Errorf("missing YouTube clientId, clientSecret, or refreshToken")
	}
	form := url.Values{}
	form.Set("client_id", clientID)
	form.Set("client_secret", clientSecret)
	form.Set("refresh_token", refreshToken)
	form.Set("grant_type", "refresh_token")

	req, _ := http.NewRequestWithContext(ctx, http.MethodPost, h.cfg.YouTube.OAuthTokenURL, strings.NewReader(form.Encode()))
	req.Header.Set("Content-Type", "application/x-www-form-urlencoded")
	resp, err := h.httpClient.Do(req)
	if err != nil {
		return "", err
	}
	raw, _ := io.ReadAll(io.LimitReader(resp.Body, 1<<20))
	_ = resp.Body.Close()
	if resp.StatusCode >= 300 {
		return "", fmt.Errorf("YouTube OAuth refresh failed (%d): %s", resp.StatusCode, truncateErr(raw))
	}
	var tok struct {
		AccessToken string `json:"access_token"`
	}
	if err := json.Unmarshal(raw, &tok); err != nil || tok.AccessToken == "" {
		return "", fmt.Errorf("YouTube OAuth returned empty access_token")
	}
	return tok.AccessToken, nil
}

func (h *Handler) uploadFacebookThumbnailWithToken(ctx context.Context, videoID, thumbPath, token string) error {
	f, err := os.Open(thumbPath)
	if err != nil {
		return err
	}
	defer f.Close()
	var body bytes.Buffer
	mw := multipart.NewWriter(&body)
	_ = mw.WriteField("access_token", token)
	_ = mw.WriteField("is_preferred", "true")
	part, err := mw.CreateFormFile("source", filepath.Base(thumbPath))
	if err != nil {
		return err
	}
	if _, err := io.Copy(part, f); err != nil {
		return err
	}
	_ = mw.Close()

	endpoint := fmt.Sprintf("%s/%s/%s/thumbnails", h.cfg.Facebook.GraphBaseURL, h.cfg.Facebook.GraphAPIVersion, url.PathEscape(videoID))
	req, _ := http.NewRequestWithContext(ctx, http.MethodPost, endpoint, &body)
	req.Header.Set("Content-Type", mw.FormDataContentType())
	resp, err := h.httpClient.Do(req)
	if err != nil {
		return err
	}
	raw, _ := io.ReadAll(io.LimitReader(resp.Body, 1<<20))
	_ = resp.Body.Close()
	if resp.StatusCode >= 300 {
		return fmt.Errorf("HTTP %d: %s", resp.StatusCode, truncateErr(raw))
	}
	return nil
}

// PostFirstComment posts a deferred first comment to a newly published Facebook or YouTube item.
func (h *Handler) PostFirstComment(ctx context.Context, d db.SocialDestination, remoteID, message string) (string, error) {
	message = strings.TrimSpace(message)
	if message == "" || strings.TrimSpace(remoteID) == "" {
		return "", nil
	}
	creds, err := h.cipher.DecryptMap(d.EncryptedCreds)
	if err != nil {
		return "", fmt.Errorf("failed to decrypt credentials: %w", err)
	}
	switch d.Platform {
	case "facebook":
		token := firstNonEmpty(creds["accessToken"], h.cfg.Facebook.PageAccessToken)
		if token == "" {
			return "", fmt.Errorf("missing Facebook accessToken")
		}
		return h.postFacebookCommentWithToken(ctx, remoteID, message, token)
	case "youtube":
		accessToken, err := h.exchangeYouTubeRefreshToken(ctx, creds["clientId"], creds["clientSecret"], creds["refreshToken"])
		if err != nil {
			return "", err
		}
		return h.postYouTubeCommentWithToken(ctx, remoteID, message, accessToken)
	default:
		return "", nil
	}
}

func (h *Handler) postFacebookCommentWithToken(ctx context.Context, objectID, message, token string) (string, error) {
	form := url.Values{}
	form.Set("message", message)
	form.Set("access_token", token)
	endpoint := fmt.Sprintf("%s/%s/%s/comments", h.cfg.Facebook.GraphBaseURL, h.cfg.Facebook.GraphAPIVersion, url.PathEscape(objectID))
	req, _ := http.NewRequestWithContext(ctx, http.MethodPost, endpoint, strings.NewReader(form.Encode()))
	req.Header.Set("Content-Type", "application/x-www-form-urlencoded")
	resp, err := h.httpClient.Do(req)
	if err != nil {
		return "", err
	}
	raw, _ := io.ReadAll(io.LimitReader(resp.Body, 1<<20))
	_ = resp.Body.Close()
	if resp.StatusCode >= 300 {
		return "", fmt.Errorf("HTTP %d: %s", resp.StatusCode, truncateErr(raw))
	}
	var out struct {
		ID string `json:"id"`
	}
	_ = json.Unmarshal(raw, &out)
	return out.ID, nil
}

func (h *Handler) uploadYouTubeThumbnailWithToken(ctx context.Context, videoID, thumbPath, accessToken string) error {
	rawImg, err := os.ReadFile(thumbPath)
	if err != nil {
		return err
	}
	ct := "image/jpeg"
	if strings.HasSuffix(strings.ToLower(thumbPath), ".png") {
		ct = "image/png"
	}
	endpoint := fmt.Sprintf("%s/upload/youtube/v3/thumbnails/set?videoId=%s&uploadType=media", h.cfg.YouTube.APIBaseURL, url.QueryEscape(videoID))
	req, _ := http.NewRequestWithContext(ctx, http.MethodPost, endpoint, bytes.NewReader(rawImg))
	req.Header.Set("Authorization", "Bearer "+accessToken)
	req.Header.Set("Content-Type", ct)
	resp, err := h.httpClient.Do(req)
	if err != nil {
		return err
	}
	raw, _ := io.ReadAll(io.LimitReader(resp.Body, 1<<20))
	_ = resp.Body.Close()
	if resp.StatusCode >= 300 {
		return fmt.Errorf("HTTP %d: %s", resp.StatusCode, truncateErr(raw))
	}
	return nil
}

func (h *Handler) postYouTubeCommentWithToken(ctx context.Context, videoID, text, accessToken string) (string, error) {
	payload, _ := json.Marshal(map[string]any{
		"snippet": map[string]any{
			"videoId": videoID,
			"topLevelComment": map[string]any{
				"snippet": map[string]any{
					"textOriginal": text,
				},
			},
		},
	})
	endpoint := fmt.Sprintf("%s/youtube/v3/commentThreads?part=snippet", h.cfg.YouTube.APIBaseURL)
	req, _ := http.NewRequestWithContext(ctx, http.MethodPost, endpoint, bytes.NewReader(payload))
	req.Header.Set("Authorization", "Bearer "+accessToken)
	req.Header.Set("Content-Type", "application/json")
	resp, err := h.httpClient.Do(req)
	if err != nil {
		return "", err
	}
	raw, _ := io.ReadAll(io.LimitReader(resp.Body, 1<<20))
	_ = resp.Body.Close()
	if resp.StatusCode >= 300 {
		return "", fmt.Errorf("HTTP %d: %s", resp.StatusCode, truncateErr(raw))
	}
	var out struct {
		ID string `json:"id"`
	}
	_ = json.Unmarshal(raw, &out)
	return out.ID, nil
}

func firstNonEmpty(vals ...string) string {
	for _, v := range vals {
		if strings.TrimSpace(v) != "" {
			return strings.TrimSpace(v)
		}
	}
	return ""
}

func truncateErr(raw []byte) string {
	s := strings.TrimSpace(string(raw))
	if len(s) > 220 {
		return s[:220] + "..."
	}
	return s
}

func truncateText(s string, maxRunes int) string {
	s = strings.TrimSpace(strings.ReplaceAll(s, "\n", " "))
	r := []rune(s)
	if len(r) <= maxRunes {
		return s
	}
	return string(r[:maxRunes]) + "..."
}
