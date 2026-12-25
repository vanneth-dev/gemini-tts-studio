package projects

import (
	"io"
	"net/http"
	"os"
	"os/exec"
	"path/filepath"
	"runtime"
	"sort"
	"strings"
	"time"

	"gemini-tts-studio/go/internal/httpjson"
)

type Summary struct {
	Slug          string `json:"slug"`
	Name          string `json:"name"`
	Series        string `json:"series"`
	StyleID       string `json:"styleId,omitempty"`
	FolderPath    string `json:"folderPath"`
	VideoPath     string `json:"videoPath,omitempty"`
	HasVideo      bool   `json:"hasVideo"`
	VideoURL      string `json:"videoUrl,omitempty"`
	HasThumbnail  bool   `json:"hasThumbnail"`
	ThumbnailURL  string `json:"thumbnailUrl,omitempty"`
	HasStoryboard bool   `json:"hasStoryboard"`
	HasTimings    bool   `json:"hasTimings"`
	HasCaptions   bool   `json:"hasCaptions"`
	HasPost       bool   `json:"hasPost"`
	SizeBytes     int64  `json:"sizeBytes"`
	CreatedAt     string `json:"createdAt"`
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
	mux.HandleFunc("POST /api/projects/open-folder/{slug...}", h.HandleOpenFolder)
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

func findProjectPost(dir string) (string, os.FileInfo, bool) {
	for _, candidate := range []string{
		filepath.Join(dir, "output", "post.txt"),
		filepath.Join(dir, "post.txt"),
		filepath.Join(dir, "assets", "post.txt"),
	} {
		if info, ok := fileExists(candidate); ok {
			return candidate, info, true
		}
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

func detectProjectStyle(dir, slug string) string {
	storyboardPath := filepath.Join(dir, "storyboard.json")
	if _, ok := fileExists(storyboardPath); ok {
		f, err := os.Open(storyboardPath)
		if err == nil {
			defer f.Close()
			buf, _ := io.ReadAll(io.LimitReader(f, 4096))
			content := string(buf)
			if strings.Contains(content, "clearing") || strings.Contains(content, "village") || strings.Contains(content, "alpine") {
				return "moderngl-3d"
			}
		}
		return "cartoon-3d-world"
	}
	if _, ok := fileExists(filepath.Join(dir, "render_pixar.m")); ok {
		return "pixar-3d"
	}
	if _, ok := fileExists(filepath.Join(dir, "render3d.m")); ok {
		return "pixar-3d"
	}
	if strings.HasSuffix(slug, "-3d") {
		return "pixar-3d"
	}
	if _, ok := fileExists(filepath.Join(dir, "render_2d.m")); ok {
		return "2d-story"
	}
	if strings.HasSuffix(slug, "-2d") {
		return "2d-story"
	}
	if _, ok := fileExists(filepath.Join(dir, "scene.m")); ok {
		return "coding-tutorial"
	}
	if _, ok := fileExists(filepath.Join(dir, "build_timeline.py")); ok {
		return "coding-tutorial"
	}
	if _, ok := fileExists(filepath.Join(dir, "assets", "shots", "veo_stitched.mp4")); ok {
		return "gemini-omni"
	}
	return ""
}

func hostPath(relPath string) string {
	hostRoot := strings.TrimRight(strings.TrimSpace(os.Getenv("TTS_HOST_ROOT")), "/")
	if hostRoot != "" {
		return hostRoot + "/" + strings.TrimLeft(filepath.ToSlash(relPath), "/")
	}
	if abs, err := filepath.Abs(relPath); err == nil {
		return abs
	}
	return filepath.ToSlash(relPath)
}

func resolveFolderPath(dir, slug string) string {
	if strings.TrimSpace(os.Getenv("TTS_HOST_ROOT")) != "" {
		return hostPath(filepath.Join("studio", "projects", filepath.FromSlash(slug)))
	}
	return hostPath(dir)
}

func buildSummary(dir, slug, name, series string, entry os.DirEntry) Summary {
	item := Summary{
		Slug:       slug,
		Name:       name,
		Series:     series,
		StyleID:    detectProjectStyle(dir, slug),
		FolderPath: resolveFolderPath(dir, slug),
	}
	var earliest, newest time.Time
	trackTime := func(t time.Time) {
		if t.IsZero() {
			return
		}
		if earliest.IsZero() || t.Before(earliest) {
			earliest = t
		}
		if newest.IsZero() || t.After(newest) {
			newest = t
		}
	}

	if vp, info, ok := findProjectVideo(dir); ok {
		item.HasVideo = true
		item.VideoURL = "/api/projects/media/video/" + slug
		if relVideo, err := filepath.Rel(dir, vp); err == nil {
			item.VideoPath = strings.TrimRight(item.FolderPath, "/") + "/" + filepath.ToSlash(relVideo)
		} else {
			item.VideoPath = filepath.ToSlash(vp)
		}
		item.SizeBytes = info.Size()
		trackTime(info.ModTime())
	}
	if _, info, ok := findProjectThumbnail(dir); ok {
		item.HasThumbnail = true
		item.ThumbnailURL = "/api/projects/media/thumbnail/" + slug
		trackTime(info.ModTime())
	}
	if info, ok := fileExists(filepath.Join(dir, "storyboard.json")); ok {
		item.HasStoryboard = true
		trackTime(info.ModTime())
	}
	if info, ok := fileExists(filepath.Join(dir, "timings.json")); ok {
		item.HasTimings = true
		trackTime(info.ModTime())
	}
	if _, info, ok := findProjectCaptions(dir); ok {
		item.HasCaptions = true
		trackTime(info.ModTime())
	}
	if _, info, ok := findProjectPost(dir); ok {
		item.HasPost = true
		trackTime(info.ModTime())
	}
	for _, scriptRel := range []string{filepath.Join("assets", "script.txt"), "script.txt"} {
		if info, ok := fileExists(filepath.Join(dir, scriptRel)); ok {
			trackTime(info.ModTime())
		}
	}
	if earliest.IsZero() || newest.IsZero() {
		if info, err := os.Stat(dir); err == nil {
			trackTime(info.ModTime())
		} else if entry != nil {
			if info, err := entry.Info(); err == nil {
				trackTime(info.ModTime())
			}
		}
	}
	item.CreatedAt = earliest.Format(time.RFC3339)
	item.UpdatedAt = newest.Format(time.RFC3339)
	return item
}

func (h *Handler) ListSummaries() ([]Summary, error) {
	entries, err := os.ReadDir(h.RootDir)
	if err != nil {
		if os.IsNotExist(err) {
			return []Summary{}, nil
		}
		return nil, err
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
		if items[i].CreatedAt != items[j].CreatedAt {
			return items[i].CreatedAt > items[j].CreatedAt
		}
		if items[i].UpdatedAt != items[j].UpdatedAt {
			return items[i].UpdatedAt > items[j].UpdatedAt
		}
		return items[i].Slug < items[j].Slug
	})

	return items, nil
}

func (h *Handler) HandleList(w http.ResponseWriter, r *http.Request) {
	items, err := h.ListSummaries()
	if err != nil {
		httpjson.Error(w, http.StatusInternalServerError, "failed to read projects directory")
		return
	}
	httpjson.Write(w, http.StatusOK, map[string]any{"projects": items})
}

// ResolveVideoPath validates a project slug and returns the path to its rendered MP4.
func (h *Handler) ResolveVideoPath(slug string) (string, bool) {
	if !isValidSlug(slug) {
		return "", false
	}
	parts := strings.Split(slug, "/")
	dir := filepath.Join(append([]string{h.RootDir}, parts...)...)
	target, _, ok := findProjectVideo(dir)
	return target, ok
}

// ResolveThumbnailPath validates a project slug and returns the path to its cover thumbnail image.
func (h *Handler) ResolveThumbnailPath(slug string) (string, bool) {
	if !isValidSlug(slug) {
		return "", false
	}
	parts := strings.Split(slug, "/")
	dir := filepath.Join(append([]string{h.RootDir}, parts...)...)
	target, _, ok := findProjectThumbnail(dir)
	return target, ok
}

// ResolveCaptionsPath validates a project slug and returns the path to its SRT captions file.
func (h *Handler) ResolveCaptionsPath(slug string) (string, bool) {
	if !isValidSlug(slug) {
		return "", false
	}
	parts := strings.Split(slug, "/")
	dir := filepath.Join(append([]string{h.RootDir}, parts...)...)
	target, _, ok := findProjectCaptions(dir)
	return target, ok
}

// ResolvePostPath validates a project slug and returns the path to its post.txt caption file.
func (h *Handler) ResolvePostPath(slug string) (string, bool) {
	if !isValidSlug(slug) {
		return "", false
	}
	parts := strings.Split(slug, "/")
	dir := filepath.Join(append([]string{h.RootDir}, parts...)...)
	target, _, ok := findProjectPost(dir)
	return target, ok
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
	case "post":
		target, _, ok = findProjectPost(dir)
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

func buildOpenCommand(folderPath string) string {
	shellPath := folderPath
	if strings.HasPrefix(shellPath, "~/") {
		shellPath = "$HOME/" + strings.TrimPrefix(shellPath, "~/")
	}
	return `open "` + shellPath + `"`
}

func (h *Handler) HandleOpenFolder(w http.ResponseWriter, r *http.Request) {
	slug := r.PathValue("slug")
	if !isValidSlug(slug) {
		httpjson.Error(w, http.StatusBadRequest, "invalid project slug")
		return
	}

	parts := strings.Split(slug, "/")
	dir := filepath.Join(append([]string{h.RootDir}, parts...)...)
	if !dirExists(dir) {
		httpjson.Error(w, http.StatusNotFound, "project not found")
		return
	}

	absDir, err := filepath.Abs(dir)
	if err != nil {
		absDir = dir
	}
	folderPath := resolveFolderPath(dir, slug)

	var cmd *exec.Cmd
	switch runtime.GOOS {
	case "darwin":
		cmd = exec.Command("open", absDir)
	case "windows":
		cmd = exec.Command("explorer", absDir)
	case "linux":
		xdgPath, lookErr := exec.LookPath("xdg-open")
		hasDisplay := os.Getenv("DISPLAY") != "" || os.Getenv("WAYLAND_DISPLAY") != ""
		if lookErr != nil || !hasDisplay {
			httpjson.Write(w, http.StatusNotImplemented, map[string]any{
				"ok":          false,
				"error":       "Running inside Docker: cannot launch host Finder/File Manager directly.",
				"openCommand": buildOpenCommand(folderPath),
				"folderPath":  folderPath,
			})
			return
		}
		cmd = exec.Command(xdgPath, absDir)
	default:
		httpjson.Write(w, http.StatusNotImplemented, map[string]any{
			"ok":          false,
			"error":       "Unsupported operating system for launching file manager.",
			"openCommand": buildOpenCommand(folderPath),
			"folderPath":  folderPath,
		})
		return
	}

	if err := cmd.Start(); err != nil {
		httpjson.Error(w, http.StatusInternalServerError, "failed to open folder")
		return
	}
	go func() {
		_ = cmd.Wait()
	}()

	httpjson.Write(w, http.StatusOK, map[string]any{
		"ok":         true,
		"folderPath": folderPath,
	})
}
