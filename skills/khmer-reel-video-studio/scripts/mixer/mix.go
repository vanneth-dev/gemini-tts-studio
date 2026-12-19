package main

import (
	"encoding/binary"
	"encoding/json"
	"errors"
	"fmt"
	"math"
	"math/rand"
	"os"
	"strconv"
	"strings"
)

const sr = 48000

func check(err error) {
	if err != nil {
		panic(err)
	}
}

func stamp(ms int) string {
	return fmt.Sprintf("%02d:%02d:%02d,%03d", ms/3600000, ms/60000%60, ms/1000%60, ms%1000)
}

func hasAny(s string, subs ...string) bool {
	for _, sub := range subs {
		if strings.Contains(s, sub) {
			return true
		}
	}
	return false
}

func normalize(buf []float64) []float64 {
	pk := 0.0
	for _, v := range buf {
		if a := math.Abs(v); a > pk {
			pk = a
		}
	}
	if pk > 1e-6 {
		inv := 1.0 / pk
		for i := range buf {
			buf[i] *= inv
		}
	}
	return buf
}

func synthPop() []float64 {
	n := int(0.12 * sr)
	buf := make([]float64, n)
	phase := 0.0
	for i := 0; i < n; i++ {
		t := float64(i) / float64(n)
		freq := 320.0 + 560.0*math.Pow(1.0-t, 2.0)
		phase += 2 * math.Pi * freq / sr
		env := math.Sin(math.Pi*math.Min(1.0, t*5.0)) * math.Exp(-t*4.5)
		buf[i] = (math.Sin(phase) + 0.25*math.Sin(phase*2)) * env
	}
	return normalize(buf)
}

func synthWhoosh() []float64 {
	n := int(0.24 * sr)
	buf := make([]float64, n)
	rng := rand.New(rand.NewSource(7))
	lp := 0.0
	for i := 0; i < n; i++ {
		t := float64(i) / float64(n)
		env := math.Sin(math.Pi * t)
		cutoff := 0.03 + 0.20*math.Sin(math.Pi*t)
		noise := rng.Float64()*2 - 1
		lp += cutoff * (noise - lp)
		buf[i] = lp * env
	}
	return normalize(buf)
}

// synthClick synthesizes a realistic, crisp tactile mouse click (sharp press snap + subtle release micro-click).
func synthClick() []float64 {
	n := int(0.055 * sr)
	buf := make([]float64, n)
	rng := rand.New(rand.NewSource(42))
	releaseStart := int(0.022 * sr)
	var lp1, hp1 float64
	for i := 0; i < n; i++ {
		white := rng.Float64()*2 - 1
		// High-passed crisp switch transient
		lp1 += 0.25 * (white - lp1)
		hp1 = white - lp1

		// 1) Primary mouse-down press transient (0..18ms)
		tPress := float64(i) / sr
		pressEnv := math.Exp(-tPress * 260.0)
		if i < 12 {
			pressEnv *= float64(i) / 12.0
		}
		pressBody := math.Sin(2*math.Pi*950.0*tPress)*0.45 + math.Sin(2*math.Pi*2850.0*tPress)*0.35
		sample := (pressBody + hp1*0.65) * pressEnv

		// 2) Secondary mouse-up release micro-click (starts at 22ms)
		if i >= releaseStart {
			tRel := float64(i-releaseStart) / sr
			relEnv := math.Exp(-tRel*340.0) * 0.55
			if i-releaseStart < 10 {
				relEnv *= float64(i-releaseStart) / 10.0
			}
			relBody := math.Sin(2*math.Pi*3600.0*tRel)*0.40 + hp1*0.60
			sample += relBody * relEnv
		}
		buf[i] = sample
	}
	return normalize(buf)
}

func synthBoom() []float64 {
	n := int(0.38 * sr)
	buf := make([]float64, n)
	phase := 0.0
	for i := 0; i < n; i++ {
		t := float64(i) / float64(n)
		freq := 48.0 + 100.0*math.Exp(-t*7.0)
		phase += 2 * math.Pi * freq / sr
		env := math.Exp(-t * 4.0)
		if i < sr/150 {
			env *= float64(i) / float64(sr/150)
		}
		buf[i] = math.Tanh(math.Sin(phase)*1.5) * env
	}
	return normalize(buf)
}

