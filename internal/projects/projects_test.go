package projects

import (
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"testing"
	"time"
)

func TestHandleListProjectsAndMedia(t *testing.T) {
	tmp := t.TempDir()

	// Standalone top-level project.
	standaloneDir := filepath.Join(tmp, "demo-reel")
	if err := os.MkdirAll(filepath.Join(standaloneDir, "output"), 0o755); err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(filepath.Join(standaloneDir, "storyboard.json"), []byte(`{"title":"demo"}`), 0o644); err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(filepath.Join(standaloneDir, "output", "video.mp4"), []byte("mp4bytes"), 0o644); err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(filepath.Join(standaloneDir, "output", "thumbnail.png"), []byte("pngbytes"), 0o644); err != nil {
		t.Fatal(err)
	}

	// Nested series projects under "cpp/".
	part1Dir := filepath.Join(tmp, "cpp", "part-1-before-learning-code")
	if err := os.MkdirAll(filepath.Join(part1Dir, "output"), 0o755); err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(filepath.Join(part1Dir, "storyboard.json"), []byte(`{"title":"cpp-1"}`), 0o644); err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(filepath.Join(part1Dir, "output", "video.mp4"), []byte("cpp1mp4"), 0o644); err != nil {
		t.Fatal(err)
	}

	part2Dir := filepath.Join(tmp, "cpp", "part-2-variables")
	if err := os.MkdirAll(filepath.Join(part2Dir, "output"), 0o755); err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(filepath.Join(part2Dir, "output", "captions.srt"), []byte("1\n00:00:00,000 --> 00:00:01,000\nHi\n"), 0o644); err != nil {
		t.Fatal(err)
	}

	// Hidden dir and non-project dir should be ignored.
	if err := os.MkdirAll(filepath.Join(tmp, ".hidden", "output"), 0o755); err != nil {
		t.Fatal(err)
	}
	if err := os.MkdirAll(filepath.Join(tmp, "cpp", ".draft", "output"), 0o755); err != nil {
		t.Fatal(err)
	}
	if err := os.MkdirAll(filepath.Join(tmp, "empty-folder", "notes"), 0o755); err != nil {
		t.Fatal(err)
	}

	// Set matching timestamps on nested parts to verify slug ascending tie-breaker,
	// and an older timestamp on standalone so nested parts sort first.
	newer := time.Date(2026, 5, 1, 12, 0, 0, 0, time.UTC)
	older := time.Date(2026, 4, 1, 12, 0, 0, 0, time.UTC)
	for _, p := range []string{
		filepath.Join(part1Dir, "storyboard.json"),
		filepath.Join(part1Dir, "output", "video.mp4"),
		filepath.Join(part2Dir, "output", "captions.srt"),
	} {
		if err := os.Chtimes(p, newer, newer); err != nil {
			t.Fatal(err)
		}
	}
	for _, p := range []string{
		filepath.Join(standaloneDir, "storyboard.json"),
		filepath.Join(standaloneDir, "output", "video.mp4"),
		filepath.Join(standaloneDir, "output", "thumbnail.png"),
	} {
		if err := os.Chtimes(p, older, older); err != nil {
			t.Fatal(err)
		}
	}

	mux := http.NewServeMux()
	NewHandler(tmp).Register(mux)

	req := httptest.NewRequest(http.MethodGet, "/api/projects", nil)
	rec := httptest.NewRecorder()
	mux.ServeHTTP(rec, req)

	if rec.Code != http.StatusOK {
		t.Fatalf("expected 200, got %d", rec.Code)
	}
	var payload struct {
		Projects []Summary `json:"projects"`
	}
	if err := json.Unmarshal(rec.Body.Bytes(), &payload); err != nil {
		t.Fatal(err)
	}
	if len(payload.Projects) != 3 {
		t.Fatalf("expected 3 projects, got %d: %+v", len(payload.Projects), payload.Projects)
	}

	// Verify order: part-1, part-2 (same newer timestamp, sorted by slug asc), then demo-reel (older).
	p0 := payload.Projects[0]
	if p0.Slug != "cpp/part-1-before-learning-code" || p0.Name != "part-1-before-learning-code" || p0.Series != "cpp" {
		t.Fatalf("unexpected first project: %+v", p0)
	}
	if !p0.HasVideo || p0.VideoURL != "/api/projects/media/video/cpp/part-1-before-learning-code" || !p0.HasStoryboard {
		t.Fatalf("unexpected first project media flags: %+v", p0)
	}

	p1 := payload.Projects[1]
	if p1.Slug != "cpp/part-2-variables" || p1.Name != "part-2-variables" || p1.Series != "cpp" || !p1.HasCaptions {
		t.Fatalf("unexpected second project: %+v", p1)
	}

	p2 := payload.Projects[2]
	if p2.Slug != "demo-reel" || p2.Name != "demo-reel" || p2.Series != "" {
		t.Fatalf("unexpected standalone project: %+v", p2)
	}
	if !p2.HasVideo || p2.VideoURL != "/api/projects/media/video/demo-reel" || !p2.HasThumbnail || p2.ThumbnailURL != "/api/projects/media/thumbnail/demo-reel" {
		t.Fatalf("unexpected standalone media URLs: %+v", p2)
	}

	// Serve standalone media via new route.
	mediaReq := httptest.NewRequest(http.MethodGet, "/api/projects/media/storyboard/demo-reel", nil)
	mediaRec := httptest.NewRecorder()
	mux.ServeHTTP(mediaRec, mediaReq)
	if mediaRec.Code != http.StatusOK || mediaRec.Body.String() != `{"title":"demo"}` {
		t.Fatalf("unexpected standalone media response: %d %q", mediaRec.Code, mediaRec.Body.String())
	}

	// Serve nested series media via new route.
	nestedReq := httptest.NewRequest(http.MethodGet, "/api/projects/media/video/cpp/part-1-before-learning-code", nil)
	nestedRec := httptest.NewRecorder()
	mux.ServeHTTP(nestedRec, nestedReq)
	if nestedRec.Code != http.StatusOK || nestedRec.Body.String() != "cpp1mp4" {
		t.Fatalf("unexpected nested media response: %d %q", nestedRec.Code, nestedRec.Body.String())
	}

	// Serve standalone media via backward-compatible legacy route.
	legacyReq := httptest.NewRequest(http.MethodGet, "/api/projects/demo-reel/media/storyboard", nil)
	legacyRec := httptest.NewRecorder()
	mux.ServeHTTP(legacyRec, legacyReq)
	if legacyRec.Code != http.StatusOK || legacyRec.Body.String() != `{"title":"demo"}` {
		t.Fatalf("unexpected legacy media response: %d %q", legacyRec.Code, legacyRec.Body.String())
	}
}

