package main

import (
	"encoding/binary"
	"fmt"
	"io"
	"math"
	"math/rand"
	"os"
	"strings"
)

type SFXEvent struct {
	TimeSec float64 `json:"timeSec"`
	Type    string  `json:"type"`
	Label   string  `json:"label"`
}

// mixAutoSFX reads a 16-bit mono PCM WAV file, places smart cue-matched SFX with a cooldown,
// and writes the mixed WAV back to wavPath. Returns the list of placed SFX events.
func mixAutoSFX(wavPath string, cues []SubtitleCue, level string) ([]SFXEvent, error) {
	if len(cues) == 0 {
		return nil, nil
	}

	f, err := os.Open(wavPath)
	if err != nil {
		return nil, err
	}
	header := make([]byte, 44)
	if _, err := io.ReadFull(f, header); err != nil {
		f.Close()
		return nil, err
	}
	sampleRate := int(binary.LittleEndian.Uint32(header[24:28]))
	rawPCM, err := io.ReadAll(f)
	f.Close()
	if err != nil || sampleRate <= 0 || len(rawPCM) < 2 {
		return nil, fmt.Errorf("invalid wav for sfx mixing")
	}

	numSamples := len(rawPCM) / 2
	mix := make([]float64, numSamples)
	for i := 0; i < numSamples; i++ {
		mix[i] = float64(int16(binary.LittleEndian.Uint16(rawPCM[i*2:i*2+2]))) / 32768.0
	}

	gain := 0.22 // balanced (~ -13 dB)
	switch strings.ToLower(strings.TrimSpace(level)) {
	case "subtle":
		gain = 0.14
	case "punchy":
		gain = 0.32
	}

	events := planSFXEvents(cues)
	for _, ev := range events {
		sfx := synthSFX(ev.Type, sampleRate)
		offset := int(ev.TimeSec * float64(sampleRate))
		if offset < 0 {
			offset = 0
		}
		for i, s := range sfx {
			idx := offset + i
			if idx >= numSamples {
				break
			}
			mix[idx] += s * gain
		}
	}

	// Soft-limit to prevent clipping while keeping voice loud & clean
	outPCM := make([]byte, numSamples*2)
	for i, v := range mix {
		if v > 0.92 || v < -0.92 {
			v = math.Tanh(v)
		}
		if v > 0.99 {
			v = 0.99
		} else if v < -0.99 {
			v = -0.99
		}
		binary.LittleEndian.PutUint16(outPCM[i*2:i*2+2], uint16(int16(v*32767.0)))
	}

	out, err := os.Create(wavPath)
	if err != nil {
		return nil, err
	}
	if _, err := out.Write(header); err != nil {
		out.Close()
		return nil, err
	}
	if _, err := out.Write(outPCM); err != nil {
		out.Close()
		return nil, err
	}
	return events, out.Close()
}

func planSFXEvents(cues []SubtitleCue) []SFXEvent {
	var events []SFXEvent
	lastTime := -10.0
	const minCooldown = 4.2 // seconds between SFX so it stays clean & non-spammy

	for i, c := range cues {
		lower := strings.ToLower(c.Text)
		if c.StartSec-lastTime < minCooldown && i != len(cues)-1 {
			continue
		}

		sfxType := ""
		label := ""

		switch {
		case i == 0:
			sfxType = "pop"
			label = "Hook Pop"
		case i == len(cues)-1 || containsAny(lower, "follow", "save ទុក"):
			sfxType = "sparkle"
			label = "Outro Chime"
		case containsAny(lower, "ហាម", "ដាច់ខាត", "push force", "push --force", "conflict"):
			sfxType = "boom"
			label = "Warning Boom"
		case containsAny(lower, "លាក់លុយ", "ដេញវាយ", "កំពប់", "ផ្ទុះ", "កូដខ្មោច", "សង្សារ"):
			sfxType = "boing"
			label = "Comedy Pop"
		case containsAny(lower, "boss", "save ហ្គេម", "approve", "merge"):
			sfxType = "coin"
			label = "Game Coin"
		case containsAny(lower, "git add", "git commit", "git push", "git pull", "git clone", "git status", "git diff", "git restore", "git stash", "git revert"):
			sfxType = "click"
			label = "Command Click"
		case containsAny(lower, "ទីមួយ", "ទីពីរ", "ទីបី", "ទីបួន", "១.", "២.", "៣.", "៤."):
			sfxType = "pop"
			label = "Step Pop"
		case c.StartSec-lastTime >= 16.0:
			sfxType = "whoosh"
			label = "Transition Whoosh"
		}

		if sfxType != "" {
			t := c.StartSec
			if sfxType == "boing" || sfxType == "sparkle" {
				// Land slightly toward end of punchline / CTA
				t = c.StartSec + (c.EndSec-c.StartSec)*0.55
			}
			events = append(events, SFXEvent{TimeSec: t, Type: sfxType, Label: label})
			lastTime = t
		}
	}
	return events
}