func synthBoing() []float64 {
	n := int(0.26 * sr)
	buf := make([]float64, n)
	phase := 0.0
	for i := 0; i < n; i++ {
		t := float64(i) / float64(n)
		freq := 260.0 + 300.0*t + 55.0*math.Sin(2*math.Pi*16.0*t)
		phase += 2 * math.Pi * freq / sr
		env := math.Sin(math.Pi*math.Min(1.0, t*6.0)) * math.Exp(-t*3.8)
		buf[i] = (math.Sin(phase)*0.8 + math.Sin(phase*2)*0.2) * env
	}
	return normalize(buf)
}

func synthChime() []float64 {
	n := int(0.42 * sr)
	buf := make([]float64, n)
	notes := []float64{1046.50, 1318.51, 1567.98, 2093.00}
	step := n / len(notes)
	for idx, freq := range notes {
		start := idx * step / 2
		for i := start; i < n; i++ {
			lt := float64(i-start) / sr
			env := math.Exp(-lt * 6.5)
			if i-start < sr/250 {
				env *= float64(i-start) / float64(sr/250)
			}
			buf[i] += math.Sin(2*math.Pi*freq*lt) * env
		}
	}
	return normalize(buf)
}

func synthCoin() []float64 {
	n := int(0.32 * sr)
	buf := make([]float64, n)
	split := int(0.085 * sr)
	phase := 0.0
	for i := 0; i < n; i++ {
		freq := 987.77 // B5
		if i >= split {
			freq = 1318.51 // E6
		}
		phase += 2 * math.Pi * freq / sr
		t := float64(i) / float64(n)
		env := math.Exp(-t * 4.6)
		if i < sr/200 {
			env *= float64(i) / float64(sr/200)
		}
		buf[i] = (math.Sin(phase)*0.8 + math.Sin(phase*2)*0.2) * env
	}
	return normalize(buf)
}

func synthRiser() []float64 {
	n := int(0.45 * sr)
	buf := make([]float64, n)
	phase := 0.0
	for i := 0; i < n; i++ {
		t := float64(i) / float64(n)
		freq := 220.0 + 780.0*t*t
		phase += 2 * math.Pi * freq / sr
		env := math.Sin(math.Pi*math.Min(1.0, t*1.1)) * (0.3 + 0.7*t)
		buf[i] = (math.Sin(phase)*0.75 + math.Sin(phase*2)*0.25) * env
	}
	return normalize(buf)
}

func synthDing() []float64 {
	n := int(0.35 * sr)
	buf := make([]float64, n)
	for i := 0; i < n; i++ {
		t := float64(i) / sr
		env := math.Exp(-t * 8.5)
		if i < sr/300 {
			env *= float64(i) / float64(sr/300)
		}
		buf[i] = (math.Sin(2*math.Pi*1318.5*t)*0.7 + math.Sin(2*math.Pi*2637.0*t)*0.3) * env
	}
	return normalize(buf)
}

func synthGlitch() []float64 {
	n := int(0.16 * sr)
	buf := make([]float64, n)
	rng := rand.New(rand.NewSource(99))
	for i := 0; i < n; i++ {
		gate := 1.0
		if (i/900)%2 == 1 {
			gate = 0.15
		}
		t := float64(i) / float64(n)
		sq := 1.0
		if math.Sin(2*math.Pi*420.0*float64(i)/sr) < 0 {
			sq = -1.0
		}
		buf[i] = (sq*0.5 + (rng.Float64()*2-1)*0.5) * gate * (1.0 - t*0.6)
	}
	return normalize(buf)
}

