package main

import (
	"encoding/binary"
	"fmt"
	"math"
	"os"
	"strconv"
	"strings"
)

func main() {
	a := make([]int16, 48000*48)
	tone := func(t, h, d, v float64) {
		for i := 0; i < int(d*48000); i++ {
			x := float64(i) / 48000
			a[int(t*48000)+i] += int16(v * math.Sin(6.283185*h*x) * math.Exp(-5*x/d) * math.Min(1, x*500))
		}
	}
	tone(0, 85, .65, 10000)
	for _, s := range []float64{3.2, 6.5, 8.93, 10.5, 18.43, 21.27, 27, 29.47, 31, 33.4, 40.27, 44.8} {
		tone(s, 523, .32, 4300)
		tone(s+.09, 784, .4, 3600)
	}
	for i := 0; i < 18; i++ {
		tone(12.5+float64(i)/3, 1050, .055, 2100)
	}
	for i := 0; i < 75; i++ {
		tone(36.1+float64(i)/29, 520+float64(i%7)*51, .028, 2400)
	}
	f, _ := os.Create("assets/audio/sfx.pcm")
	binary.Write(f, binary.LittleEndian, a)
	f.Close()
	b, _ := os.ReadFile("assets/cues")
	lines := strings.Split(strings.TrimSpace(string(b))+"\n48", "\n")
	stamp := func(l string) string {
		x, _ := strconv.ParseFloat(strings.Split(l, "|")[0], 64)
		return fmt.Sprintf("00:00:%02d,%03d", int(x), int(x*1000)%1000)
	}
	o, _ := os.Create("output/captions.srt")
	defer o.Close()
	for i, l := range lines[:len(lines)-1] {
		fmt.Fprintf(o, "%d\n%s --> %s\n%s\n\n", i+1, stamp(l), stamp(lines[i+1]), strings.Join(strings.Split(l, "|")[2:], "\n"))
	}
}