func TestHandleServeMediaRejectsTraversalAndInvalidKind(t *testing.T) {
	tmp := t.TempDir()
	h := NewHandler(tmp)
	mux := http.NewServeMux()
	h.Register(mux)

	badSlugs := []string{
		"",
		"../secret",
		"cpp/../secret",
		"/demo",
		"demo/",
		`cpp\part-1`,
		"a/b/c",
		".",
		"..",
	}
	for _, slug := range badSlugs {
		req := httptest.NewRequest(http.MethodGet, "/api/projects/media/storyboard/placeholder", nil)
		req.SetPathValue("kind", "storyboard")
		req.SetPathValue("slug", slug)
		rec := httptest.NewRecorder()
		h.HandleServeMedia(rec, req)
		if rec.Code != http.StatusBadRequest {
			t.Errorf("slug %q: expected 400, got %d", slug, rec.Code)
		}
	}

	// Encoded traversal through mux must also return 400.
	encodedCases := []string{
		"/api/projects/media/storyboard/%2e%2e/secret",
		"/api/projects/media/storyboard/cpp/%2e%2e/secret",
		"/api/projects/media/unknown/demo-reel",
		"/api/projects/media/unknown/cpp/part-1-before-learning-code",
	}
	for _, urlPath := range encodedCases {
		req := httptest.NewRequest(http.MethodGet, urlPath, nil)
		rec := httptest.NewRecorder()
		mux.ServeHTTP(rec, req)
		if rec.Code != http.StatusBadRequest {
			t.Errorf("url %q: expected 400, got %d", urlPath, rec.Code)
		}
	}
}

