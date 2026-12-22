package main

import (
	"bytes"
	"context"
	"embed"
	"encoding/base64"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"io/fs"
	"log"
	"net/http"
	"os"
	"os/exec"
	"path/filepath"
	"regexp"
	"sort"
	"strconv"
	"strings"
	"time"
	"unicode"
)

//go:embed web/*
var webFS embed.FS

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

type Server struct {
	cfg        AppConfig
	memory     *MemoryStore
	videoJobs  *VideoJobManager
	httpClient *http.Client
}

type GenerateRequest struct {
	Filename  string  `json:"filename"`
	Model     string  `json:"model"`
	Voice     string  `json:"voice"`
	Style     string  `json:"style"`
	Text      string  `json:"text"`
	Speed     float64 `json:"speed"`
	EnableSFX bool    `json:"enableSfx"`
	SFXLevel  string  `json:"sfxLevel"`
	APIKey    string  `json:"apiKey,omitempty"`
}

type GenerateResponse struct {
	OK            bool       `json:"ok"`
	BaseName      string     `json:"baseName"`
	MP3File       string     `json:"mp3File"`
	WAVFile       string     `json:"wavFile"`
	SRTFile       string     `json:"srtFile,omitempty"`
	VTTFile       string     `json:"vttFile,omitempty"`
	CueCount      int        `json:"cueCount,omitempty"`
	SFXCount      int        `json:"sfxCount,omitempty"`
	SFXEvents     []SFXEvent `json:"sfxEvents,omitempty"`
	DurationSec   float64    `json:"durationSec"`
	ModelUsed     string     `json:"modelUsed"`
	Voice         string     `json:"voice"`
	OutputDir     string     `json:"outputDir"`
	AppliedMemory bool       `json:"appliedMemory"`
}

type AudioGroup struct {
	BaseName    string  `json:"baseName"`
	MP3File     string  `json:"mp3File,omitempty"`
	WAVFile     string  `json:"wavFile,omitempty"`
	SRTFile     string  `json:"srtFile,omitempty"`
	VTTFile     string  `json:"vttFile,omitempty"`
	MP3Size     int64   `json:"mp3Size,omitempty"`
	WAVSize     int64   `json:"wavSize,omitempty"`
	DurationSec float64 `json:"durationSec"`
	ModTime     string  `json:"modTime"`
	modUnix     int64
}

func main() {
	cfg := loadConfig()
	if err := os.MkdirAll(cfg.OutputDir, 0o755); err != nil {
		log.Fatalf("failed to ensure output dir %s: %v", cfg.OutputDir, err)
	}

	srv := &Server{
		cfg:       cfg,
		memory:    newMemoryStore(cfg.MemoryPath),
		videoJobs: newVideoJobManager(),
		httpClient: &http.Client{
			Timeout: 5 * time.Minute,
		},
	}

	webRoot, err := fs.Sub(webFS, "web")
	if err != nil {
		log.Fatalf("embedded web fs error: %v", err)
	}

	mux := http.NewServeMux()
	mux.HandleFunc("GET /api/config", srv.handleConfig)
	mux.HandleFunc("GET /api/skill", srv.handleGetSkill)
	mux.HandleFunc("GET /api/files", srv.handleListFiles)
	mux.HandleFunc("POST /api/generate", srv.handleGenerate)
	mux.HandleFunc("GET /api/audio/{filename}", srv.handleServeAudio)
	mux.HandleFunc("DELETE /api/files/{baseName}", srv.handleDeleteFile)
	mux.HandleFunc("GET /api/memory", srv.handleGetMemory)
	mux.HandleFunc("POST /api/memory/auto-apply", srv.handleSetAutoApply)
	mux.HandleFunc("POST /api/memory/rules", srv.handleUpsertRule)
	mux.HandleFunc("DELETE /api/memory/rules/{id}", srv.handleDeleteRule)
	mux.HandleFunc("POST /api/feedback", srv.handleFeedback)
	mux.HandleFunc("POST /api/improve", srv.handleImprove)
	mux.HandleFunc("POST /api/video/generate", srv.handleStartVideoJob)
	mux.HandleFunc("GET /api/video/jobs/{id}", srv.handleGetVideoJob)
	mux.HandleFunc("POST /api/video/jobs/{id}/cancel", srv.handleCancelVideoJob)
	mux.Handle("GET /", http.FileServer(http.FS(webRoot)))

	addr := cfg.Host + ":" + cfg.Port
	var agentNames []string
	for _, a := range cfg.LocalAgents {
		agentNames = append(agentNames, a.ID)
	}
	log.Printf("Gemini TTS Studio listening on http://%s (audio: %s, videos: %s, keys: %d, localAgents: [%s])", addr, cfg.OutputDir, cfg.VideoOutputDir, len(cfg.APIKeys), strings.Join(agentNames, ", "))
	if err := http.ListenAndServe(addr, mux); err != nil {
		log.Fatalf("server error: %v", err)
	}
}

