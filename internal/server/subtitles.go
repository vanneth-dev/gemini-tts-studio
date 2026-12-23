package server

import (
	"encoding/binary"
	"fmt"
	"math"
	"os"
	"strings"
	"unicode"
)

type SubtitleCue struct {
	Index    int     `json:"index"`
	StartSec float64 `json:"startSec"`
	EndSec   float64 `json:"endSec"`
	Text     string  `json:"text"`
}

// generateSubtitles creates Reels-friendly .srt and .vtt subtitle files aligned to the WAV audio speech span.
func generateSubtitles(script, wavPath, srtPath, vttPath string) ([]SubtitleCue, error) {
	startSpeech, endSpeech, totalDur := detectSpeechBounds(wavPath)
	if totalDur <= 0 {
		return nil, fmt.Errorf("could not read WAV duration for subtitles")
	}
	if endSpeech <= startSpeech {
		startSpeech = 0
		endSpeech = totalDur
	}

	rawSegments := splitScriptIntoCues(script, 62)
	if len(rawSegments) == 0 {
		return nil, nil
	}

	type weightedSeg struct {
		text   string
		weight float64
	}
	segs := make([]weightedSeg, 0, len(rawSegments))
	totalWeight := 0.0
	for _, s := range rawSegments {
		rCount := float64(len([]rune(s.text)))
		w := rCount
		if w < 8 {
			w = 8
		}
		if s.paragraphBreak {
			w += 7 // brief ~0.4-0.5s breath pause after paragraph
		} else if s.sentenceEnd {
			w += 3.5
		}
		segs = append(segs, weightedSeg{text: s.text, weight: w})
		totalWeight += w
	}

	speechSpan := endSpeech - startSpeech
	cues := make([]SubtitleCue, 0, len(segs))
	cursor := startSpeech
	for i, seg := range segs {
		dur := speechSpan * (seg.weight / totalWeight)
		end := cursor + dur
		if i == len(segs)-1 || end > endSpeech {
			end = endSpeech
		}
		cues = append(cues, SubtitleCue{
			Index:    i + 1,
			StartSec: cursor,
			EndSec:   end,
			Text:     seg.text,
		})
		cursor = end
	}

	if err := os.WriteFile(srtPath, []byte(formatSRT(cues)), 0o644); err != nil {
		return nil, err
	}
	if err := os.WriteFile(vttPath, []byte(formatVTT(cues)), 0o644); err != nil {
		return nil, err
	}
	return cues, nil
}

type rawCue struct {
	text           string
	sentenceEnd    bool
	paragraphBreak bool
}

func splitScriptIntoCues(script string, maxRunes int) []rawCue {
	script = strings.ReplaceAll(script, "\r\n", "\n")
	paragraphs := strings.Split(script, "\n")

	var out []rawCue
	for pIdx, para := range paragraphs {
		para = strings.TrimSpace(para)
		if para == "" {
			continue
		}
		sentences := splitOnPunctuation(para)
		for sIdx, sent := range sentences {
			chunks := wrapCueChunks(sent, maxRunes)
			for cIdx, chunk := range chunks {
				chunk = strings.TrimSpace(chunk)
				if chunk == "" {
					continue
				}
				isLastChunk := cIdx == len(chunks)-1
				isLastSent := sIdx == len(sentences)-1
				out = append(out, rawCue{
					text:           chunk,
					sentenceEnd:    isLastChunk,
					paragraphBreak: isLastChunk && isLastSent && pIdx < len(paragraphs)-1,
				})
			}
		}
	}
	return out
}

func splitOnPunctuation(text string) []string {
	var res []string
	var cur strings.Builder
	runes := []rune(text)

	for i, r := range runes {
		cur.WriteRune(r)
		isEnd := r == '។' || r == '!' || r == '?' || r == '៖'
		if isEnd {
			// Keep consecutive punctuation together (e.g. "!?")
			if i+1 < len(runes) && (runes[i+1] == '!' || runes[i+1] == '?' || runes[i+1] == '។') {
				continue
			}
			if s := strings.TrimSpace(cur.String()); s != "" {
				res = append(res, s)
			}
			cur.Reset()
		}
	}
	if s := strings.TrimSpace(cur.String()); s != "" {
		res = append(res, s)
	}
	return res
}