func TestAlternativeVideoThumbnailAndCaptionsFilenames(t *testing.T) {
	tmp := t.TempDir()

	// Project 1: legacy output/reel.mp4 + output/cover.png + assets/subtitles/captions.srt.
	reelDir := filepath.Join(tmp, "legacy-reel")
	if err := os.MkdirAll(filepath.Join(reelDir, "output"), 0o755); err != nil {
		t.Fatal(err)
	}
	if err := os.MkdirAll(filepath.Join(reelDir, "assets", "subtitles"), 0o755); err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(filepath.Join(reelDir, "output", "reel.mp4"), []byte("reel-mp4"), 0o644); err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(filepath.Join(reelDir, "output", "cover.png"), []byte("cover-png"), 0o644); err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(filepath.Join(reelDir, "assets", "subtitles", "captions.srt"), []byte("asset-srt"), 0o644); err != nil {
		t.Fatal(err)
	}

	// Project 2: custom output/my_custom_video.mp4 (newer than old_cut.mp4) + output/thumbnail.jpg + output/custom.srt.
	customDir := filepath.Join(tmp, "custom-proj")
	if err := os.MkdirAll(filepath.Join(customDir, "output"), 0o755); err != nil {
		t.Fatal(err)
	}
	oldPath := filepath.Join(customDir, "output", "old_cut.mp4")
	newPath := filepath.Join(customDir, "output", "my_custom_video.mp4")
	if err := os.WriteFile(oldPath, []byte("old-mp4"), 0o644); err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(newPath, []byte("custom-mp4"), 0o644); err != nil {
		t.Fatal(err)
	}
	older := time.Date(2026, 3, 1, 10, 0, 0, 0, time.UTC)
	newer := time.Date(2026, 3, 2, 10, 0, 0, 0, time.UTC)
	if err := os.Chtimes(oldPath, older, older); err != nil {
		t.Fatal(err)
	}
	if err := os.Chtimes(newPath, newer, newer); err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(filepath.Join(customDir, "output", "thumbnail.jpg"), []byte("thumb-jpg"), 0o644); err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(filepath.Join(customDir, "output", "custom.srt"), []byte("custom-srt"), 0o644); err != nil {
		t.Fatal(err)
	}

	mux := http.NewServeMux()
	NewHandler(tmp).Register(mux)

	listReq := httptest.NewRequest(http.MethodGet, "/api/projects", nil)
	listRec := httptest.NewRecorder()
	mux.ServeHTTP(listRec, listReq)
	if listRec.Code != http.StatusOK {
		t.Fatalf("expected 200, got %d", listRec.Code)
	}
	var payload struct {
		Projects []Summary `json:"projects"`
	}
	if err := json.Unmarshal(listRec.Body.Bytes(), &payload); err != nil {
		t.Fatal(err)
	}
	if len(payload.Projects) != 2 {
		t.Fatalf("expected 2 projects, got %d: %+v", len(payload.Projects), payload.Projects)
	}
	bySlug := map[string]Summary{}
	for _, p := range payload.Projects {
		bySlug[p.Slug] = p
	}
	for _, slug := range []string{"legacy-reel", "custom-proj"} {
		p, ok := bySlug[slug]
		if !ok {
			t.Fatalf("missing project %q in %+v", slug, payload.Projects)
		}
		if !p.HasVideo || !p.HasThumbnail || !p.HasCaptions {
			t.Fatalf("expected video/thumbnail/captions for %q, got %+v", slug, p)
		}
	}

	cases := []struct {
		url  string
		want string
	}{
		{"/api/projects/media/video/legacy-reel", "reel-mp4"},
		{"/api/projects/media/thumbnail/legacy-reel", "cover-png"},
		{"/api/projects/media/captions/legacy-reel", "asset-srt"},
		{"/api/projects/media/video/custom-proj", "custom-mp4"},
		{"/api/projects/media/thumbnail/custom-proj", "thumb-jpg"},
		{"/api/projects/media/captions/custom-proj", "custom-srt"},
	}
	for _, tc := range cases {
		req := httptest.NewRequest(http.MethodGet, tc.url, nil)
		rec := httptest.NewRecorder()
		mux.ServeHTTP(rec, req)
		if rec.Code != http.StatusOK || rec.Body.String() != tc.want {
			t.Errorf("GET %s: got %d %q, want 200 %q", tc.url, rec.Code, rec.Body.String(), tc.want)
		}
	}
}

