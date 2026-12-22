package main

import (
	"strings"
	"testing"
)

func TestEdgeTTSProsody(t *testing.T) {
	rate, pitch, filter := edgeTTSProsody("km-KH-PisethNeural", "Clean real human brother Khmer voice like Google TTS")
	if rate != "+2%" || pitch != "-3Hz" {
		t.Fatalf("clean male brother = (%q, %q), want (+2%%, -3Hz)", rate, pitch)
	}
	if !strings.Contains(filter, "equalizer=f=180") || !strings.Contains(filter, "acompressor=") {
		t.Fatalf("expected warm male vocal EQ + compressor, got %q", filter)
	}

	rate, pitch, _ = edgeTTSProsody("km-KH-PisethNeural", "funny reels bro")
	if rate != "+5%" || pitch != "-1Hz" {
		t.Fatalf("funny male = (%q, %q), want (+5%%, -1Hz)", rate, pitch)
	}

	rate, pitch, _ = edgeTTSProsody("km-KH-SreymomNeural", "clean natural")
	if rate != "+2%" || pitch != "+0Hz" {
		t.Fatalf("clean female = (%q, %q), want (+2%%, +0Hz)", rate, pitch)
	}
}
