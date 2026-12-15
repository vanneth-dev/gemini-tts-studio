package main

import (
	"encoding/binary"
	"fmt"
	"math"
	"os"
	"strconv"
	"strings"
)

func check(err error) {
	if err != nil {
		panic(err)
	}
}
func stamp(ms int) string {
	return fmt.Sprintf("%02d:%02d:%02d,%03d", ms/3600000, ms/60000%60, ms/1000%60, ms%1000)
}
func main() {
	frames, err := strconv.Atoi(os.Args[1])
	check(err)
	a := make([]int16, frames*1600)
	b, err := os.ReadFile("assets/cues")
	check(err)
	rows := strings.Split(strings.TrimSpace(string(b)), "\n")
	var out strings.Builder
	previous := ""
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
		fmt.Fprintf(&out, "%d\n%s --> %s\n%s\n\n", i+1, stamp(start), stamp(end), strings.Join(cells[2:], "\n"))
		title := strings.Split(cells[1], "~")[0]
		if title != previous {
			for j := 0; j < 9600 && start*48+j < len(a); j++ {
				t := float64(j) / 48000
				a[start*48+j] += int16(3500 * math.Sin(2*math.Pi*523*t) * math.Exp(-29*t) * math.Min(1, t*500))
			}
			previous = title
		}
	}
	check(os.WriteFile("output/captions.srt", []byte(out.String()), 0644))
	f, err := os.Create("assets/audio/sfx.pcm")
	check(err)
	check(binary.Write(f, binary.LittleEndian, a))
	check(f.Close())
}
