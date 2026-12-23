package server

import (
	"bytes"
	"context"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"net/url"
	"os"
	"strconv"
	"strings"
	"time"
)

const (
	fbMinLeadSeconds  = 10 * 60
	fbFeedMaxDays     = 30
	fbReelsMaxDays    = 29
	fbMaxUploadMemory = 64 << 20 // 64 MiB multipart form buffer
)

type fbScheduleFeedRequest struct {
	Message              string `json:"message"`
	Link                 string `json:"link,omitempty"`
	ScheduledPublishTime int64  `json:"scheduledPublishTime,omitempty"`
	PublishNow           bool   `json:"publishNow,omitempty"`
	PageID               string `json:"pageId,omitempty"`
	AccessToken          string `json:"accessToken,omitempty"`
}

type fbScheduleReelJSONRequest struct {
	ProjectSlug          string `json:"projectSlug"`
	Description          string `json:"description"`
	ScheduledPublishTime int64  `json:"scheduledPublishTime,omitempty"`
	PublishNow           bool   `json:"publishNow,omitempty"`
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

func (s *Server) fbGraphRoot() string {
	base := strings.TrimRight(strings.TrimSpace(s.cfg.Facebook.GraphBaseURL), "/")
	if base == "" {
		base = "https://graph.facebook.com"
	}
	ver := strings.Trim(strings.TrimSpace(s.cfg.Facebook.GraphAPIVersion), "/")
	if ver == "" {
		ver = "v26.0"
	}
	return base + "/" + ver
}

func (s *Server) resolveFacebookCreds(r *http.Request, bodyPageID, bodyToken string) (string, string) {
	pageID := strings.TrimSpace(bodyPageID)
	if pageID == "" {
		pageID = strings.TrimSpace(r.Header.Get("X-Facebook-Page-Id"))
	}
	if pageID == "" {
		pageID = strings.TrimSpace(r.URL.Query().Get("pageId"))
	}
	if pageID == "" {
		pageID = s.cfg.Facebook.PageID
	}

	token := strings.TrimSpace(bodyToken)
	if token == "" {
		token = strings.TrimSpace(r.Header.Get("X-Facebook-Access-Token"))
	}
	if token == "" {
		token = s.cfg.Facebook.PageAccessToken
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

func (s *Server) fbDoJSON(ctx context.Context, method, endpoint string, payload any) (map[string]any, int, error) {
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

	resp, err := s.httpClient.Do(req)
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

func (s *Server) handleFacebookConfig(w http.ResponseWriter, r *http.Request) {
	root := s.fbGraphRoot()
	pageID := s.cfg.Facebook.PageID
	pageTokenSet := s.cfg.Facebook.PageAccessToken != ""
	pageRef := pageID
	if pageRef == "" {
		pageRef = "{page-id}"
	}

	writeJSON(w, http.StatusOK, map[string]any{
		"configured":      pageID != "" && pageTokenSet,
		"hasPageId":       pageID != "",
		"hasAccessToken":  pageTokenSet,
		"pageId":          pageID,
		"graphBaseUrl":    s.cfg.Facebook.GraphBaseURL,
		"graphApiVersion": s.cfg.Facebook.GraphAPIVersion,
		"endpoints": map[string]string{
			"feed":           fmt.Sprintf("%s/%s/feed", root, pageRef),
			"scheduledPosts": fmt.Sprintf("%s/%s/scheduled_posts", root, pageRef),
			"videoReels":     fmt.Sprintf("%s/%s/video_reels", root, pageRef),
		},
	})
}

func (s *Server) handleFacebookListScheduled(w http.ResponseWriter, r *http.Request) {
	pageID, token := s.resolveFacebookCreds(r, "", "")
	if pageID == "" || token == "" {
		writeError(w, http.StatusBadRequest, "Facebook Page ID and Page Access Token are required. Set FACEBOOK_PAGE_ID and FACEBOOK_PAGE_ACCESS_TOKEN in .env or provide override credentials.")
		return
	}

	params := url.Values{}
	params.Set("fields", "id,message,created_time,scheduled_publish_time,permalink_url,full_picture")
	params.Set("limit", "50")
	params.Set("access_token", token)

	endpoint := fmt.Sprintf("%s/%s/scheduled_posts?%s", s.fbGraphRoot(), url.PathEscape(pageID), params.Encode())
	data, status, err := s.fbDoJSON(r.Context(), http.MethodGet, endpoint, nil)
	if err != nil {
		writeError(w, status, err.Error())
		return
	}

	writeJSON(w, http.StatusOK, map[string]any{
		"ok":     true,
		"pageId": pageID,
		"posts":  data["data"],
		"paging": data["paging"],
	})
}

func (s *Server) handleFacebookSchedulePost(w http.ResponseWriter, r *http.Request) {
	var req fbScheduleFeedRequest
	if err := json.NewDecoder(io.LimitReader(r.Body, 2<<20)).Decode(&req); err != nil {
		writeError(w, http.StatusBadRequest, "Invalid JSON request body.")
		return
	}

	pageID, token := s.resolveFacebookCreds(r, req.PageID, req.AccessToken)
	if pageID == "" || token == "" {
		writeError(w, http.StatusBadRequest, "Facebook Page ID and Page Access Token are required. Configure them in .env or override credentials.")
		return
	}

	req.Message = strings.TrimSpace(req.Message)
	req.Link = strings.TrimSpace(req.Link)
	if req.Message == "" && req.Link == "" {
		writeError(w, http.StatusBadRequest, "Either message or link is required.")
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
			writeError(w, http.StatusBadRequest, err.Error())
			return
		}
		payload["published"] = false
		payload["scheduled_publish_time"] = req.ScheduledPublishTime
	}

	endpoint := fmt.Sprintf("%s/%s/feed", s.fbGraphRoot(), url.PathEscape(pageID))
	result, status, err := s.fbDoJSON(r.Context(), http.MethodPost, endpoint, payload)
	if err != nil {
		writeError(w, status, err.Error())
		return
	}

	writeJSON(w, http.StatusOK, map[string]any{
		"ok":                   true,
		"postId":               result["id"],
		"pageId":               pageID,
		"published":            req.PublishNow,
		"scheduledPublishTime": req.ScheduledPublishTime,
		"raw":                  result,
	})
}

func (s *Server) handleFacebookScheduleReel(w http.ResponseWriter, r *http.Request) {
	var (
		description          string
		scheduledPublishTime int64
		publishNow           bool
		bodyPageID           string
		bodyToken            string
		videoReader          io.Reader
		videoSize            int64
		cleanup              func()
	)

	ct := strings.ToLower(r.Header.Get("Content-Type"))
	if strings.HasPrefix(ct, "multipart/form-data") {
		if err := r.ParseMultipartForm(fbMaxUploadMemory); err != nil {
			writeError(w, http.StatusBadRequest, "Failed to parse multipart form: "+err.Error())
			return
		}
		description = strings.TrimSpace(r.FormValue("description"))
		publishNow = strings.EqualFold(strings.TrimSpace(r.FormValue("publishNow")), "true")
		bodyPageID = r.FormValue("pageId")
		bodyToken = r.FormValue("accessToken")
		if rawTime := strings.TrimSpace(r.FormValue("scheduledPublishTime")); rawTime != "" {
			parsed, err := strconv.ParseInt(rawTime, 10, 64)
			if err != nil {
				writeError(w, http.StatusBadRequest, "scheduledPublishTime must be a valid Unix timestamp in seconds.")
				return
			}
			scheduledPublishTime = parsed
		}

		file, header, err := r.FormFile("video")
		if err != nil {
			writeError(w, http.StatusBadRequest, "Video file field 'video' is required for multipart upload.")
			return
		}
		videoReader = file
		videoSize = header.Size
		cleanup = func() { _ = file.Close() }
	} else {
		var req fbScheduleReelJSONRequest
		if err := json.NewDecoder(io.LimitReader(r.Body, 2<<20)).Decode(&req); err != nil {
			writeError(w, http.StatusBadRequest, "Invalid JSON request body.")
			return
		}
		req.ProjectSlug = strings.TrimSpace(req.ProjectSlug)
		if req.ProjectSlug == "" {
			writeError(w, http.StatusBadRequest, "projectSlug is required (or upload an MP4 via multipart/form-data).")
			return
		}
		videoPath, ok := s.projects.ResolveVideoPath(req.ProjectSlug)
		if !ok {
			writeError(w, http.StatusNotFound, "Rendered MP4 not found for project: "+req.ProjectSlug)
			return
		}
		f, err := os.Open(videoPath)
		if err != nil {
			writeError(w, http.StatusInternalServerError, "Failed to open project video: "+err.Error())
			return
		}
		info, err := f.Stat()
		if err != nil {
			_ = f.Close()
			writeError(w, http.StatusInternalServerError, "Failed to inspect project video: "+err.Error())
			return
		}
		videoReader = f
		videoSize = info.Size()
		cleanup = func() { _ = f.Close() }
		description = strings.TrimSpace(req.Description)
		scheduledPublishTime = req.ScheduledPublishTime
		publishNow = req.PublishNow
		bodyPageID = req.PageID
		bodyToken = req.AccessToken
	}
	if cleanup != nil {
		defer cleanup()
	}

	pageID, token := s.resolveFacebookCreds(r, bodyPageID, bodyToken)
	if pageID == "" || token == "" {
		writeError(w, http.StatusBadRequest, "Facebook Page ID and Page Access Token are required. Configure them in .env or override credentials.")
		return
	}

	if !publishNow {
		if err := validateFacebookScheduleWindow(scheduledPublishTime, fbReelsMaxDays); err != nil {
			writeError(w, http.StatusBadRequest, err.Error())
			return
		}
	}

	reelsEndpoint := fmt.Sprintf("%s/%s/video_reels", s.fbGraphRoot(), url.PathEscape(pageID))

	// Step 1: Initialize Reels upload session
	startResp, status, err := s.fbDoJSON(r.Context(), http.MethodPost, reelsEndpoint, map[string]any{
		"upload_phase": "start",
		"access_token": token,
	})
	if err != nil {
		writeError(w, status, "Reel start phase failed: "+err.Error())
		return
	}

	videoID, _ := startResp["video_id"].(string)
	uploadURL, _ := startResp["upload_url"].(string)
	if videoID == "" || uploadURL == "" {
		writeError(w, http.StatusBadGateway, "Facebook did not return video_id and upload_url.")
		return
	}

	// Step 2: Upload MP4 bytes to rupload.facebook.com
	uploadReq, err := http.NewRequestWithContext(r.Context(), http.MethodPost, uploadURL, videoReader)
	if err != nil {
		writeError(w, http.StatusInternalServerError, "Failed to build Reel upload request: "+err.Error())
		return
	}
	uploadReq.Header.Set("Authorization", "OAuth "+token)
	uploadReq.Header.Set("offset", "0")
	uploadReq.Header.Set("file_size", strconv.FormatInt(videoSize, 10))
	uploadReq.Header.Set("Content-Type", "application/octet-stream")
	uploadReq.ContentLength = videoSize

	uploadResp, err := s.httpClient.Do(uploadReq)
	if err != nil {
		writeError(w, http.StatusBadGateway, "Reel binary upload failed: "+err.Error())
		return
	}
	uploadBody, _ := io.ReadAll(io.LimitReader(uploadResp.Body, 2<<20))
	_ = uploadResp.Body.Close()
	if uploadResp.StatusCode < 200 || uploadResp.StatusCode >= 300 {
		writeError(w, uploadResp.StatusCode, "Reel upload phase failed: "+parseFBGraphError(uploadBody, uploadResp.StatusCode))
		return
	}

	// Step 3: Finish and schedule (or publish now)
	finishPayload := map[string]any{
		"upload_phase": "finish",
		"video_id":     videoID,
		"access_token": token,
	}
	if description != "" {
		finishPayload["description"] = description
	}
	if publishNow {
		finishPayload["video_state"] = "PUBLISHED"
	} else {
		finishPayload["video_state"] = "SCHEDULED"
		finishPayload["scheduled_publish_time"] = scheduledPublishTime
	}

	finishResp, status, err := s.fbDoJSON(r.Context(), http.MethodPost, reelsEndpoint, finishPayload)
	if err != nil {
		writeError(w, status, "Reel finish phase failed: "+err.Error())
		return
	}

	writeJSON(w, http.StatusOK, map[string]any{
		"ok":                   true,
		"videoId":              videoID,
		"pageId":               pageID,
		"videoState":           finishPayload["video_state"],
		"scheduledPublishTime": scheduledPublishTime,
		"raw":                  finishResp,
	})
}

func (s *Server) handleFacebookReelStatus(w http.ResponseWriter, r *http.Request) {
	videoID := strings.TrimSpace(r.PathValue("videoId"))
	if videoID == "" {
		writeError(w, http.StatusBadRequest, "videoId is required.")
		return
	}
	_, token := s.resolveFacebookCreds(r, "", "")
	if token == "" {
		writeError(w, http.StatusBadRequest, "Facebook Page Access Token is required.")
		return
	}

	params := url.Values{}
	params.Set("fields", "status")
	params.Set("access_token", token)

	endpoint := fmt.Sprintf("%s/%s?%s", s.fbGraphRoot(), url.PathEscape(videoID), params.Encode())
	data, status, err := s.fbDoJSON(r.Context(), http.MethodGet, endpoint, nil)
	if err != nil {
		writeError(w, status, err.Error())
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{
		"ok":      true,
		"videoId": videoID,
		"status":  data["status"],
	})
}

func (s *Server) handleFacebookDeletePost(w http.ResponseWriter, r *http.Request) {
	postID := strings.TrimSpace(r.PathValue("postId"))
	if postID == "" {
		writeError(w, http.StatusBadRequest, "postId is required.")
		return
	}
	_, token := s.resolveFacebookCreds(r, "", "")
	if token == "" {
		writeError(w, http.StatusBadRequest, "Facebook Page Access Token is required.")
		return
	}

	params := url.Values{}
	params.Set("access_token", token)
	endpoint := fmt.Sprintf("%s/%s?%s", s.fbGraphRoot(), url.PathEscape(postID), params.Encode())

	data, status, err := s.fbDoJSON(r.Context(), http.MethodDelete, endpoint, nil)
	if err != nil {
		writeError(w, status, err.Error())
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{
		"ok":     true,
		"postId": postID,
		"raw":    data,
	})
}