func (s *Server) handleGetSkill(w http.ResponseWriter, r *http.Request) {
	skillPath := filepath.Join(s.cfg.StudioRoot, "skills", "khmer-reel-video-studio", "SKILL.md")
	data, err := os.ReadFile(skillPath)
	if err != nil {
		writeError(w, http.StatusNotFound, "Skill file not found: "+err.Error())
		return
	}
	w.Header().Set("Content-Type", "text/markdown; charset=utf-8")
	w.WriteHeader(http.StatusOK)
	_, _ = w.Write(data)
}

func (s *Server) handleConfig(w http.ResponseWriter, r *http.Request) {
	localAgents := detectLocalAgents()
	defaultAgent := s.cfg.DefaultLocalAgent
	if defaultAgent == "" && len(localAgents) > 0 {
		defaultAgent = localAgents[0].ID
	}
	writeJSON(w, http.StatusOK, map[string]any{
		"outputDir":         s.cfg.OutputDir,
		"keyCount":          len(s.cfg.APIKeys),
		"localAgents":       localAgents,
		"defaultLocalAgent": defaultAgent,
		"models":            s.cfg.Models,
		"voices":            s.cfg.Voices,
		"stylePresets":      s.cfg.StylePresets,
	})
}

func (s *Server) handleListFiles(w http.ResponseWriter, r *http.Request) {
	entries, err := os.ReadDir(s.cfg.OutputDir)
	if err != nil {
		writeError(w, http.StatusInternalServerError, "Failed to read output directory: "+err.Error())
		return
	}

	groups := make(map[string]*AudioGroup)
	addEntry := func(dir string, entry os.DirEntry) {
		if entry.IsDir() {
			return
		}
		name := entry.Name()
		ext := strings.ToLower(filepath.Ext(name))
		if ext != ".mp3" && ext != ".wav" && ext != ".srt" && ext != ".vtt" {
			return
		}
		info, err := entry.Info()
		if err != nil {
			return
		}
		base := strings.TrimSuffix(name, filepath.Ext(name))
		g, ok := groups[base]
		if !ok {
			g = &AudioGroup{BaseName: base}
			groups[base] = g
		}
		switch ext {
		case ".mp3":
			g.MP3File = name
			g.MP3Size = info.Size()
		case ".wav":
			g.WAVFile = name
			g.WAVSize = info.Size()
			if dur, err := readWAVDuration(filepath.Join(dir, name)); err == nil {
				g.DurationSec = dur
			}
		case ".srt":
			g.SRTFile = name
		case ".vtt":
			g.VTTFile = name
		}
		if info.ModTime().Unix() > g.modUnix {
			g.modUnix = info.ModTime().Unix()
			g.ModTime = info.ModTime().Format("2006-01-02 15:04")
		}
	}

	for _, entry := range entries {
		if entry.IsDir() {
			subDir := filepath.Join(s.cfg.OutputDir, entry.Name())
			subEntries, err := os.ReadDir(subDir)
			if err != nil {
				continue
			}
			for _, sub := range subEntries {
				addEntry(subDir, sub)
			}
			continue
		}
		addEntry(s.cfg.OutputDir, entry)
	}

	list := make([]AudioGroup, 0, len(groups))
	for _, g := range groups {
		if g.MP3File == "" && g.WAVFile == "" {
			continue
		}
		list = append(list, *g)
	}
	sort.Slice(list, func(i, j int) bool {
		return list[i].modUnix > list[j].modUnix
	})

	writeJSON(w, http.StatusOK, map[string]any{
		"outputDir": s.cfg.OutputDir,
		"files":     list,
	})
}

