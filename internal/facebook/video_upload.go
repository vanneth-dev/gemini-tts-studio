package facebook

import (
	"bytes"
	"context"
	"encoding/json"
	"fmt"
	"io"
	"mime/multipart"
	"net/http"
	"net/url"
	"os"
	"path/filepath"
	"strconv"
	"strings"
)

type PageVideoUploadParams struct {
	GraphBaseURL         string
	GraphAPIVersion      string
	PageID               string
	AccessToken          string
	VideoPath            string
	Title                string
	Description          string
	PublishNow           bool
	ScheduledPublishTime int64
}

type PageVideoUploadResult struct {
	VideoID    string
	VideoState string
	Raw        map[string]any
}

func UploadPageVideoResumable(ctx context.Context, client *http.Client, p PageVideoUploadParams) (PageVideoUploadResult, error) {
	fi, err := os.Stat(p.VideoPath)
	if err != nil {
		return PageVideoUploadResult{}, fmt.Errorf("video file unreadable: %w", err)
	}
	fileSize := fi.Size()

	videoBase := strings.Replace(strings.TrimRight(p.GraphBaseURL, "/"), "graph.", "graph-video.", 1)
	endpoint := fmt.Sprintf("%s/%s/%s/videos", videoBase, strings.Trim(p.GraphAPIVersion, "/"), url.PathEscape(p.PageID))

	startForm := url.Values{}
	startForm.Set("upload_phase", "start")
	startForm.Set("file_size", strconv.FormatInt(fileSize, 10))
	startForm.Set("access_token", p.AccessToken)

	startRaw, err := postFormJSON(ctx, client, endpoint, startForm, "FB Video start")
	if err != nil {
		return PageVideoUploadResult{}, err
	}

	uploadSessionID, _ := startRaw["upload_session_id"].(string)
	videoID, _ := startRaw["video_id"].(string)
	startOffset, err := parseOffsetField(startRaw["start_offset"])
	if err != nil || uploadSessionID == "" || videoID == "" {
		return PageVideoUploadResult{}, fmt.Errorf("FB Video start returned invalid response")
	}
	endOffset, err := parseOffsetField(startRaw["end_offset"])
	if err != nil {
		return PageVideoUploadResult{}, fmt.Errorf("FB Video start returned invalid end_offset")
	}

	vf, err := os.Open(p.VideoPath)
	if err != nil {
		return PageVideoUploadResult{}, fmt.Errorf("failed to open video: %w", err)
	}
	defer vf.Close()

	baseName := filepath.Base(p.VideoPath)
	for startOffset < endOffset {
		chunkLen := endOffset - startOffset
		if chunkLen <= 0 {
			break
		}
		if _, err := vf.Seek(startOffset, io.SeekStart); err != nil {
			return PageVideoUploadResult{}, fmt.Errorf("failed to seek video chunk: %w", err)
		}

		var body bytes.Buffer
		mw := multipart.NewWriter(&body)
		_ = mw.WriteField("upload_phase", "transfer")
		_ = mw.WriteField("upload_session_id", uploadSessionID)
		_ = mw.WriteField("start_offset", strconv.FormatInt(startOffset, 10))
		_ = mw.WriteField("access_token", p.AccessToken)

		part, err := mw.CreateFormFile("video_file_chunk", baseName)
		if err != nil {
			return PageVideoUploadResult{}, fmt.Errorf("failed to build video chunk: %w", err)
		}
		if _, err := io.CopyN(part, vf, chunkLen); err != nil {
			return PageVideoUploadResult{}, fmt.Errorf("failed to read video chunk: %w", err)
		}
		if err := mw.Close(); err != nil {
			return PageVideoUploadResult{}, fmt.Errorf("failed to finalize video chunk: %w", err)
		}

		req, err := http.NewRequestWithContext(ctx, http.MethodPost, endpoint, &body)
		if err != nil {
			return PageVideoUploadResult{}, err
		}
		req.Header.Set("Content-Type", mw.FormDataContentType())
		resp, err := client.Do(req)
		if err != nil {
			return PageVideoUploadResult{}, fmt.Errorf("FB Video transfer failed: %w", err)
		}
		respBytes, _ := io.ReadAll(io.LimitReader(resp.Body, 2<<20))
		_ = resp.Body.Close()
		if resp.StatusCode < 200 || resp.StatusCode >= 300 {
			return PageVideoUploadResult{}, fmt.Errorf("FB Video transfer failed (%d): %s", resp.StatusCode, parseFBGraphError(respBytes, resp.StatusCode))
		}

		var transferResp map[string]any
		if err := json.Unmarshal(respBytes, &transferResp); err != nil {
			return PageVideoUploadResult{}, fmt.Errorf("FB Video transfer invalid json: %w", err)
		}
		nextStart, err := parseOffsetField(transferResp["start_offset"])
		if err != nil {
			return PageVideoUploadResult{}, fmt.Errorf("FB Video transfer invalid start_offset")
		}
		nextEnd, err := parseOffsetField(transferResp["end_offset"])
		if err != nil {
			return PageVideoUploadResult{}, fmt.Errorf("FB Video transfer invalid end_offset")
		}
		if nextStart == startOffset && nextEnd == endOffset {
			return PageVideoUploadResult{}, fmt.Errorf("FB Video transfer stalled at offset %d", startOffset)
		}
		startOffset = nextStart
		endOffset = nextEnd
	}

	finishForm := url.Values{}
	finishForm.Set("upload_phase", "finish")
	finishForm.Set("upload_session_id", uploadSessionID)
	finishForm.Set("access_token", p.AccessToken)
	if strings.TrimSpace(p.Title) != "" {
		finishForm.Set("title", strings.TrimSpace(p.Title))
	}
	if strings.TrimSpace(p.Description) != "" {
		finishForm.Set("description", strings.TrimSpace(p.Description))
	}

	videoState := "PUBLISHED"
	if !p.PublishNow && p.ScheduledPublishTime > 0 {
		finishForm.Set("published", "false")
		finishForm.Set("scheduled_publish_time", strconv.FormatInt(p.ScheduledPublishTime, 10))
		videoState = "SCHEDULED"
	} else {
		finishForm.Set("published", "true")
	}

	finishRaw, err := postFormJSON(ctx, client, endpoint, finishForm, "FB Video finish")
	if err != nil {
		return PageVideoUploadResult{}, err
	}

	return PageVideoUploadResult{
		VideoID:    videoID,
		VideoState: videoState,
		Raw:        finishRaw,
	}, nil
}

