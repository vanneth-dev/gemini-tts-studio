package facebook

import (
	"context"
	"encoding/json"
	"fmt"
	"os/exec"
	"strconv"
	"strings"
)

const MaxFacebookReelDurationSeconds = 90.0

type VideoMeta struct {
	Width           int
	Height          int
	DurationSeconds float64
}

type ffprobeOutput struct {
	Streams []struct {
		CodecType string            `json:"codec_type"`
		Width     int               `json:"width"`
		Height    int               `json:"height"`
		Duration  string            `json:"duration"`
		Tags      map[string]string `json:"tags"`
		SideData  []struct {
			Rotation int `json:"rotation"`
		} `json:"side_data_list"`
	} `json:"streams"`
	Format struct {
		Duration string `json:"duration"`
	} `json:"format"`
}

func ProbeVideoMeta(ctx context.Context, videoPath string) (VideoMeta, error) {
	if strings.TrimSpace(videoPath) == "" {
		return VideoMeta{}, fmt.Errorf("empty video path")
	}
	cmd := exec.CommandContext(
		ctx,
		"ffprobe",
		"-v", "quiet",
		"-print_format", "json",
		"-show_format",
		"-show_streams",
		videoPath,
	)
	out, err := cmd.Output()
	if err != nil {
		return VideoMeta{}, fmt.Errorf("ffprobe failed: %w", err)
	}

	var parsed ffprobeOutput
	if err := json.Unmarshal(out, &parsed); err != nil {
		return VideoMeta{}, fmt.Errorf("ffprobe json parse failed: %w", err)
	}

	var meta VideoMeta
	if d, err := strconv.ParseFloat(strings.TrimSpace(parsed.Format.Duration), 64); err == nil && d > 0 {
		meta.DurationSeconds = d
	}

	for _, s := range parsed.Streams {
		if s.CodecType != "video" {
			continue
		}
		w, h := s.Width, s.Height
		rotation := 0
		if rotStr, ok := s.Tags["rotate"]; ok {
			if r, err := strconv.Atoi(strings.TrimSpace(rotStr)); err == nil {
				rotation = r
			}
		}
		if rotation == 0 {
			for _, sd := range s.SideData {
				if sd.Rotation != 0 {
					rotation = sd.Rotation
					break
				}
			}
		}
		absRot := rotation % 360
		if absRot < 0 {
			absRot += 360
		}
		if absRot == 90 || absRot == 270 {
			w, h = h, w
		}
		meta.Width = w
		meta.Height = h
		if meta.DurationSeconds <= 0 {
			if d, err := strconv.ParseFloat(strings.TrimSpace(s.Duration), 64); err == nil && d > 0 {
				meta.DurationSeconds = d
			}
		}
		break
	}

	if meta.Width <= 0 && meta.Height <= 0 && meta.DurationSeconds <= 0 {
		return VideoMeta{}, fmt.Errorf("no video stream metadata found")
	}
	return meta, nil
}

func ShouldPublishAsPageVideo(meta VideoMeta) bool {
	if meta.DurationSeconds > MaxFacebookReelDurationSeconds {
		return true
	}
	if meta.Width > 0 && meta.Height > 0 && meta.Width > meta.Height {
		return true
	}
	return false
}