func (s *Server) handleGenerate(w http.ResponseWriter, r *http.Request) {
	var req GenerateRequest
	if err := json.NewDecoder(io.LimitReader(r.Body, 2<<20)).Decode(&req); err != nil {
		writeError(w, http.StatusBadRequest, "Invalid JSON request body.")
		return
	}

	req.Text = strings.TrimSpace(req.Text)
	if req.Text == "" {
		writeError(w, http.StatusBadRequest, "Script text is required.")
		return
	}
	req.Voice, req.Model = defaultVoiceModel(req.Voice, req.Model)
	useEdgeTTS := req.Model == "edge-neural-khmer"
	if req.Voice == reelVoice && strings.TrimSpace(req.Style) == "" {
		req.Style = reelStyle
	}
	if req.Speed <= 0 {
		req.Speed = 1.0
	}
	if req.Speed < 0.5 || req.Speed > 2.0 {
		writeError(w, http.StatusBadRequest, "Speed must be between 0.5x and 2.0x.")
		return
	}

	baseName := sanitizeBaseName(req.Filename)
	if baseName == "" {
		baseName = "voiceover_" + time.Now().Format("20060102_150405")
	}

	appliedStyle, appliedText := s.memory.ApplyToPrompt(req.Style, req.Text)
	appliedMemory := appliedStyle != req.Style || appliedText != req.Text
	spokenText := expandTechAcronymsForSpeech(appliedText)

	var pcmBytes []byte
	var sampleRate int
	var edgeSRT string
	var err error

	if useEdgeTTS {
		pcmBytes, sampleRate, edgeSRT, err = callEdgeTTS(r.Context(), req.Voice, spokenText, appliedStyle)
		if err != nil {
			// Retry once for transient Edge TTS WebSocket blips
			time.Sleep(800 * time.Millisecond)
			pcmBytes, sampleRate, edgeSRT, err = callEdgeTTS(r.Context(), req.Voice, spokenText, appliedStyle)
		}
		if err != nil {
			// Auto-failover to Gemini TTS (Charon) if API keys are available
			keys := s.resolveKeys(req.APIKey)
			if len(keys) > 0 {
				log.Printf("edge_tts failed (%v); failing over to Gemini TTS Charon", err)
				req.Model = "gemini-2.5-flash-preview-tts"
				req.Voice = "Charon"
				promptText := spokenText
				if style := strings.TrimSpace(appliedStyle); style != "" {
					promptText = strings.TrimRight(style, ":") + ":\n\n" + spokenText
				}
				pcmBytes, sampleRate, err = s.callGeminiTTS(r.Context(), req.Model, req.Voice, promptText, keys)
			}
			if err != nil {
				writeError(w, http.StatusBadGateway, "Native Khmer TTS failed: "+err.Error())
				return
			}
		}
	} else {
		keys := s.resolveKeys(req.APIKey)
		if len(keys) == 0 {
			writeError(w, http.StatusBadRequest, "No Gemini API key configured. Enter one in API Key Override or set GEMINI_API_KEY in .env.")
			return
		}

		promptText := spokenText
		if style := strings.TrimSpace(appliedStyle); style != "" {
			style = strings.TrimRight(style, ":")
			promptText = style + ":\n\n" + spokenText
		}

		pcmBytes, sampleRate, err = s.callGeminiTTS(r.Context(), req.Model, req.Voice, promptText, keys)
		if err != nil {
			writeError(w, http.StatusBadGateway, err.Error())
			return
		}
	}

	itemDir := filepath.Join(s.cfg.OutputDir, baseName)
	if err := os.MkdirAll(itemDir, 0o755); err != nil {
		writeError(w, http.StatusInternalServerError, "Failed to create output folder: "+err.Error())
		return
	}

	wavName := baseName + ".wav"
	mp3Name := baseName + ".mp3"
	srtName := baseName + ".srt"
	vttName := baseName + ".vtt"
	wavPath := filepath.Join(itemDir, wavName)
	mp3Path := filepath.Join(itemDir, mp3Name)
	srtPath := filepath.Join(itemDir, srtName)
	vttPath := filepath.Join(itemDir, vttName)

	if err := encodeWAV(r.Context(), pcmBytes, sampleRate, req.Speed, wavPath); err != nil {
		writeError(w, http.StatusInternalServerError, "Failed to encode WAV: "+err.Error())
		return
	}

	var cues []SubtitleCue
	var subErr error
	if edgeSRT != "" {
		cues = parseSRTCues(edgeSRT, req.Speed)
		if len(cues) > 0 {
			if err := os.WriteFile(srtPath, []byte(formatSRT(cues)), 0o644); err != nil {
				subErr = err
			} else if err := os.WriteFile(vttPath, []byte(formatVTT(cues)), 0o644); err != nil {
				subErr = err
			}
		}
	}
	if len(cues) == 0 {
		cues, subErr = generateSubtitles(appliedText, wavPath, srtPath, vttPath)
	}
	if subErr != nil {
		srtName = ""
		vttName = ""
	}

	var sfxEvents []SFXEvent
	if req.EnableSFX && len(cues) > 0 {
		evs, err := mixAutoSFX(wavPath, cues, req.SFXLevel)
		if err != nil {
			log.Printf("auto SFX mix failed for %s: %v", baseName, err)
		} else {
			sfxEvents = evs
		}
	}

	if err := encodeMP3FromWAV(r.Context(), wavPath, mp3Path); err != nil {
		writeError(w, http.StatusInternalServerError, "Failed to encode MP3: "+err.Error())
		return
	}

	dur, _ := readWAVDuration(wavPath)
	_, _ = s.memory.RecordRun(GenerationRun{
		BaseName:    baseName,
		Voice:       req.Voice,
		Model:       req.Model,
		Speed:       req.Speed,
		Style:       req.Style,
		Script:      req.Text,
		DurationSec: dur,
	})

	writeJSON(w, http.StatusOK, GenerateResponse{
		OK:            true,
		BaseName:      baseName,
		MP3File:       mp3Name,
		WAVFile:       wavName,
		SRTFile:       srtName,
		VTTFile:       vttName,
		CueCount:      len(cues),
		SFXCount:      len(sfxEvents),
		SFXEvents:     sfxEvents,
		DurationSec:   dur,
		ModelUsed:     req.Model,
		Voice:         req.Voice,
		OutputDir:     itemDir,
		AppliedMemory: appliedMemory,
	})
}

