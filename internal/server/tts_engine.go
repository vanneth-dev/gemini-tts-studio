package server

import (
	"bytes"
	"context"
	"encoding/base64"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net/http"
	"os"
	"os/exec"
	"regexp"
	"strconv"
	"strings"
	"unicode"
)

var rateRegex = regexp.MustCompile(`rate=(\d+)`)

var techAcronymFixes = []struct {
	re   *regexp.Regexp
	repl string
}{
	{regexp.MustCompile(`\bCI/CD\b`), "C I C D"},
	{regexp.MustCompile(`\bUI/UX\b`), "U I U X"},
	{regexp.MustCompile(`\bHTTPS\b`), "H T T P S"},
	{regexp.MustCompile(`\bHTTP\b`), "H T T P"},
	{regexp.MustCompile(`\bJWT\b`), "J W T"},
	{regexp.MustCompile(`\bAPI\b`), "A P I"},
	{regexp.MustCompile(`\bSQL\b`), "S Q L"},
	{regexp.MustCompile(`\bSSH\b`), "S S H"},
	{regexp.MustCompile(`\bCLI\b`), "C L I"},
	{regexp.MustCompile(`\bURL\b`), "U R L"},
	{regexp.MustCompile(`\bDNS\b`), "D N S"},
	{regexp.MustCompile(`\bSDK\b`), "S D K"},
	{regexp.MustCompile(`\bORM\b`), "O R M"},
	{regexp.MustCompile(`\bVPS\b`), "V P S"},
	{regexp.MustCompile(`\bCPU\b`), "C P U"},
	{regexp.MustCompile(`\bGPU\b`), "G P U"},
	{regexp.MustCompile(`\bPR\b`), "P R"},
	{regexp.MustCompile(`\bUI\b`), "U I"},
	{regexp.MustCompile(`\bUX\b`), "U X"},
	{regexp.MustCompile(`\bOTP\b`), "O T P"},
	{regexp.MustCompile(`\bMFA\b`), "M F A"},
	{regexp.MustCompile(`\bSSO\b`), "S S O"},
	{regexp.MustCompile(`\bTTL\b`), "T T L"},
	{regexp.MustCompile(`\bTLS\b`), "T L S"},
	{regexp.MustCompile(`\bSSL\b`), "S S L"},
	{regexp.MustCompile(`\bTCP\b`), "T C P"},
	{regexp.MustCompile(`\bUDP\b`), "U D P"},
	{regexp.MustCompile(`\bNPM\b`), "N P M"},
	{regexp.MustCompile(`\bRSA\b`), "R S A"},
	{regexp.MustCompile(`\bUUID\b`), "U U I D"},
	{regexp.MustCompile(`\bRBAC\b`), "R B A C"},
	{regexp.MustCompile(`\bHMAC\b`), "H M A C"},
}

func expandTechAcronymsForSpeech(text string) string {
	out := text
	for _, f := range techAcronymFixes {
		out = f.re.ReplaceAllString(out, f.repl)
	}
	return out
}

func (s *Server) resolveKeys(override string) []string {
	override = strings.TrimSpace(override)
	if override != "" {
		return append([]string{override}, s.cfg.APIKeys...)
	}
	return s.cfg.APIKeys
}

func edgeTTSProsody(voice, style string) (rateArg, pitchArg, audioFilter string) {
	// Pure, untouched native Edge Neural output: no pitch warp, no rate distortion, no EQ/loudnorm pumping.
	return "+0%", "+0Hz", ""
}

