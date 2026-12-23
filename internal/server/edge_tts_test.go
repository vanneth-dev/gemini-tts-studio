package server

import "testing"

func TestEdgeTTSProsody(t *testing.T) {
	rate, pitch, filter := edgeTTSProsody("km-KH-PisethNeural", "Clean native Khmer")
	if rate != "+0%" || pitch != "+0Hz" || filter != "" {
		t.Fatalf("got (%q, %q, %q), want (+0%%, +0Hz, empty filter)", rate, pitch, filter)
	}
}