func (s *Server) handleServeAudio(w http.ResponseWriter, r *http.Request) {
	filename := filepath.Base(r.PathValue("filename"))
	ext := strings.ToLower(filepath.Ext(filename))
	if filename == "." || filename == "/" || (ext != ".mp3" && ext != ".wav" && ext != ".srt" && ext != ".vtt") {
		writeError(w, http.StatusBadRequest, "Invalid media filename.")
		return
	}

	base := strings.TrimSuffix(filename, filepath.Ext(filename))
	fullPath := filepath.Join(s.cfg.OutputDir, base, filename)
	if _, err := os.Stat(fullPath); err != nil {
		// Backward compatibility for legacy flat files directly in OutputDir
		fullPath = filepath.Join(s.cfg.OutputDir, filename)
		if _, err := os.Stat(fullPath); err != nil {
			writeError(w, http.StatusNotFound, "File not found.")
			return
		}
	}

	if ext == ".vtt" {
		w.Header().Set("Content-Type", "text/vtt; charset=utf-8")
	} else if ext == ".srt" {
		w.Header().Set("Content-Type", "text/plain; charset=utf-8")
	}
	if r.URL.Query().Get("download") == "1" {
		w.Header().Set("Content-Disposition", fmt.Sprintf(`attachment; filename="%s"`, filename))
	}
	http.ServeFile(w, r, fullPath)
}