func postFormJSON(ctx context.Context, client *http.Client, endpoint string, form url.Values, phase string) (map[string]any, error) {
	req, err := http.NewRequestWithContext(ctx, http.MethodPost, endpoint, strings.NewReader(form.Encode()))
	if err != nil {
		return nil, err
	}
	req.Header.Set("Content-Type", "application/x-www-form-urlencoded")
	resp, err := client.Do(req)
	if err != nil {
		return nil, fmt.Errorf("%s failed: %w", phase, err)
	}
	rawBytes, _ := io.ReadAll(io.LimitReader(resp.Body, 2<<20))
	_ = resp.Body.Close()
	if resp.StatusCode < 200 || resp.StatusCode >= 300 {
		return nil, fmt.Errorf("%s failed (%d): %s", phase, resp.StatusCode, parseFBGraphError(rawBytes, resp.StatusCode))
	}
	var out map[string]any
	if err := json.Unmarshal(rawBytes, &out); err != nil {
		return nil, fmt.Errorf("%s invalid json: %w", phase, err)
	}
	return out, nil
}

func parseOffsetField(v any) (int64, error) {
	switch val := v.(type) {
	case string:
		return strconv.ParseInt(strings.TrimSpace(val), 10, 64)
	case float64:
		return int64(val), nil
	default:
		return 0, fmt.Errorf("unexpected offset type")
	}
}