func TestCreatedAtAndDefaultSortOrder(t *testing.T) {
	tmp := t.TempDir()

	// Project A: created earliest (Jan 1 via assets/script.txt), updated latest (May 10 via video.mp4).
	projA := filepath.Join(tmp, "proj-a")
	if err := os.MkdirAll(filepath.Join(projA, "assets"), 0o755); err != nil {
		t.Fatal(err)
	}
	if err := os.MkdirAll(filepath.Join(projA, "output"), 0o755); err != nil {
		t.Fatal(err)
	}
	scriptA := filepath.Join(projA, "assets", "script.txt")
	videoA := filepath.Join(projA, "output", "video.mp4")
	if err := os.WriteFile(scriptA, []byte("script a"), 0o644); err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(videoA, []byte("mp4 a"), 0o644); err != nil {
		t.Fatal(err)
	}
	tJan1 := time.Date(2026, 1, 1, 10, 0, 0, 0, time.UTC)
	tMay10 := time.Date(2026, 5, 10, 10, 0, 0, 0, time.UTC)
	if err := os.Chtimes(scriptA, tJan1, tJan1); err != nil {
		t.Fatal(err)
	}
	if err := os.Chtimes(videoA, tMay10, tMay10); err != nil {
		t.Fatal(err)
	}

	// Project B: created newest (Apr 1 via script.txt), updated Apr 2 via storyboard.json.
	projB := filepath.Join(tmp, "proj-b")
	if err := os.MkdirAll(projB, 0o755); err != nil {
		t.Fatal(err)
	}
	scriptB := filepath.Join(projB, "script.txt")
	storyB := filepath.Join(projB, "storyboard.json")
	if err := os.WriteFile(scriptB, []byte("script b"), 0o644); err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(storyB, []byte(`{}`), 0o644); err != nil {
		t.Fatal(err)
	}
	tApr1 := time.Date(2026, 4, 1, 10, 0, 0, 0, time.UTC)
	tApr2 := time.Date(2026, 4, 2, 10, 0, 0, 0, time.UTC)
	if err := os.Chtimes(scriptB, tApr1, tApr1); err != nil {
		t.Fatal(err)
	}
	if err := os.Chtimes(storyB, tApr2, tApr2); err != nil {
		t.Fatal(err)
	}

	mux := http.NewServeMux()
	NewHandler(tmp).Register(mux)

	req := httptest.NewRequest(http.MethodGet, "/api/projects", nil)
	rec := httptest.NewRecorder()
	mux.ServeHTTP(rec, req)
	if rec.Code != http.StatusOK {
		t.Fatalf("expected 200, got %d", rec.Code)
	}
	var payload struct {
		Projects []Summary `json:"projects"`
	}
	if err := json.Unmarshal(rec.Body.Bytes(), &payload); err != nil {
		t.Fatal(err)
	}
	if len(payload.Projects) != 2 {
		t.Fatalf("expected 2 projects, got %d", len(payload.Projects))
	}

	// proj-b was created Apr 1 > proj-a created Jan 1, even though proj-a was updated May 10.
	if payload.Projects[0].Slug != "proj-b" || payload.Projects[1].Slug != "proj-a" {
		t.Fatalf("expected CreatedAt DESC order [proj-b, proj-a], got [%s, %s]", payload.Projects[0].Slug, payload.Projects[1].Slug)
	}
	if payload.Projects[0].CreatedAt == "" || payload.Projects[0].UpdatedAt == "" {
		t.Fatalf("expected non-empty CreatedAt and UpdatedAt for proj-b: %+v", payload.Projects[0])
	}
	gotCreatedA, err := time.Parse(time.RFC3339, payload.Projects[1].CreatedAt)
	if err != nil || !gotCreatedA.Equal(tJan1) {
		t.Fatalf("expected proj-a CreatedAt=%s, got %q (err=%v)", tJan1.Format(time.RFC3339), payload.Projects[1].CreatedAt, err)
	}
	gotUpdatedA, err := time.Parse(time.RFC3339, payload.Projects[1].UpdatedAt)
	if err != nil || !gotUpdatedA.Equal(tMay10) {
		t.Fatalf("expected proj-a UpdatedAt=%s, got %q (err=%v)", tMay10.Format(time.RFC3339), payload.Projects[1].UpdatedAt, err)
	}
}

