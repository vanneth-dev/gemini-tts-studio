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
	Name          string `json:"name"`
	Series        string `json:"series"`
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
	mux.HandleFunc("GET /api/projects/media/{kind}/{slug...}", h.HandleServeMedia)
	mux.HandleFunc("GET /api/projects/{rest...}", h.handleLegacyMedia)
}

func (h *Handler) handleLegacyMedia(w http.ResponseWriter, r *http.Request) {
	parts := strings.Split(r.PathValue("rest"), "/")
	if len(parts) != 3 || parts[1] != "media" {
		http.NotFound(w, r)
		return
	}
	r.SetPathValue("slug", parts[0])
	r.SetPathValue("kind", parts[2])
	h.HandleServeMedia(w, r)
}

func isValidSlug(slug string) bool {
	if slug == "" || strings.HasPrefix(slug, "/") || strings.HasSuffix(slug, "/") || strings.Contains(slug, `\`) {
		return false
	}
	parts := strings.Split(slug, "/")
	if len(parts) < 1 || len(parts) > 2 {
		return false
	}
	for _, seg := range parts {
		if seg == "" || seg == "." || seg == ".." || filepath.Base(seg) != seg {
			return false
		}
	}
	return true
}

func fileExists(path string) (os.FileInfo, bool) {
	info, err := os.Stat(path)
	if err != nil || info.IsDir() {
		return nil, false
	}
	return info, true
}

func dirExists(path string) bool {
	info, err := os.Stat(path)
	return err == nil && info.IsDir()
}

func findNewestByExt(dir, ext string) (string, os.FileInfo, bool) {
	entries, err := os.ReadDir(dir)
	if err != nil {
		return "", nil, false
	}
	var bestPath string
	var bestInfo os.FileInfo
	for _, entry := range entries {
		if entry.IsDir() {
			continue
		}
		if !strings.EqualFold(filepath.Ext(entry.Name()), ext) {
			continue
		}
		candidate := filepath.Join(dir, entry.Name())
		info, ok := fileExists(candidate)
		if !ok {
			continue
		}
		if bestInfo == nil || info.ModTime().After(bestInfo.ModTime()) || (info.ModTime().Equal(bestInfo.ModTime()) && candidate < bestPath) {
			bestPath = candidate
			bestInfo = info
		}
	}
	if bestInfo == nil {
		return "", nil, false
	}
	return bestPath, bestInfo, true
}

func findProjectVideo(dir string) (string, os.FileInfo, bool) {
	outDir := filepath.Join(dir, "output")
	for _, name := range []string{"video.mp4", "reel.mp4"} {
		candidate := filepath.Join(outDir, name)
		if info, ok := fileExists(candidate); ok {
			return candidate, info, true
		}
	}
	return findNewestByExt(outDir, ".mp4")
}

func findProjectThumbnail(dir string) (string, os.FileInfo, bool) {
	outDir := filepath.Join(dir, "output")
	for _, name := range []string{"thumbnail.png", "thumbnail.jpg", "thumb.png", "cover.png"} {
		candidate := filepath.Join(outDir, name)
		if info, ok := fileExists(candidate); ok {
			return candidate, info, true
		}
	}
	return "", nil, false
}

func findProjectCaptions(dir string) (string, os.FileInfo, bool) {
	outDir := filepath.Join(dir, "output")
	primary := filepath.Join(outDir, "captions.srt")
	if info, ok := fileExists(primary); ok {
		return primary, info, true
	}
	if path, info, ok := findNewestByExt(outDir, ".srt"); ok {
		return path, info, true
	}
	fallback := filepath.Join(dir, "assets", "subtitles", "captions.srt")
	if info, ok := fileExists(fallback); ok {
		return fallback, info, true
	}
	return "", nil, false
}

func isProjectDir(dir string) bool {
	if _, _, ok := findProjectVideo(dir); ok {
		return true
	}
	if _, ok := fileExists(filepath.Join(dir, "storyboard.json")); ok {
		return true
	}
	if _, ok := fileExists(filepath.Join(dir, "timings.json")); ok {
		return true
	}
	return dirExists(filepath.Join(dir, "assets"))
}

func buildSummary(dir, slug, name, series string, entry os.DirEntry) Summary {
	item := Summary{
		Slug:   slug,
		Name:   name,
		Series: series,
	}
	var newest time.Time

	if _, info, ok := findProjectVideo(dir); ok {
		item.HasVideo = true
		item.VideoURL = "/api/projects/media/video/" + slug
		item.SizeBytes = info.Size()
		newest = info.ModTime()
	}
	if _, info, ok := findProjectThumbnail(dir); ok {
		item.HasThumbnail = true
		item.ThumbnailURL = "/api/projects/media/thumbnail/" + slug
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
	if _, info, ok := findProjectCaptions(dir); ok {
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
	return item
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
		name := entry.Name()
		dir := filepath.Join(h.RootDir, name)
		if isProjectDir(dir) {
			items = append(items, buildSummary(dir, name, name, "", entry))
			continue
		}

		children, err := os.ReadDir(dir)
		if err != nil {
			continue
		}
		for _, child := range children {
			if !child.IsDir() || strings.HasPrefix(child.Name(), ".") {
				continue
			}
			childName := child.Name()
			childDir := filepath.Join(dir, childName)
			if isProjectDir(childDir) || dirExists(filepath.Join(childDir, "output")) {
				slug := name + "/" + childName
				items = append(items, buildSummary(childDir, slug, childName, name, child))
			}
		}
	}

	sort.Slice(items, func(i, j int) bool {
		if items[i].UpdatedAt != items[j].UpdatedAt {
			return items[i].UpdatedAt > items[j].UpdatedAt
		}
		return items[i].Slug < items[j].Slug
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

	parts := strings.Split(slug, "/")
	dir := filepath.Join(append([]string{h.RootDir}, parts...)...)
	var target string
	var ok bool
	switch kind {
	case "video":
		target, _, ok = findProjectVideo(dir)
	case "thumbnail":
		target, _, ok = findProjectThumbnail(dir)
	case "captions":
		target, _, ok = findProjectCaptions(dir)
	case "storyboard":
		target = filepath.Join(dir, "storyboard.json")
		_, ok = fileExists(target)
	default:
		httpjson.Error(w, http.StatusBadRequest, "invalid media kind")
		return
	}

	if !ok {
		http.NotFound(w, r)
		return
	}
	http.ServeFile(w, r, target)
}
