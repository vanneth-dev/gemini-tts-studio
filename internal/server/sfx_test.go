package server

import (
	"context"
	"os"
	"path/filepath"
	"testing"
)

func TestWAVPipelineWithSFXAndMP3(t *testing.T) {
	dir := t.TempDir()
	wavPath := filepath.Join(dir, "sample.wav")
	mp3Path := filepath.Join(dir, "sample.mp3")
	srtPath := filepath.Join(dir, "sample.srt")
	vttPath := filepath.Join(dir, "sample.vtt")

	// 1 second of 16-bit mono PCM at 24kHz
	pcm := make([]byte, 24000*2)
	if err := encodeWAV(context.Background(), pcm, 24000, 1.0, wavPath); err != nil {
		t.Fatalf("encodeWAV failed: %v", err)
	}

	cues, err := generateSubtitles("សួស្តី bro! ថ្ងៃនេះយើងប្រើ git rebase។", wavPath, srtPath, vttPath)
	if err != nil {
		t.Fatalf("generateSubtitles failed: %v", err)
	}
	if len(cues) == 0 {
		t.Fatalf("expected non-empty cues")
	}

	if _, err := mixAutoSFX(wavPath, cues, "balanced"); err != nil {
		t.Fatalf("mixAutoSFX failed: %v", err)
	}

	if err := encodeMP3FromWAV(context.Background(), wavPath, mp3Path); err != nil {
		t.Fatalf("encodeMP3FromWAV failed after mixAutoSFX: %v", err)
	}

	if info, err := os.Stat(mp3Path); err != nil || info.Size() == 0 {
		t.Fatalf("expected non-empty mp3 file, err=%v", err)
	}

	dur, err := readWAVDuration(wavPath)
	if err != nil || dur < 0.9 || dur > 1.1 {
		t.Fatalf("unexpected wav duration: %.3fs (err=%v)", dur, err)
	}
}