func TestDetectProjectStyle(t *testing.T) {
	tmp := t.TempDir()

	// 1. coding-tutorial via scene.m
	codingDir := filepath.Join(tmp, "cpp-intro")
	if err := os.MkdirAll(filepath.Join(codingDir, "output"), 0o755); err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(filepath.Join(codingDir, "output", "video.mp4"), []byte("mp4"), 0o644); err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(filepath.Join(codingDir, "scene.m"), []byte("// objc"), 0o644); err != nil {
		t.Fatal(err)
	}

	// 2. cartoon-3d-world via storyboard.json with "office"
	cartoonDir := filepath.Join(tmp, "office-story")
	if err := os.MkdirAll(cartoonDir, 0o755); err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(filepath.Join(cartoonDir, "storyboard.json"), []byte(`{"env":"office"}`), 0o644); err != nil {
		t.Fatal(err)
	}

	// 3. moderngl-3d via storyboard.json with "clearing"
	modernDir := filepath.Join(tmp, "forest-story")
	if err := os.MkdirAll(modernDir, 0o755); err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(filepath.Join(modernDir, "storyboard.json"), []byte(`{"env":"clearing"}`), 0o644); err != nil {
		t.Fatal(err)
	}

	mux := http.NewServeMux()
	NewHandler(tmp).Register(mux)

	req := httptest.NewRequest(http.MethodGet, "/api/projects", nil)
	rec := httptest.NewRecorder()
	mux.ServeHTTP(rec, req)
	if rec.Code != http.StatusOK {
		t.Fatalf("expected 200, got %d", rec.Code)
	}
	var payload struct {
		Projects []Summary `json:"projects"`
	}
	if err := json.Unmarshal(rec.Body.Bytes(), &payload); err != nil {
		t.Fatal(err)
	}

	gotStyles := map[string]string{}
	for _, p := range payload.Projects {
		gotStyles[p.Slug] = p.StyleID
	}

	wantStyles := map[string]string{
		"cpp-intro":    "coding-tutorial",
		"office-story": "cartoon-3d-world",
		"forest-story": "moderngl-3d",
	}
	for slug, want := range wantStyles {
		if gotStyles[slug] != want {
			t.Errorf("slug %q: got styleId %q, want %q", slug, gotStyles[slug], want)
		}
	}
}

func TestFolderAndVideoPath(t *testing.T) {
	tmp := t.TempDir()
	projDir := filepath.Join(tmp, "demo-reel")
	if err := os.MkdirAll(filepath.Join(projDir, "output"), 0o755); err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(filepath.Join(projDir, "output", "video.mp4"), []byte("mp4bytes"), 0o644); err != nil {
		t.Fatal(err)
	}

	t.Setenv("TTS_HOST_ROOT", "/host/studio")

	mux := http.NewServeMux()
	NewHandler(tmp).Register(mux)

	req := httptest.NewRequest(http.MethodGet, "/api/projects", nil)
	rec := httptest.NewRecorder()
	mux.ServeHTTP(rec, req)
	if rec.Code != http.StatusOK {
		t.Fatalf("expected 200, got %d", rec.Code)
	}
	var payload struct {
		Projects []Summary `json:"projects"`
	}
	if err := json.Unmarshal(rec.Body.Bytes(), &payload); err != nil {
		t.Fatal(err)
	}
	if len(payload.Projects) != 1 {
		t.Fatalf("expected 1 project, got %d", len(payload.Projects))
	}
	p := payload.Projects[0]
	if p.FolderPath != "/host/studio/studio/projects/demo-reel" {
		t.Errorf("got folderPath %q, want %q", p.FolderPath, "/host/studio/studio/projects/demo-reel")
	}
	if p.VideoPath != "/host/studio/studio/projects/demo-reel/output/video.mp4" {
		t.Errorf("got videoPath %q, want %q", p.VideoPath, "/host/studio/studio/projects/demo-reel/output/video.mp4")
	}
}