func synthThud() []float64 {
	n := int(0.18 * sr)
	buf := make([]float64, n)
	phase := 0.0
	for i := 0; i < n; i++ {
		t := float64(i) / float64(n)
		freq := 55.0 + 130.0*math.Exp(-t*12.0)
		phase += 2 * math.Pi * freq / sr
		env := math.Exp(-t * 9.0)
		buf[i] = math.Tanh(math.Sin(phase)*1.8) * env
	}
	return normalize(buf)
}

func synthCamera() []float64 {
	n := int(0.09 * sr)
	buf := make([]float64, n)
	rng := rand.New(rand.NewSource(123))
	for i := 0; i < n; i++ {
		t := float64(i) / float64(n)
		burst := math.Exp(-t*18.0) + 0.7*math.Exp(-math.Abs(t-0.45)*35.0)
		buf[i] = ((rng.Float64()*2-1)*0.7 + math.Sin(2*math.Pi*2400*float64(i)/sr)*0.3) * burst
	}
	return normalize(buf)
}

func addSFX(mix []float64, offset int, sfx []float64, gain float64) {
	if offset < 0 {
		offset = 0
	}
	for i, v := range sfx {
		idx := offset + i
		if idx >= len(mix) {
			break
		}
		mix[idx] += v * gain
	}
}

type explicitSFXEvent struct {
	Sec  float64 `json:"sec"`
	SFX  string  `json:"sfx"`
	Gain float64 `json:"gain,omitempty"`
}

type timingsSFXFile struct {
	SFXEvents  []explicitSFXEvent `json:"sfxEvents"`
	Animations []struct {
		StartSec float64 `json:"startSec"`
		Action   string  `json:"action"`
		SFX      string  `json:"sfx"`
	} `json:"animations"`
}

func mixExplicitTimingsSFX(mix []float64, sfxBank map[string][]float64) {
	for _, path := range []string{"timings.json", "assets/sfx_events.json"} {
		data, err := os.ReadFile(path)
		if err != nil {
			if errors.Is(err, os.ErrNotExist) {
				continue
			}
			check(err)
		}
		var tf timingsSFXFile
		if err := json.Unmarshal(data, &tf); err != nil {
			continue
		}
		for _, ev := range tf.SFXEvents {
			name := strings.ToLower(strings.TrimSpace(ev.SFX))
			clip, ok := sfxBank[name]
			if !ok {
				continue
			}
			gain := ev.Gain
			if gain <= 0 {
				if name == "click" {
					gain = 0.92
				} else {
					gain = 0.80
				}
			}
			addSFX(mix, int(math.Round(ev.Sec*sr)), clip, gain)
		}
		for _, anim := range tf.Animations {
			name := strings.ToLower(strings.TrimSpace(anim.SFX))
			if name == "" && hasAny(strings.ToLower(anim.Action), "click", "tap", "toggle", "press") {
				name = "click"
			}
			clip, ok := sfxBank[name]
			if !ok {
				continue
			}
			gain := 0.82
			if name == "click" {
				gain = 0.92
			}
			addSFX(mix, int(math.Round(anim.StartSec*sr)), clip, gain)
		}
	}
}

