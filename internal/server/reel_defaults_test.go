package server

import (
	"strings"
	"testing"
)

func TestReelDefaults(t *testing.T) {
	for _, c := range [][4]string{{"", "", reelVoice, reelModel}, {"", "edge-neural-khmer", "km-KH-PisethNeural", "edge-neural-khmer"}, {"km-KH-SreymomNeural", "", "km-KH-SreymomNeural", "edge-neural-khmer"}, {"Puck", "custom", "Puck", "custom"}} {
		v, m := defaultVoiceModel(c[0], c[1])
		if v != c[2] || m != c[3] {
			t.Fatal(c, v, m)
		}
	}
	p := buildFullVideoPrompt(VideoGenRequest{}, ".", false)
	for _, s := range []string{reelStyle, reelVoice, reelModel, "AI recommendation", "45-60s", "enableSfx=false"} {
		if !strings.Contains(p, s) {
			t.Fatal(s)
		}
	}
	if strings.Contains(buildFullVideoPrompt(VideoGenRequest{}, ".", true), "/api/generate") {
		t.Fatal("existing audio triggered TTS")
	}
}

func TestCharonChuckle(t *testing.T) {
	for _, cue := range []string{"one short, soft, natural chuckle", "Skip the chuckle for serious material"} {
		if !strings.Contains(reelStyle, cue) {
			t.Fatal(cue)
		}
	}
	p := buildFullVideoPrompt(VideoGenRequest{VoiceStyle: "Read calmly without laughter."}, ".", false)
	if strings.Contains(p, "chuckle") || !strings.Contains(p, "Read calmly without laughter.") {
		t.Fatal("custom style overridden")
	}
}
