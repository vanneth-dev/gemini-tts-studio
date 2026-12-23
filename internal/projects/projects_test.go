package projects

import (
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"testing"
)

func TestHandleListProjectsAndMedia(t *testing.T) {
	tmp := t.TempDir()
	projDir := filepath.Join(tmp, "demo-reel")
	if err := os.MkdirAll(filepath.Join(projDir, "output"), 0o755); err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(filepath.Join(projDir, "storyboard.json"), []byte(`{"title":"demo"}`), 0o644); err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(filepath.Join(projDir, "output", "video.mp4"), []byte("mp4bytes"), 0o644); err != nil {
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
	if len(payload.Projects) != 1 || payload.Projects[0].Slug != "demo-reel" || !payload.Projects[0].HasVideo || !payload.Projects[0].HasStoryboard {
		t.Fatalf("unexpected projects payload: %+v", payload.Projects)
	}

	mediaReq := httptest.NewRequest(http.MethodGet, "/api/projects/demo-reel/media/storyboard", nil)
	mediaRec := httptest.NewRecorder()
	mux.ServeHTTP(mediaRec, mediaReq)
	if mediaRec.Code != http.StatusOK || mediaRec.Body.String() != `{"title":"demo"}` {
		t.Fatalf("unexpected media response: %d %q", mediaRec.Code, mediaRec.Body.String())
	}
}