func TestHandleOpenFolderValidationAndNotFound(t *testing.T) {
	tmp := t.TempDir()
	h := NewHandler(tmp)
	mux := http.NewServeMux()
	h.Register(mux)

	badSlugs := []string{
		"",
		"../secret",
		"cpp/../secret",
		"a/b/c",
	}
	for _, slug := range badSlugs {
		req := httptest.NewRequest(http.MethodPost, "/api/projects/open-folder/placeholder", nil)
		req.SetPathValue("slug", slug)
		rec := httptest.NewRecorder()
		h.HandleOpenFolder(rec, req)
		if rec.Code != http.StatusBadRequest {
			t.Errorf("slug %q: expected 400, got %d", slug, rec.Code)
		}
	}

	// Encoded traversal via mux must also return 400.
	traversalReq := httptest.NewRequest(http.MethodPost, "/api/projects/open-folder/%2e%2e/secret", nil)
	traversalRec := httptest.NewRecorder()
	mux.ServeHTTP(traversalRec, traversalReq)
	if traversalRec.Code != http.StatusBadRequest {
		t.Errorf("encoded traversal: expected 400, got %d", traversalRec.Code)
	}

	// Missing projects must return 404.
	missingURLs := []string{
		"/api/projects/open-folder/does-not-exist",
		"/api/projects/open-folder/cpp/does-not-exist",
	}
	for _, urlPath := range missingURLs {
		req := httptest.NewRequest(http.MethodPost, urlPath, nil)
		rec := httptest.NewRecorder()
		mux.ServeHTTP(rec, req)
		if rec.Code != http.StatusNotFound {
			t.Errorf("POST %s: expected 404, got %d", urlPath, rec.Code)
		}
	}
}

