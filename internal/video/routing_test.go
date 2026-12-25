package video

import (
	"os"
	"path/filepath"
	"testing"
)

func TestResolveProjectParentAndSlug(t *testing.T) {
	root := t.TempDir()
	_ = os.MkdirAll(filepath.Join(root, "c++"), 0o755)
	_ = os.MkdirAll(filepath.Join(root, "dev-tools"), 0o755)
	_ = os.MkdirAll(filepath.Join(root, "dev-comedy"), 0o755)

	cases := []struct {
		name       string
		req        VideoGenRequest
		wantParent string
		wantSlug   string
	}{
		{
			name:       "auto routes cpp topic into existing c++ folder",
			req:        VideoGenRequest{ProjectName: "part-12-structs", Topic: "C++ Structs Tutorial"},
			wantParent: "c++",
			wantSlug:   "part-12-structs",
		},
		{
			name:       "respects explicit parent/slug",
			req:        VideoGenRequest{ProjectName: "rust/ownership-intro", Topic: "Rust Ownership"},
			wantParent: "rust",
			wantSlug:   "ownership-intro",
		},
		{
			name:       "routes 3d comedy into dev-comedy",
			req:        VideoGenRequest{ProjectName: "git-push-force-3d", VisualStyle: "pixar-3d"},
			wantParent: "dev-comedy",
			wantSlug:   "git-push-force-3d",
		},
		{
			name:       "creates new language parent for python",
			req:        VideoGenRequest{ProjectName: "fastapi-basics", Topic: "Python FastAPI intro"},
			wantParent: "python",
			wantSlug:   "fastapi-basics",
		},
	}

	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			parent, slug := resolveProjectParentAndSlug(root, tc.req)
			if parent != tc.wantParent || slug != tc.wantSlug {
				t.Fatalf("got (%q, %q), want (%q, %q)", parent, slug, tc.wantParent, tc.wantSlug)
			}
		})
	}
}