func (s *Server) handleDeleteFile(w http.ResponseWriter, r *http.Request) {
	baseName := filepath.Base(r.PathValue("baseName"))
	if baseName == "" || baseName == "." || baseName == "/" || strings.Contains(baseName, "..") {
		writeError(w, http.StatusBadRequest, "Invalid file name.")
		return
	}

	deleted := 0
	itemDir := filepath.Join(s.cfg.OutputDir, baseName)
	for _, ext := range []string{".mp3", ".wav", ".srt", ".vtt"} {
		if err := os.Remove(filepath.Join(itemDir, baseName+ext)); err == nil {
			deleted++
		}
		if err := os.Remove(filepath.Join(s.cfg.OutputDir, baseName+ext)); err == nil {
			deleted++
		}
	}
	_ = os.Remove(itemDir) // removes per-generation folder if empty
	if deleted == 0 {
		writeError(w, http.StatusNotFound, "No matching audio files found to delete.")
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{"ok": true, "deleted": deleted})
}

func (s *Server) resolveKeys(override string) []string {
	override = strings.TrimSpace(override)
	if override != "" {
		return append([]string{override}, s.cfg.APIKeys...)
	}
	return s.cfg.APIKeys
}

func edgeTTSProsody(voice, style string) (rateArg, pitchArg, audioFilter string) {
	lowerStyle := strings.ToLower(style)
	isMale := voice == "km-KH-PisethNeural" || (!strings.Contains(strings.ToLower(voice), "sreymom") && !strings.Contains(strings.ToLower(voice), "female"))

	// Default clean, real-human older-brother delivery (warm, grounded, natural Khmer cadence)
	rateArg = "+2%"
	if isMale {
		pitchArg = "-3Hz"
	} else {
		pitchArg = "+0Hz"
	}

	isCleanHuman := strings.Contains(lowerStyle, "clean") ||
		strings.Contains(lowerStyle, "real human") ||
		strings.Contains(lowerStyle, "natural") ||
		strings.Contains(lowerStyle, "podcast") ||
		strings.Contains(lowerStyle, "intimate") ||
		strings.Contains(lowerStyle, "no laughter") ||
		strings.Contains(lowerStyle, "google")

	if !isCleanHuman {
		if strings.Contains(lowerStyle, "comedian") || strings.Contains(lowerStyle, "high-energy") || strings.Contains(lowerStyle, "extra") {
			rateArg = "+9%"
			if isMale {
				pitchArg = "+1Hz"
			} else {
				pitchArg = "+3Hz"
			}
		} else if strings.Contains(lowerStyle, "funny") || strings.Contains(lowerStyle, "comedy") || strings.Contains(lowerStyle, "playful") || strings.Contains(lowerStyle, "reels") {
			rateArg = "+5%"
			if isMale {
				pitchArg = "-1Hz"
			} else {
				pitchArg = "+1Hz"
			}
		}
	}

	if isMale {
		// Studio close-mic vocal chain: warm brother chest tone, de-mud, clear Khmer consonants, tame neural hiss
		audioFilter = "highpass=f=75,equalizer=f=180:t=q:w=1.0:g=2.2,equalizer=f=420:t=q:w=1.2:g=-1.2,equalizer=f=2800:t=q:w=1.4:g=1.4,equalizer=f=6500:t=q:w=1.5:g=-1.5,acompressor=threshold=-20dB:ratio=2.4:attack=15:release=160:makeup=2,alimiter=limit=0.92:level=false"
	} else {
		audioFilter = "highpass=f=85,equalizer=f=220:t=q:w=1.0:g=1.2,equalizer=f=3000:t=q:w=1.4:g=1.4,equalizer=f=6800:t=q:w=1.5:g=-1.2,acompressor=threshold=-20dB:ratio=2.2:attack=15:release=160:makeup=2,alimiter=limit=0.92:level=false"
	}
	return rateArg, pitchArg, audioFilter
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
	ffCmd := exec.CommandContext(ctx, "ffmpeg",
		"-y", "-hide_banner", "-loglevel", "error",
		"-i", mp3Path,
		"-af", audioFilter,
		"-f", "s16le", "-ar", strconv.Itoa(targetRate), "-ac", "1",
		"pipe:1",
	)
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

func writeJSON(w http.ResponseWriter, status int, payload any) {
	w.Header().Set("Content-Type", "application/json; charset=utf-8")
	w.WriteHeader(status)
	_ = json.NewEncoder(w).Encode(payload)
}

func writeError(w http.ResponseWriter, status int, msg string) {
	writeJSON(w, status, map[string]any{
		"ok":    false,
		"error": msg,
	})
}

func (s *Server) handleGetMemory(w http.ResponseWriter, r *http.Request) {
	writeJSON(w, http.StatusOK, s.memory.Snapshot())
}

func (s *Server) handleSetAutoApply(w http.ResponseWriter, r *http.Request) {
	var body struct {
		AutoApply bool `json:"autoApply"`
	}
	if err := json.NewDecoder(io.LimitReader(r.Body, 1<<16)).Decode(&body); err != nil {
		writeError(w, http.StatusBadRequest, "Invalid JSON body.")
		return
	}
	if err := s.memory.SetAutoApply(body.AutoApply); err != nil {
		writeError(w, http.StatusInternalServerError, err.Error())
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{"ok": true, "autoApply": body.AutoApply})
}

func (s *Server) handleUpsertRule(w http.ResponseWriter, r *http.Request) {
	var body struct {
		ID       string `json:"id"`
		Category string `json:"category"`
		Rule     string `json:"rule"`
		Enabled  *bool  `json:"enabled"`
	}
	if err := json.NewDecoder(io.LimitReader(r.Body, 1<<16)).Decode(&body); err != nil {
		writeError(w, http.StatusBadRequest, "Invalid JSON body.")
		return
	}
	if body.ID != "" && body.Enabled != nil {
		if !s.memory.ToggleRule(body.ID, *body.Enabled) {
			writeError(w, http.StatusNotFound, "Rule not found.")
			return
		}
		writeJSON(w, http.StatusOK, map[string]any{"ok": true, "memory": s.memory.Snapshot()})
		return
	}
	if strings.TrimSpace(body.Rule) == "" {
		writeError(w, http.StatusBadRequest, "Rule text is required.")
		return
	}
	added, err := s.memory.AddRules([]LearnedRule{{
		Category: body.Category,
		Rule:     body.Rule,
		Source:   "user",
	}}, nil)
	if err != nil {
		writeError(w, http.StatusInternalServerError, err.Error())
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{"ok": true, "added": added, "memory": s.memory.Snapshot()})
}

func (s *Server) handleDeleteRule(w http.ResponseWriter, r *http.Request) {
	id := strings.TrimSpace(r.PathValue("id"))
	if id == "" || !s.memory.DeleteRule(id) {
		writeError(w, http.StatusNotFound, "Rule not found.")
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{"ok": true, "memory": s.memory.Snapshot()})
}

func (s *Server) handleFeedback(w http.ResponseWriter, r *http.Request) {
	var body struct {
		BaseName string  `json:"baseName"`
		Rating   string  `json:"rating"` // "good" | "bad"
		Feedback string  `json:"feedback"`
		Style    string  `json:"style"`
		Voice    string  `json:"voice"`
		Speed    float64 `json:"speed"`
		Agent    string  `json:"agent,omitempty"`
	}
	if err := json.NewDecoder(io.LimitReader(r.Body, 1<<20)).Decode(&body); err != nil {
		writeError(w, http.StatusBadRequest, "Invalid JSON body.")
		return
	}
	body.BaseName = strings.TrimSpace(body.BaseName)
	body.Feedback = strings.TrimSpace(body.Feedback)
	if body.BaseName == "" {
		writeError(w, http.StatusBadRequest, "baseName is required.")
		return
	}
	if body.Rating != "good" && body.Rating != "bad" {
		writeError(w, http.StatusBadRequest, "rating must be 'good' or 'bad'.")
		return
	}

	run, ok := s.memory.FindRunByBaseName(body.BaseName)
	if !ok {
		run = GenerationRun{
			BaseName: body.BaseName,
			Voice:    body.Voice,
			Speed:    body.Speed,
			Style:    body.Style,
		}
	}

	var learnRes LearnResult
	learnedCount := 0
	if body.Feedback != "" || body.Rating == "bad" {
		res, err := s.runSelfLearningAgent(r.Context(), body.Agent, run, body.Rating, body.Feedback, s.memory.Snapshot())
		if err != nil {
			_ = s.memory.SaveFeedback(body.BaseName, body.Rating, body.Feedback, "")
			writeError(w, http.StatusBadGateway, "Feedback saved, but local AI learning failed: "+err.Error())
			return
		}
		learnRes = res
		learnedCount, _ = s.memory.AddRules(res.NewRules, res.PronunciationFixes)
	}

	if err := s.memory.SaveFeedback(body.BaseName, body.Rating, body.Feedback, learnRes.Summary); err != nil {
		writeError(w, http.StatusInternalServerError, err.Error())
		return
	}

	writeJSON(w, http.StatusOK, map[string]any{
		"ok":             true,
		"learnedCount":   learnedCount,
		"summary":        learnRes.Summary,
		"improvedStyle":  learnRes.ImprovedStyle,
		"suggestedSpeed": learnRes.SuggestedSpeed,
		"agentUsed":      learnRes.AgentUsed,
		"memory":         s.memory.Snapshot(),
	})
}

func (s *Server) handleImprove(w http.ResponseWriter, r *http.Request) {
	var body struct {
		Style string `json:"style"`
		Text  string `json:"text"`
		Agent string `json:"agent,omitempty"`
	}
	if err := json.NewDecoder(io.LimitReader(r.Body, 2<<20)).Decode(&body); err != nil {
		writeError(w, http.StatusBadRequest, "Invalid JSON body.")
		return
	}
	body.Text = strings.TrimSpace(body.Text)
	if body.Text == "" {
		writeError(w, http.StatusBadRequest, "Script text is required to improve.")
		return
	}

	res, err := s.runAutoImproveAgent(r.Context(), body.Agent, body.Style, body.Text, s.memory.Snapshot())
	if err != nil {
		writeError(w, http.StatusBadGateway, "Local AI Improve failed: "+err.Error())
		return
	}

	writeJSON(w, http.StatusOK, map[string]any{
		"ok":             true,
		"improvedStyle":  res.ImprovedStyle,
		"improvedScript": res.ImprovedScript,
		"changesSummary": res.ChangesSummary,
		"agentUsed":      res.AgentUsed,
	})
}

func (s *Server) handleStartVideoJob(w http.ResponseWriter, r *http.Request) {
	var req VideoGenRequest
	if err := json.NewDecoder(io.LimitReader(r.Body, 2<<20)).Decode(&req); err != nil {
		writeError(w, http.StatusBadRequest, "Invalid JSON body.")
		return
	}
	if strings.TrimSpace(req.Topic) == "" && strings.TrimSpace(req.Script) == "" && strings.TrimSpace(req.SourceBaseName) == "" {
		writeError(w, http.StatusBadRequest, "Provide a topic, paste a script, or select an existing voiceover first.")
		return
	}

	job, err := s.startVideoJob(req)
	if err != nil {
		writeError(w, http.StatusBadRequest, err.Error())
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{
		"ok":  true,
		"job": job,
	})
}

func (s *Server) handleGetVideoJob(w http.ResponseWriter, r *http.Request) {
	id := strings.TrimSpace(r.PathValue("id"))
	job, ok := s.videoJobs.get(id)
	if !ok {
		writeError(w, http.StatusNotFound, "Video job not found.")
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{
		"ok":  true,
		"job": job,
	})
}

func (s *Server) handleCancelVideoJob(w http.ResponseWriter, r *http.Request) {
	id := strings.TrimSpace(r.PathValue("id"))
	if !s.videoJobs.cancelJob(id) {
		writeError(w, http.StatusNotFound, "Running video job not found.")
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{"ok": true})
}