func wrapCueChunks(sentence string, maxRunes int) []string {
	runes := []rune(strings.TrimSpace(sentence))
	if len(runes) <= maxRunes {
		return []string{string(runes)}
	}

	// Prefer splitting at commas first if commas exist.
	if strings.ContainsRune(sentence, ',') {
		parts := strings.Split(sentence, ",")
		var grouped []string
		var buf string
		for i, p := range parts {
			p = strings.TrimSpace(p)
			if p == "" {
				continue
			}
			piece := p
			if i < len(parts)-1 {
				piece += ","
			}
			candidate := piece
			if buf != "" {
				candidate = buf + " " + piece
			}
			if len([]rune(candidate)) <= maxRunes {
				buf = candidate
			} else {
				if buf != "" {
					grouped = append(grouped, buf)
				}
				if len([]rune(piece)) > maxRunes {
					grouped = append(grouped, splitBySpace(piece, maxRunes)...)
					buf = ""
				} else {
					buf = piece
				}
			}
		}
		if buf != "" {
			grouped = append(grouped, buf)
		}
		if len(grouped) > 0 {
			return grouped
		}
	}

	return splitBySpace(sentence, maxRunes)
}

func splitBySpace(text string, maxRunes int) []string {
	runes := []rune(strings.TrimSpace(text))
	if len(runes) <= maxRunes {
		return []string{string(runes)}
	}

	var chunks []string
	for len(runes) > maxRunes {
		splitAt := -1
		// Search backwards from maxRunes for a space
		for i := maxRunes; i >= maxRunes/2; i-- {
			if unicode.IsSpace(runes[i]) {
				splitAt = i
				break
			}
		}
		if splitAt == -1 {
			// Search slightly forward if no space before maxRunes
			limit := len(runes)
			if maxRunes+12 < limit {
				limit = maxRunes + 12
			}
			for i := maxRunes; i < limit; i++ {
				if unicode.IsSpace(runes[i]) {
					splitAt = i
					break
				}
			}
		}
		if splitAt == -1 {
			splitAt = maxRunes
		}
		chunk := strings.TrimSpace(string(runes[:splitAt]))
		if chunk != "" {
			chunks = append(chunks, chunk)
		}
		runes = []rune(strings.TrimSpace(string(runes[splitAt:])))
	}
	if len(runes) > 0 {
		chunks = append(chunks, string(runes))
	}
	return chunks
}

// detectSpeechBounds scans 16-bit mono PCM WAV to find first and last non-silent frame.
func detectSpeechBounds(wavPath string) (startSec, endSec, totalSec float64) {
	wav, err := readWAVChunks(wavPath)
	if err != nil || wav.sampleRate <= 0 || len(wav.pcm) < 2 {
		return 0, 0, 0
	}
	sampleRate := wav.sampleRate
	data := wav.pcm
	totalSamples := len(data) / 2
	totalSec = float64(totalSamples) / float64(sampleRate)

	frameSamples := sampleRate / 50 // 20ms frames
	if frameSamples < 1 {
		frameSamples = 1
	}
	const rmsThreshold = 320.0 // ~-40dBFS for 16-bit PCM

	firstActive := -1
	lastActive := -1
	for frameIdx := 0; frameIdx*frameSamples < totalSamples; frameIdx++ {
		start := frameIdx * frameSamples
		end := start + frameSamples
		if end > totalSamples {
			end = totalSamples
		}
		var sumSq float64
		for s := start; s < end; s++ {
			v := int16(binary.LittleEndian.Uint16(data[s*2 : s*2+2]))
			fv := float64(v)
			sumSq += fv * fv
		}
		rms := math.Sqrt(sumSq / float64(end-start))
		if rms >= rmsThreshold {
			if firstActive == -1 {
				firstActive = frameIdx
			}
			lastActive = frameIdx
		}
	}

	if firstActive == -1 || lastActive == -1 {
		return 0, totalSec, totalSec
	}
	startSec = math.Max(0, float64(firstActive*frameSamples)/float64(sampleRate)-0.04)
	endSec = math.Min(totalSec, float64((lastActive+1)*frameSamples)/float64(sampleRate)+0.08)
	return startSec, endSec, totalSec
}