func containsAny(s string, subs ...string) bool {
	for _, sub := range subs {
		if strings.Contains(s, sub) {
			return true
		}
	}
	return false
}

// synthSFX synthesizes clean, studio-friendly 24kHz mono SFX waveforms.
func synthSFX(kind string, sr int) []float64 {
	switch kind {
	case "pop":
		return synthPop(sr)
	case "click":
		return synthClick(sr)
	case "whoosh":
		return synthWhoosh(sr)
	case "coin":
		return synthCoin(sr)
	case "boom":
		return synthBoom(sr)
	case "boing":
		return synthBoing(sr)
	case "sparkle":
		return synthSparkle(sr)
	default:
		return synthPop(sr)
	}
}

func synthPop(sr int) []float64 {
	n := int(0.11 * float64(sr))
	buf := make([]float64, n)
	phase := 0.0
	for i := 0; i < n; i++ {
		t := float64(i) / float64(n)
		freq := 320.0 + 520.0*math.Pow(1.0-t, 2.2)
		phase += 2 * math.Pi * freq / float64(sr)
		env := math.Sin(math.Pi*math.Min(1.0, t*4.0)) * math.Exp(-t*5.5)
		buf[i] = math.Sin(phase) * env * 0.9
	}
	return buf
}

func synthClick(sr int) []float64 {
	n := int(0.055 * float64(sr))
	buf := make([]float64, n)
	rng := rand.New(rand.NewSource(42))
	for i := 0; i < n; i++ {
		t := float64(i) / float64(n)
		env := math.Exp(-t * 14.0)
		tone := math.Sin(2*math.Pi*1450.0*float64(i)/float64(sr)) * 0.55
		noise := (rng.Float64()*2 - 1) * 0.45
		buf[i] = (tone + noise) * env * 0.75
	}
	return buf
}

func synthWhoosh(sr int) []float64 {
	n := int(0.32 * float64(sr))
	buf := make([]float64, n)
	rng := rand.New(rand.NewSource(7))
	lp := 0.0
	for i := 0; i < n; i++ {
		t := float64(i) / float64(n)
		env := math.Sin(math.Pi * t)
		cutoff := 0.04 + 0.22*math.Sin(math.Pi*t)
		noise := rng.Float64()*2 - 1
		lp += cutoff * (noise - lp)
		buf[i] = lp * env * 0.65
	}
	return buf
}

func synthCoin(sr int) []float64 {
	n := int(0.34 * float64(sr))
	buf := make([]float64, n)
	split := int(0.085 * float64(sr))
	phase := 0.0
	for i := 0; i < n; i++ {
		freq := 987.77 // B5
		if i >= split {
			freq = 1318.51 // E6
		}
		phase += 2 * math.Pi * freq / float64(sr)
		t := float64(i) / float64(n)
		env := math.Exp(-t * 4.8)
		if i < sr/200 {
			env *= float64(i) / float64(sr/200)
		}
		buf[i] = (math.Sin(phase)*0.75 + math.Sin(phase*2)*0.2) * env * 0.75
	}
	return buf
}

func synthBoom(sr int) []float64 {
	n := int(0.45 * float64(sr))
	buf := make([]float64, n)
	phase := 0.0
	for i := 0; i < n; i++ {
		t := float64(i) / float64(n)
		freq := 46.0 + 95.0*math.Exp(-t*7.5)
		phase += 2 * math.Pi * freq / float64(sr)
		env := math.Exp(-t * 4.2)
		if i < sr/150 {
			env *= float64(i) / float64(sr/150)
		}
		buf[i] = math.Tanh(math.Sin(phase)*1.4) * env * 0.85
	}
	return buf
}

func synthBoing(sr int) []float64 {
	n := int(0.28 * float64(sr))
	buf := make([]float64, n)
	phase := 0.0
	for i := 0; i < n; i++ {
		t := float64(i) / float64(n)
		freq := 240.0 + 280.0*t + 55.0*math.Sin(2*math.Pi*16.0*t)
		phase += 2 * math.Pi * freq / float64(sr)
		env := math.Sin(math.Pi*math.Min(1.0, t*6.0)) * math.Exp(-t*4.0)
		buf[i] = (math.Sin(phase)*0.8 + math.Sin(phase*2)*0.15) * env * 0.7
	}
	return buf
}

func synthSparkle(sr int) []float64 {
	n := int(0.42 * float64(sr))
	buf := make([]float64, n)
	notes := []float64{1046.50, 1318.51, 1567.98, 2093.00} // C6 E6 G6 C7
	step := n / len(notes)
	for idx, freq := range notes {
		start := idx * step / 2
		for i := start; i < n; i++ {
			lt := float64(i-start) / float64(sr)
			env := math.Exp(-lt * 7.0)
			if i-start < sr/250 {
				env *= float64(i-start) / float64(sr/250)
			}
			buf[i] += math.Sin(2*math.Pi*freq*lt) * env * 0.35
		}
	}
	return buf
}