func TestProjectPostDetectionAndServing(t *testing.T) {
	tmp := t.TempDir()

	// Project with output/post.txt
	projOut := filepath.Join(tmp, "post-output")
	if err := os.MkdirAll(filepath.Join(projOut, "output"), 0o755); err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(filepath.Join(projOut, "output", "video.mp4"), []byte("mp4"), 0o644); err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(filepath.Join(projOut, "output", "post.txt"), []byte("Caption from output"), 0o644); err != nil {
		t.Fatal(err)
	}

	// Project with assets/post.txt fallback
	projAssets := filepath.Join(tmp, "post-assets")
	if err := os.MkdirAll(filepath.Join(projAssets, "assets"), 0o755); err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(filepath.Join(projAssets, "assets", "post.txt"), []byte("Caption from assets"), 0o644); err != nil {
		t.Fatal(err)
	}

	// Project without post.txt
	projNone := filepath.Join(tmp, "no-post")
	if err := os.MkdirAll(projNone, 0o755); err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(filepath.Join(projNone, "storyboard.json"), []byte(`{}`), 0o644); err != nil {
		t.Fatal(err)
	}

	mux := http.NewServeMux()
	NewHandler(tmp).Register(mux)

	listReq := httptest.NewRequest(http.MethodGet, "/api/projects", nil)
	listRec := httptest.NewRecorder()
	mux.ServeHTTP(listRec, listReq)
	if listRec.Code != http.StatusOK {
		t.Fatalf("expected 200, got %d", listRec.Code)
	}
	var payload struct {
		Projects []Summary `json:"projects"`
	}
	if err := json.Unmarshal(listRec.Body.Bytes(), &payload); err != nil {
		t.Fatal(err)
	}
	bySlug := map[string]Summary{}
	for _, p := range payload.Projects {
		bySlug[p.Slug] = p
	}
	if !bySlug["post-output"].HasPost {
		t.Errorf("expected HasPost=true for post-output")
	}
	if !bySlug["post-assets"].HasPost {
		t.Errorf("expected HasPost=true for post-assets")
	}
	if bySlug["no-post"].HasPost {
		t.Errorf("expected HasPost=false for no-post")
	}

	// Serve output/post.txt
	req1 := httptest.NewRequest(http.MethodGet, "/api/projects/media/post/post-output", nil)
	rec1 := httptest.NewRecorder()
	mux.ServeHTTP(rec1, req1)
	if rec1.Code != http.StatusOK || rec1.Body.String() != "Caption from output" {
		t.Fatalf("GET post-output: got %d %q", rec1.Code, rec1.Body.String())
	}

	// Serve assets/post.txt
	req2 := httptest.NewRequest(http.MethodGet, "/api/projects/media/post/post-assets", nil)
	rec2 := httptest.NewRecorder()
	mux.ServeHTTP(rec2, req2)
	if rec2.Code != http.StatusOK || rec2.Body.String() != "Caption from assets" {
		t.Fatalf("GET post-assets: got %d %q", rec2.Code, rec2.Body.String())
	}

	// 404 when missing
	req3 := httptest.NewRequest(http.MethodGet, "/api/projects/media/post/no-post", nil)
	rec3 := httptest.NewRecorder()
	mux.ServeHTTP(rec3, req3)
	if rec3.Code != http.StatusNotFound {
		t.Fatalf("GET no-post: expected 404, got %d", rec3.Code)
	}
}

func TestPortableHomeHostRootAndOpenCommand(t *testing.T) {
	tmp := t.TempDir()
	projDir := filepath.Join(tmp, "demo-reel")
	if err := os.MkdirAll(filepath.Join(projDir, "output"), 0o755); err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(filepath.Join(projDir, "output", "video.mp4"), []byte("mp4"), 0o644); err != nil {
		t.Fatal(err)
	}

	t.Setenv("TTS_HOST_ROOT", "~/Development/gemini-tts-studio")

	mux := http.NewServeMux()
	NewHandler(tmp).Register(mux)

	req := httptest.NewRequest(http.MethodGet, "/api/projects", nil)
	rec := httptest.NewRecorder()
	mux.ServeHTTP(rec, req)
	if rec.Code != http.StatusOK {
		t.Fatalf("expected 200, got %d", rec.Code)
	}
	var payload struct {
		Projects []Summary `json:"projects"`
	}
	if err := json.Unmarshal(rec.Body.Bytes(), &payload); err != nil {
		t.Fatal(err)
	}
	if len(payload.Projects) != 1 {
		t.Fatalf("expected 1 project, got %d", len(payload.Projects))
	}

	p := payload.Projects[0]
	wantFolder := "~/Development/gemini-tts-studio/studio/projects/demo-reel"
	wantVideo := "~/Development/gemini-tts-studio/studio/projects/demo-reel/output/video.mp4"
	if p.FolderPath != wantFolder {
		t.Errorf("got folderPath %q, want %q", p.FolderPath, wantFolder)
	}
	if p.VideoPath != wantVideo {
		t.Errorf("got videoPath %q, want %q", p.VideoPath, wantVideo)
	}

	gotCmd := buildOpenCommand(p.FolderPath)
	wantCmd := `open "$HOME/Development/gemini-tts-studio/studio/projects/demo-reel"`
	if gotCmd != wantCmd {
		t.Errorf("got openCommand %q, want %q", gotCmd, wantCmd)
	}
	if gotAbs := buildOpenCommand("/abs/path"); gotAbs != `open "/abs/path"` {
		t.Errorf("got abs openCommand %q, want %q", gotAbs, `open "/abs/path"`)
	}
}