func callEdgeTTS(ctx context.Context, voice, text, style string) ([]byte, int, string, error) {
	tmpMP3, err := os.CreateTemp("", "edge-tts-*.mp3")
	if err != nil {
		return nil, 0, "", err
	}
	mp3Path := tmpMP3.Name()
	tmpMP3.Close()
	defer os.Remove(mp3Path)

	tmpSRT, err := os.CreateTemp("", "edge-tts-*.srt")
	if err != nil {
		return nil, 0, "", err
	}
	srtTmpPath := tmpSRT.Name()
	tmpSRT.Close()
	defer os.Remove(srtTmpPath)

	tmpTxt, err := os.CreateTemp("", "edge-tts-*.txt")
	if err != nil {
		return nil, 0, "", err
	}
	txtPath := tmpTxt.Name()
	if _, err := tmpTxt.WriteString(text); err != nil {
		tmpTxt.Close()
		os.Remove(txtPath)
		return nil, 0, "", err
	}
	tmpTxt.Close()
	defer os.Remove(txtPath)

	rateArg, pitchArg, audioFilter := edgeTTSProsody(voice, style)

	cmd := exec.CommandContext(ctx, "python3", "-m", "edge_tts",
		"--voice", voice,
		"--rate="+rateArg,
		"--pitch="+pitchArg,
		"--file", txtPath,
		"--write-media", mp3Path,
		"--write-subtitles", srtTmpPath,
	)
	if out, err := cmd.CombinedOutput(); err != nil {
		return nil, 0, "", fmt.Errorf("edge_tts error: %v (%s)", err, strings.TrimSpace(string(out)))
	}

	srtBytes, _ := os.ReadFile(srtTmpPath)

	const targetRate = 24000
	ffArgs := []string{
		"-y", "-hide_banner", "-loglevel", "error",
		"-i", mp3Path,
	}
	if audioFilter != "" {
		ffArgs = append(ffArgs, "-af", audioFilter)
	}
	ffArgs = append(ffArgs, "-f", "s16le", "-ar", strconv.Itoa(targetRate), "-ac", "1", "pipe:1")
	ffCmd := exec.CommandContext(ctx, "ffmpeg", ffArgs...)
	var pcmBuf, errBuf bytes.Buffer
	ffCmd.Stdout = &pcmBuf
	ffCmd.Stderr = &errBuf
	if err := ffCmd.Run(); err != nil {
		return nil, 0, "", fmt.Errorf("ffmpeg decode error: %v (%s)", err, strings.TrimSpace(errBuf.String()))
	}
	if pcmBuf.Len() == 0 {
		return nil, 0, "", errors.New("edge_tts returned empty audio")
	}
	return pcmBuf.Bytes(), targetRate, string(srtBytes), nil
}

func (s *Server) callGeminiTTS(ctx context.Context, model, voice, promptText string, keys []string) ([]byte, int, error) {
	reqBody := map[string]any{
		"contents": []map[string]any{
			{"parts": []map[string]any{{"text": promptText}}},
		},
		"generationConfig": map[string]any{
			"responseModalities": []string{"AUDIO"},
			"speechConfig": map[string]any{
				"voiceConfig": map[string]any{
					"prebuiltVoiceConfig": map[string]any{
						"voiceName": voice,
					},
				},
			},
		},
	}

	bodyBytes, err := json.Marshal(reqBody)
	if err != nil {
		return nil, 0, err
	}

	var lastErr error
	for idx, key := range keys {
		url := fmt.Sprintf("%s/%s:generateContent?key=%s", s.cfg.GeminiBaseURL, model, key)
		httpReq, err := http.NewRequestWithContext(ctx, http.MethodPost, url, bytes.NewReader(bodyBytes))
		if err != nil {
			return nil, 0, err
		}
		httpReq.Header.Set("Content-Type", "application/json")

		resp, err := s.httpClient.Do(httpReq)
		if err != nil {
			lastErr = fmt.Errorf("request failed (key #%d): %w", idx+1, err)
			continue
		}

		respBytes, readErr := io.ReadAll(resp.Body)
		resp.Body.Close()
		if readErr != nil {
			lastErr = fmt.Errorf("read response failed: %w", readErr)
			continue
		}

		if resp.StatusCode != http.StatusOK {
			msg := extractAPIError(respBytes, resp.StatusCode)
			lastErr = errors.New(msg)
			if resp.StatusCode == http.StatusTooManyRequests || resp.StatusCode == http.StatusForbidden {
				continue
			}
			return nil, 0, lastErr
		}

		var parsed struct {
			Candidates []struct {
				Content struct {
					Parts []struct {
						InlineData *struct {
							MimeType string `json:"mimeType"`
							Data     string `json:"data"`
						} `json:"inlineData"`
					} `json:"parts"`
				} `json:"content"`
			} `json:"candidates"`
		}
		if err := json.Unmarshal(respBytes, &parsed); err != nil {
			return nil, 0, fmt.Errorf("failed to parse Gemini response: %w", err)
		}

		for _, c := range parsed.Candidates {
			for _, p := range c.Content.Parts {
				if p.InlineData != nil && p.InlineData.Data != "" {
					raw, err := base64.StdEncoding.DecodeString(p.InlineData.Data)
					if err != nil {
						return nil, 0, fmt.Errorf("failed to decode audio data: %w", err)
					}
					rate := 24000
					if m := rateRegex.FindStringSubmatch(p.InlineData.MimeType); len(m) == 2 {
						if v, err := strconv.Atoi(m[1]); err == nil && v > 0 {
							rate = v
						}
					}
					return raw, rate, nil
				}
			}
		}

		return nil, 0, errors.New("Gemini API returned no audio payload")
	}

	if lastErr == nil {
		lastErr = errors.New("all Gemini API attempts failed")
	}
	return nil, 0, lastErr
}

