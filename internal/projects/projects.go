package projects

import (
	"net/http"
	"os"
	"path/filepath"
	"sort"
	"strings"
	"time"

	"gemini-tts-studio/internal/httpjson"
)

type Summary struct {
	Slug          string `json:"slug"`
	HasVideo      bool   `json:"hasVideo"`
	VideoURL      string `json:"videoUrl,omitempty"`
	HasThumbnail  bool   `json:"hasThumbnail"`
	ThumbnailURL  string `json:"thumbnailUrl,omitempty"`
	HasStoryboard bool   `json:"hasStoryboard"`
	HasTimings    bool   `json:"hasTimings"`
	HasCaptions   bool   `json:"hasCaptions"`
	SizeBytes     int64  `json:"sizeBytes"`
	UpdatedAt     string `json:"updatedAt"`
}

type Handler struct {
	RootDir string
}

func NewHandler(rootDir string) *Handler {
	if strings.TrimSpace(rootDir) == "" {
		rootDir = filepath.Join("studio", "projects")
	}
	return &Handler{RootDir: rootDir}
}

func (h *Handler) Register(mux *http.ServeMux) {
	mux.HandleFunc("GET /api/projects", h.HandleList)
	mux.HandleFunc("GET /api/projects/{slug}/media/{kind}", h.HandleServeMedia)
}

func isValidSlug(slug string) bool {
	if slug == "" || slug == "." || slug == ".." {
		return false
	}
	if strings.ContainsAny(slug, `/\`) {
		return false
	}
	return filepath.Base(slug) == slug
}

func fileExists(path string) (os.FileInfo, bool) {
	info, err := os.Stat(path)
	if err != nil || info.IsDir() {
		return nil, false
	}
	return info, true
}

func (h *Handler) HandleList(w http.ResponseWriter, r *http.Request) {
	entries, err := os.ReadDir(h.RootDir)
	if err != nil {
		if os.IsNotExist(err) {
			httpjson.Write(w, http.StatusOK, map[string]any{"projects": []Summary{}})
			return
		}
		httpjson.Error(w, http.StatusInternalServerError, "failed to read projects directory")
		return
	}

	items := make([]Summary, 0, len(entries))
	for _, entry := range entries {
		if !entry.IsDir() || strings.HasPrefix(entry.Name(), ".") {
			continue
		}
		slug := entry.Name()
		dir := filepath.Join(h.RootDir, slug)
		item := Summary{Slug: slug}
		var newest time.Time

		if info, ok := fileExists(filepath.Join(dir, "output", "video.mp4")); ok {
			item.HasVideo = true
			item.VideoURL = "/api/projects/" + slug + "/media/video"
			item.SizeBytes = info.Size()
			newest = info.ModTime()
		}
		if info, ok := fileExists(filepath.Join(dir, "output", "thumbnail.png")); ok {
			item.HasThumbnail = true
			item.ThumbnailURL = "/api/projects/" + slug + "/media/thumbnail"
			if info.ModTime().After(newest) {
				newest = info.ModTime()
			}
		}
		if info, ok := fileExists(filepath.Join(dir, "storyboard.json")); ok {
			item.HasStoryboard = true
			if info.ModTime().After(newest) {
				newest = info.ModTime()
			}
		}
		if info, ok := fileExists(filepath.Join(dir, "timings.json")); ok {
			item.HasTimings = true
			if info.ModTime().After(newest) {
				newest = info.ModTime()
			}
		}
		if info, ok := fileExists(filepath.Join(dir, "output", "captions.srt")); ok {
			item.HasCaptions = true
			if info.ModTime().After(newest) {
				newest = info.ModTime()
			}
		}
		if newest.IsZero() {
			if info, err := entry.Info(); err == nil {
				newest = info.ModTime()
			}
		}
		item.UpdatedAt = newest.Format(time.RFC3339)
		items = append(items, item)
	}

	sort.Slice(items, func(i, j int) bool {
		return items[i].UpdatedAt > items[j].UpdatedAt
	})

	httpjson.Write(w, http.StatusOK, map[string]any{"projects": items})
}

func (h *Handler) HandleServeMedia(w http.ResponseWriter, r *http.Request) {
	slug := r.PathValue("slug")
	kind := r.PathValue("kind")
	if !isValidSlug(slug) {
		httpjson.Error(w, http.StatusBadRequest, "invalid project slug")
		return
	}

	dir := filepath.Join(h.RootDir, slug)
	var target string
	switch kind {
	case "video":
		target = filepath.Join(dir, "output", "video.mp4")
	case "thumbnail":
		target = filepath.Join(dir, "output", "thumbnail.png")
	case "captions":
		target = filepath.Join(dir, "output", "captions.srt")
	case "storyboard":
		target = filepath.Join(dir, "storyboard.json")
	default:
		httpjson.Error(w, http.StatusBadRequest, "invalid media kind")
		return
	}

	if _, ok := fileExists(target); !ok {
		http.NotFound(w, r)
		return
	}
	http.ServeFile(w, r, target)
}