func formatSRT(cues []SubtitleCue) string {
	var b strings.Builder
	for _, c := range cues {
		fmt.Fprintf(&b, "%d\n%s --> %s\n%s\n\n",
			c.Index,
			formatTimestamp(c.StartSec, ","),
			formatTimestamp(c.EndSec, ","),
			c.Text,
		)
	}
	return b.String()
}

func formatVTT(cues []SubtitleCue) string {
	var b strings.Builder
	b.WriteString("WEBVTT\n\n")
	for _, c := range cues {
		fmt.Fprintf(&b, "%s --> %s\n%s\n\n",
			formatTimestamp(c.StartSec, "."),
			formatTimestamp(c.EndSec, "."),
			c.Text,
		)
	}
	return b.String()
}

func formatTimestamp(sec float64, msSep string) string {
	if sec < 0 {
		sec = 0
	}
	totalMs := int(math.Round(sec * 1000))
	h := totalMs / 3600000
	rem := totalMs % 3600000
	m := rem / 60000
	rem %= 60000
	s := rem / 1000
	ms := rem % 1000
	return fmt.Sprintf("%02d:%02d:%02d%s%03d", h, m, s, msSep, ms)
}

// parseSRTCues parses an SRT string (e.g. from edge_tts --write-subtitles) into SubtitleCues,
// optionally scaling timestamps by 1/speed when atempo was applied.
func parseSRTCues(srtRaw string, speed float64) []SubtitleCue {
	if speed <= 0 {
		speed = 1.0
	}
	srtRaw = strings.ReplaceAll(srtRaw, "\r\n", "\n")
	blocks := strings.Split(strings.TrimSpace(srtRaw), "\n\n")
	var cues []SubtitleCue
	for _, block := range blocks {
		lines := strings.Split(strings.TrimSpace(block), "\n")
		if len(lines) < 3 {
			continue
		}
		parts := strings.Split(lines[1], "-->")
		if len(parts) != 2 {
			continue
		}
		startSec, ok1 := parseSRTTime(parts[0])
		endSec, ok2 := parseSRTTime(parts[1])
		if !ok1 || !ok2 {
			continue
		}
		text := strings.TrimSpace(strings.Join(lines[2:], " "))
		if text == "" {
			continue
		}
		startSec /= speed
		endSec /= speed
		if len(cues) > 0 && startSec < cues[len(cues)-1].EndSec {
			cues[len(cues)-1].EndSec = startSec
		}
		if endSec <= startSec {
			endSec = startSec + 0.2
		}
		cues = append(cues, SubtitleCue{
			Index:    len(cues) + 1,
			StartSec: startSec,
			EndSec:   endSec,
			Text:     text,
		})
	}
	return cues
}

func parseSRTTime(s string) (float64, bool) {
	s = strings.TrimSpace(strings.ReplaceAll(s, ",", "."))
	parts := strings.Split(s, ":")
	if len(parts) != 3 {
		return 0, false
	}
	var h, m int
	var sec float64
	if _, err := fmt.Sscanf(parts[0], "%d", &h); err != nil {
		return 0, false
	}
	if _, err := fmt.Sscanf(parts[1], "%d", &m); err != nil {
		return 0, false
	}
	if _, err := fmt.Sscanf(parts[2], "%f", &sec); err != nil {
		return 0, false
	}
	return float64(h*3600+m*60) + sec, true
}
