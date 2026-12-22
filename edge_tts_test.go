package main

import (
	"strings"
	"testing"
)

func TestEdgeTTSProsody(t *testing.T) {
	rate, pitch, filter := edgeTTSProsody("km-KH-PisethNeural", "Clean real human brother Khmer training voice")
	if rate != "+0%" || pitch != "+0Hz" {
		t.Fatalf("clean male = (%q, %q), want (+0%%, +0Hz)", rate, pitch)
	}
	if !strings.Contains(filter, "loudnorm=I=-16") {
		t.Fatalf("expected transparent loudnorm mastering, got %q", filter)
	}

	rate, pitch, _ = edgeTTSProsody("km-KH-PisethNeural", "funny reels bro")
	if rate != "+5%" || pitch != "+0Hz" {
		t.Fatalf("funny male = (%q, %q), want (+5%%, +0Hz)", rate, pitch)
	}

	rate, pitch, _ = edgeTTSProsody("km-KH-SreymomNeural", "clean natural")
	if rate != "+0%" || pitch != "+0Hz" {
		t.Fatalf("clean female = (%q, %q), want (+0%%, +0Hz)", rate, pitch)
	}
}