func extractAPIError(body []byte, status int) string {
	var apiErr struct {
		Error struct {
			Message string `json:"message"`
		} `json:"error"`
	}
	if err := json.Unmarshal(body, &apiErr); err == nil && apiErr.Error.Message != "" {
		return fmt.Sprintf("Gemini API (%d): %s", status, apiErr.Error.Message)
	}
	return fmt.Sprintf("Gemini API returned HTTP %d", status)
}

func encodeWAV(ctx context.Context, pcm []byte, rate int, speed float64, wavPath string) error {
	tmpPCM, err := os.CreateTemp("", "gemini-tts-*.pcm")
	if err != nil {
		return err
	}
	tmpPath := tmpPCM.Name()
	defer os.Remove(tmpPath)

	if _, err := tmpPCM.Write(pcm); err != nil {
		tmpPCM.Close()
		return err
	}
	tmpPCM.Close()

	wavArgs := []string{"-y", "-hide_banner", "-loglevel", "error", "-f", "s16le", "-ar", strconv.Itoa(rate), "-ac", "1", "-i", tmpPath}
	if speed != 1.0 {
		wavArgs = append(wavArgs, "-filter:a", fmt.Sprintf("atempo=%.2f", speed))
	}
	wavArgs = append(wavArgs, wavPath)

	if out, err := exec.CommandContext(ctx, "ffmpeg", wavArgs...).CombinedOutput(); err != nil {
		return fmt.Errorf("ffmpeg wav error: %v (%s)", err, strings.TrimSpace(string(out)))
	}
	return nil
}

func encodeMP3FromWAV(ctx context.Context, wavPath, mp3Path string) error {
	mp3Args := []string{"-y", "-hide_banner", "-loglevel", "error", "-i", wavPath, "-codec:a", "libmp3lame", "-b:a", "192k", mp3Path}
	if out, err := exec.CommandContext(ctx, "ffmpeg", mp3Args...).CombinedOutput(); err != nil {
		return fmt.Errorf("ffmpeg mp3 error: %v (%s)", err, strings.TrimSpace(string(out)))
	}
	return nil
}

func readWAVDuration(path string) (float64, error) {
	wav, err := readWAVChunks(path)
	if err != nil {
		return 0, err
	}
	if wav.byteRate <= 0 {
		return 0, errors.New("invalid byte rate")
	}
	return float64(len(wav.pcm)) / float64(wav.byteRate), nil
}

func sanitizeBaseName(name string) string {
	name = strings.TrimSpace(name)
	name = strings.TrimSuffix(name, ".mp3")
	name = strings.TrimSuffix(name, ".wav")
	var b strings.Builder
	for _, r := range name {
		switch {
		case unicode.IsLetter(r), unicode.IsMark(r), unicode.IsDigit(r), r == '_', r == '-':
			b.WriteRune(r)
		case unicode.IsSpace(r):
			b.WriteRune('_')
		}
	}
	return strings.Trim(b.String(), "_-")
}
