package server

import (
	"path/filepath"
	"testing"
)

func TestStudioPaths(t *testing.T) {
	root := t.TempDir()
	t.Chdir(root)
	for _, key := range []string{"TTS_STUDIO_ROOT", "TTS_OUTPUT_DIR", "TTS_VIDEO_DIR", "TTS_MEMORY_PATH"} {
		t.Setenv(key, "")
	}
	cfg := loadConfig()
	if cfg.OutputDir != filepath.Join(root, "audio") || cfg.VideoOutputDir != filepath.Join(root, "reels") || cfg.MemoryPath != filepath.Join(root, "memory.json") {
		t.Fatal("expected project-local storage")
	}
	t.Setenv("TTS_STUDIO_ROOT", "studio folder")
	studio := filepath.Join(root, "studio folder")
	t.Setenv("TTS_OUTPUT_DIR", "custom")
	t.Setenv("TTS_VIDEO_DIR", filepath.Join(root, "movies"))
	t.Setenv("TTS_MEMORY_PATH", "voice.json")
	cfg = loadConfig()
	if cfg.StudioRoot != studio || cfg.OutputDir != filepath.Join(studio, "custom") || cfg.VideoOutputDir != filepath.Join(root, "movies") || cfg.MemoryPath != filepath.Join(studio, "voice.json") {
		t.Fatal("expected explicit storage overrides")
	}
}