func main() {
	frames, err := strconv.Atoi(os.Args[1])
	check(err)
	mix := make([]float64, frames*1600)
	b, err := os.ReadFile("assets/cues")
	check(err)
	rows := strings.Split(strings.TrimSpace(string(b)), "\n")
	var out strings.Builder
	previous := ""
	lastSFXMs := -10000

	sfxBank := map[string][]float64{
		"pop":    synthPop(),
		"whoosh": synthWhoosh(),
		"click":  synthClick(),
		"boom":   synthBoom(),
		"boing":  synthBoing(),
		"chime":  synthChime(),
		"coin":   synthCoin(),
		"riser":  synthRiser(),
		"ding":   synthDing(),
		"glitch": synthGlitch(),
		"thud":   synthThud(),
		"camera": synthCamera(),
	}

	ms := func(i int) int {
		if i == len(rows) {
			return int(math.Round(float64(frames) * 1000 / 30))
		}
		t, e := strconv.ParseFloat(strings.Split(rows[i], "|")[0], 64)
		check(e)
		return int(math.Round(t * 1000))
	}

	for i, row := range rows {
		cells := strings.Split(row, "|")
		start, end := ms(i), ms(i+1)
		if start >= end {
			panic("duplicate cue at millisecond precision")
		}
		caption := strings.Join(cells[2:], "\n")
		fmt.Fprintf(&out, "%d\n%s --> %s\n%s\n\n", i+1, stamp(start), stamp(end), caption)

		title := strings.Split(cells[1], "~")[0]
		lower := strings.ToLower(cells[1] + " " + caption)
		offset := start * 48

		switch {
		case i == 0:
			addSFX(mix, offset, sfxBank["pop"], 0.85)
			lastSFXMs = start
		case i == len(rows)-1 || hasAny(lower, "follow", "save ទុក", "subscribe"):
			addSFX(mix, offset, sfxBank["chime"], 0.82)
			lastSFXMs = start
		case start-lastSFXMs >= 1500 && hasAny(lower, "?", "គិតថា", "មួយណា", "ឆ្ងល់"):
			addSFX(mix, offset, sfxBank["riser"], 0.72)
			lastSFXMs = start
		case start-lastSFXMs >= 1500 && hasAny(lower, "ចម្លើយ", "ត្រូវហើយ", "100x", "លឿនជាង", "ms", "ជោគជ័យ"):
			addSFX(mix, offset, sfxBank["coin"], 0.78)
			lastSFXMs = start
		case start-lastSFXMs >= 1500 && hasAny(lower, "bug", "crash", "hack", "លួច", "បែក"):
			addSFX(mix, offset, sfxBank["glitch"], 0.72)
			lastSFXMs = start
		case start-lastSFXMs >= 1500 && hasAny(lower, "ហាម", "ដាច់ខាត", "ប្រយ័ត្ន", "error", "warning", "conflict", "force", "ខូច", "យឺត", "គាំង"):
			addSFX(mix, offset, sfxBank["boom"], 0.85)
			lastSFXMs = start
		case start-lastSFXMs >= 1500 && hasAny(lower, "អាប់សង់", "ហាហា", "ផ្ទុះ", "យំ", "សង្សារ", "កាហ្វេ", "លាក់លុយ", "ដេញវាយ"):
			addSFX(mix, offset, sfxBank["boing"], 0.78)
			lastSFXMs = start
		case start-lastSFXMs >= 350 && hasAny(lower, "click", "ចុច", "cursor", "button", "tap"):
			addSFX(mix, offset, sfxBank["click"], 0.90)
			lastSFXMs = start
		case start-lastSFXMs >= 1000 && hasAny(lower, "git ", "select ", "create ", "index", "http", "api", "jwt", "ssh", "docker", "sql"):
			addSFX(mix, offset, sfxBank["click"], 0.82)
			lastSFXMs = start
		case start-lastSFXMs >= 1400 && hasAny(lower, "ទីមួយ", "ទីពីរ", "ទីបី", "ទីបួន", "១.", "២.", "៣."):
			addSFX(mix, offset, sfxBank["ding"], 0.74)
			lastSFXMs = start
		case title != previous && start-lastSFXMs >= 1200:
			addSFX(mix, offset, sfxBank["whoosh"], 0.72)
			lastSFXMs = start
		}
		previous = title
	}

	// Mix exact-millisecond click & animation SFX from timings.json / assets/sfx_events.json (bypasses cooldown!)
	mixExplicitTimingsSFX(mix, sfxBank)

	a := make([]int16, len(mix))
	for i, v := range mix {
		if v > 0.95 || v < -0.95 {
			v = math.Tanh(v)
		}
		a[i] = int16(v * 28000)
	}

	subtitle := "output/captions.srt"
	if len(os.Args) > 2 {
		subtitle = os.Args[2]
	}
	if subtitle != "--timed" {
		check(os.WriteFile(subtitle, []byte(out.String()), 0644))
	}
	f, err := os.Create("assets/audio/sfx.pcm")
	check(err)
	check(binary.Write(f, binary.LittleEndian, a))
	check(f.Close())
}
