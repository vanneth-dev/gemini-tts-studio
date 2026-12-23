package server

import (
	"encoding/binary"
	"errors"
	"fmt"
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

type wavFileData struct {
	header     []byte
	pcm        []byte
	trailer    []byte
	sampleRate int
	byteRate   int
}

// readWAVChunks properly parses RIFF/WAVE chunks (including ffmpeg LIST/INFO metadata chunks)
// so callers only read/modify actual PCM audio bytes inside the "data" chunk.
func readWAVChunks(path string) (wavFileData, error) {
	raw, err := os.ReadFile(path)
	if err != nil {
		return wavFileData{}, err
	}
	if len(raw) < 12 || string(raw[0:4]) != "RIFF" || string(raw[8:12]) != "WAVE" {
		return wavFileData{}, errors.New("not a valid RIFF/WAVE file")
	}

	var out wavFileData
	pos := 12
	for pos+8 <= len(raw) {
		chunkID := string(raw[pos : pos+4])
		chunkSize := int(binary.LittleEndian.Uint32(raw[pos+4 : pos+8]))
		dataStart := pos + 8
		dataEnd := dataStart + chunkSize
		if dataEnd > len(raw) {
			dataEnd = len(raw)
		}

		switch chunkID {
		case "fmt ":
			if dataEnd-dataStart >= 16 {
				out.sampleRate = int(binary.LittleEndian.Uint32(raw[dataStart+4 : dataStart+8]))
				out.byteRate = int(binary.LittleEndian.Uint32(raw[dataStart+8 : dataStart+12]))
			}
		case "data":
			out.header = append([]byte(nil), raw[:dataStart]...)
			out.pcm = append([]byte(nil), raw[dataStart:dataEnd]...)
			if dataEnd < len(raw) {
				out.trailer = append([]byte(nil), raw[dataEnd:]...)
			}
			if out.sampleRate <= 0 || out.byteRate <= 0 {
				return wavFileData{}, errors.New("missing or invalid fmt chunk in wav")
			}
			return out, nil
		}

		next := dataStart + chunkSize
		if chunkSize%2 == 1 {
			next++ // RIFF chunks are word-aligned
		}
		if next <= pos {
			break
		}
		pos = next
	}

	return wavFileData{}, errors.New("no 'data' chunk found in wav")
}

// mixAutoSFX reads a 16-bit mono PCM WAV file, places smart cue-matched SFX with a cooldown,
// and writes the mixed WAV back to wavPath. Returns the list of placed SFX events.
func mixAutoSFX(wavPath string, cues []SubtitleCue, level string) ([]SFXEvent, error) {
	if len(cues) == 0 {
		return nil, nil
	}

	wav, err := readWAVChunks(wavPath)
	if err != nil || wav.sampleRate <= 0 || len(wav.pcm) < 2 {
		return nil, fmt.Errorf("invalid wav for sfx mixing: %w", err)
	}
	sampleRate := wav.sampleRate
	rawPCM := wav.pcm

	numSamples := len(rawPCM) / 2
	mix := make([]float64, numSamples)
	for i := 0; i < numSamples; i++ {
		mix[i] = float64(int16(binary.LittleEndian.Uint16(rawPCM[i*2:i*2+2]))) / 32768.0
	}

	gain := 0.52 // balanced (~ -6 dB, clearly audible over hot TTS voice)
	duckDepth := 0.30
	switch strings.ToLower(strings.TrimSpace(level)) {
	case "subtle":
		gain = 0.32 // ~ -10 dB
		duckDepth = 0.18
	case "punchy":
		gain = 0.75 // ~ -2.5 dB
		duckDepth = 0.42
	}

	events := planSFXEvents(cues)
	for _, ev := range events {
		sfx := normalizePeak(synthSFX(ev.Type, sampleRate))
		offset := int(ev.TimeSec * float64(sampleRate))
		if offset < 0 {
			offset = 0
		}
		sfxLen := len(sfx)
		for i, s := range sfx {
			idx := offset + i
			if idx >= numSamples {
				break
			}
			// Smooth micro-ducking envelope on voice so SFX cuts through cleanly
			env := math.Sin(math.Pi * float64(i) / float64(sfxLen))
			voiceScale := 1.0 - duckDepth*env
			mix[idx] = mix[idx]*voiceScale + s*gain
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
	if len(rawPCM)%2 == 1 {
		outPCM = append(outPCM, rawPCM[len(rawPCM)-1])
	}

	out, err := os.Create(wavPath)
	if err != nil {
		return nil, err
	}
	if _, err := out.Write(wav.header); err != nil {
		out.Close()
		return nil, err
	}
	if _, err := out.Write(outPCM); err != nil {
		out.Close()
		return nil, err
	}
	if len(wav.trailer) > 0 {
		if _, err := out.Write(wav.trailer); err != nil {
			out.Close()
			return nil, err
		}
	}
	return events, out.Close()
}

func normalizePeak(buf []float64) []float64 {
	peak := 0.0
	for _, v := range buf {
		if a := math.Abs(v); a > peak {
			peak = a
		}
	}
	if peak < 1e-6 {
		return buf
	}
	inv := 1.0 / peak
	for i := range buf {
		buf[i] *= inv
	}
	return buf
}

func planSFXEvents(cues []SubtitleCue) []SFXEvent {
	var events []SFXEvent
	lastTime := -10.0
	const minCooldown = 2.2 // seconds between SFX so rapid tutorial cues still trigger cleanly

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
		case i == len(cues)-1 || containsAny(lower, "follow", "save ទុក", "subscribe", "share"):
			sfxType = "sparkle"
			label = "Outro Chime"
		case containsAny(lower, "ហាម", "ដាច់ខាត", "ប្រយ័ត្ន", "push force", "push --force", "conflict", "warning", "error", "ខូច", "រលាយ"):
			sfxType = "boom"
			label = "Warning Boom"
		case containsAny(lower, "លាក់លុយ", "ដេញវាយ", "កំពប់", "ផ្ទុះ", "កូដខ្មោច", "សង្សារ", "អង្គុយយំ", "វិលមុខ", "សន្តិសុខ", "ហាហា", "ស្បថ"):
			sfxType = "boing"
			label = "Comedy Pop"
		case containsAny(lower, "boss", "save ហ្គេម", "ហ្គេម", "approve", "merge", "ជោគជ័យ", "រួចរាល់", "ងាយៗ"):
			sfxType = "coin"
			label = "Game Coin"
		case containsAny(lower, "git ", "npm ", "docker", "ssh", "terminal", "command", "clone", "commit", "push", "pull", "status", "diff", "rebase", "stash", "config"):
			sfxType = "click"
			label = "Command Click"
		case containsAny(lower, "ទីមួយ", "ទីពីរ", "ទីបី", "ទីបួន", "ទីប្រាំ", "ដំបូង", "១.", "២.", "៣.", "៤.", "step "):
			sfxType = "pop"
			label = "Step Pop"
		case c.StartSec-lastTime >= 10.0:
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
