package main

import (
	"encoding/binary"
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

func synthClick() []float64 {
	n := int(0.06 * sr)
	buf := make([]float64, n)
	rng := rand.New(rand.NewSource(42))
	for i := 0; i < n; i++ {
		t := float64(i) / float64(n)
		env := math.Exp(-t * 11.0)
		tone := math.Sin(2*math.Pi*1600.0*float64(i)/sr) * 0.65
		noise := (rng.Float64()*2 - 1) * 0.35
		buf[i] = (tone + noise) * env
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

	pop := synthPop()
	whoosh := synthWhoosh()
	click := synthClick()
	boom := synthBoom()
	boing := synthBoing()
	chime := synthChime()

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
			addSFX(mix, offset, pop, 0.85)
			lastSFXMs = start
		case i == len(rows)-1 || hasAny(lower, "follow", "save ទុក", "subscribe"):
			addSFX(mix, offset, chime, 0.80)
			lastSFXMs = start
		case start-lastSFXMs >= 1600 && hasAny(lower, "ហាម", "ដាច់ខាត", "ប្រយ័ត្ន", "error", "warning", "conflict", "force", "ខូច", "យឺត", "គាំង"):
			addSFX(mix, offset, boom, 0.85)
			lastSFXMs = start
		case start-lastSFXMs >= 1600 && hasAny(lower, "អាប់សង់", "ហាហា", "ផ្ទុះ", "យំ", "សង្សារ", "កាហ្វេ", "លាក់លុយ", "ដេញវាយ"):
			addSFX(mix, offset, boing, 0.78)
			lastSFXMs = start
		case start-lastSFXMs >= 1400 && hasAny(lower, "git ", "select ", "create ", "index", "http", "api", "jwt", "ssh", "docker", "sql"):
			addSFX(mix, offset, click, 0.75)
			lastSFXMs = start
		case title != previous && start-lastSFXMs >= 1200:
			addSFX(mix, offset, whoosh, 0.72)
			lastSFXMs = start
		}
		previous = title
	}

	a := make([]int16, len(mix))
	for i, v := range mix {
		if v > 0.95 || v < -0.95 {
			v = math.Tanh(v)
		}
		a[i] = int16(v * 28000)
	}

	check(os.WriteFile("output/captions.srt", []byte(out.String()), 0644))
	f, err := os.Create("assets/audio/sfx.pcm")
	check(err)
	check(binary.Write(f, binary.LittleEndian, a))
	check(f.Close())
}
