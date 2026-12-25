package tts

import (
	"encoding/json"
	"fmt"
	"gemini-tts-studio/go/internal/config"
	"gemini-tts-studio/go/internal/httpjson"
	"gemini-tts-studio/go/internal/memory"
	"io"
	"log"
	"net/http"
	"os"
	"path/filepath"
	"sort"
	"strings"
	"time"
)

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

func (h *Handler) handleGetSkill(w http.ResponseWriter, r *http.Request) {
	skillPath := filepath.Join(h.cfg.StudioRoot, "skills", "khmer-reel-video-studio", "SKILL.md")
	data, err := os.ReadFile(skillPath)
	if err != nil {
		httpjson.Error(w, http.StatusNotFound, "Skill file not found: "+err.Error())
		return
	}
	w.Header().Set("Content-Type", "text/markdown; charset=utf-8")
	w.WriteHeader(http.StatusOK)
	_, _ = w.Write(data)
}

type Handler struct {
	cfg        config.AppConfig
	memory     *memory.MemoryStore
	httpClient *http.Client
}

func NewHandler(cfg config.AppConfig, mem *memory.MemoryStore, httpClient *http.Client) *Handler {
	return &Handler{cfg: cfg, memory: mem, httpClient: httpClient}
}

func (h *Handler) Register(mux *http.ServeMux) {
	mux.HandleFunc("GET /api/config", h.handleConfig)
	mux.HandleFunc("GET /api/skill", h.handleGetSkill)
	mux.HandleFunc("GET /api/files", h.handleListFiles)
	mux.HandleFunc("POST /api/generate", h.handleGenerate)
	mux.HandleFunc("GET /api/audio/{filename}", h.handleServeAudio)
	mux.HandleFunc("DELETE /api/files/{baseName}", h.handleDeleteFile)
}

func (h *Handler) handleConfig(w http.ResponseWriter, r *http.Request) {
	localAgents := config.DetectLocalAgents()
	defaultAgent := h.cfg.DefaultLocalAgent
	if defaultAgent == "" && len(localAgents) > 0 {
		defaultAgent = localAgents[0].ID
	}
	httpjson.Write(w, http.StatusOK, map[string]any{
		"outputDir":         h.cfg.OutputDir,
		"keyCount":          len(h.cfg.APIKeys),
		"localAgents":       localAgents,
		"defaultLocalAgent": defaultAgent,
		"models":            h.cfg.Models,
		"voices":            h.cfg.Voices,
		"stylePresets":      h.cfg.StylePresets,
	})
}

func (h *Handler) handleListFiles(w http.ResponseWriter, r *http.Request) {
	entries, err := os.ReadDir(h.cfg.OutputDir)
	if err != nil {
		httpjson.Error(w, http.StatusInternalServerError, "Failed to read output directory: "+err.Error())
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
			subDir := filepath.Join(h.cfg.OutputDir, entry.Name())
			subEntries, err := os.ReadDir(subDir)
			if err != nil {
				continue
			}
			for _, sub := range subEntries {
				addEntry(subDir, sub)
			}
			continue
		}
		addEntry(h.cfg.OutputDir, entry)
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

	httpjson.Write(w, http.StatusOK, map[string]any{
		"outputDir": h.cfg.OutputDir,
		"files":     list,
	})
}

func (h *Handler) handleGenerate(w http.ResponseWriter, r *http.Request) {
	var req GenerateRequest
	if err := json.NewDecoder(io.LimitReader(r.Body, 2<<20)).Decode(&req); err != nil {
		httpjson.Error(w, http.StatusBadRequest, "Invalid JSON request body.")
		return
	}

	req.Text = strings.TrimSpace(req.Text)
	if req.Text == "" {
		httpjson.Error(w, http.StatusBadRequest, "Script text is required.")
		return
	}
	req.Voice, req.Model = config.DefaultVoiceModel(req.Voice, req.Model)
	useEdgeTTS := req.Model == "edge-neural-khmer"
	if req.Voice == config.ReelVoice && strings.TrimSpace(req.Style) == "" {
		req.Style = config.ReelStyle
	}
	if req.Speed <= 0 {
		req.Speed = 1.0
	}
	if req.Speed < 0.5 || req.Speed > 2.0 {
		httpjson.Error(w, http.StatusBadRequest, "Speed must be between 0.5x and 2.0x.")
		return
	}

	baseName := SanitizeBaseName(req.Filename)
	if baseName == "" {
		baseName = "voiceover_" + time.Now().Format("20060102_150405")
	}

	appliedStyle, appliedText := h.memory.ApplyToPrompt(req.Style, req.Text)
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
		if err != nil && r.Context().Err() == nil {
			// Auto-failover to Gemini 3.8 Flash TTS (Charon) if API keys are available
			keys := h.resolveKeys(req.APIKey)
			if len(keys) > 0 {
				log.Printf("edge_tts failed (%v); failing over to %s %s", err, config.ReelModel, config.ReelVoice)
				req.Model = config.ReelModel
				req.Voice = config.ReelVoice
				promptText := spokenText
				if style := strings.TrimSpace(appliedStyle); style != "" {
					promptText = strings.TrimRight(style, ":") + ":\n\n" + spokenText
				}
				pcmBytes, sampleRate, err = h.callGeminiTTS(r.Context(), req.Model, req.Voice, promptText, keys)
			}
			if err != nil {
				httpjson.Error(w, http.StatusBadGateway, "Native Khmer TTS failed: "+err.Error())
				return
			}
		}
	} else {
		keys := h.resolveKeys(req.APIKey)
		if len(keys) == 0 {
			httpjson.Error(w, http.StatusBadRequest, "No Gemini API key configured. Enter one in API Key Override or set GEMINI_API_KEY in .env.")
			return
		}

		promptText := spokenText
		if style := strings.TrimSpace(appliedStyle); style != "" {
			style = strings.TrimRight(style, ":")
			promptText = style + ":\n\n" + spokenText
		}

		pcmBytes, sampleRate, err = h.callGeminiTTS(r.Context(), req.Model, req.Voice, promptText, keys)
		if err != nil {
			httpjson.Error(w, http.StatusBadGateway, err.Error())
			return
		}
	}

	itemDir := filepath.Join(h.cfg.OutputDir, baseName)
	if err := os.MkdirAll(itemDir, 0o755); err != nil {
		httpjson.Error(w, http.StatusInternalServerError, "Failed to create output folder: "+err.Error())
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
		httpjson.Error(w, http.StatusInternalServerError, "Failed to encode WAV: "+err.Error())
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
		httpjson.Error(w, http.StatusInternalServerError, "Failed to encode MP3: "+err.Error())
		return
	}

	dur, _ := readWAVDuration(wavPath)
	_, _ = h.memory.RecordRun(memory.GenerationRun{
		BaseName:    baseName,
		Voice:       req.Voice,
		Model:       req.Model,
		Speed:       req.Speed,
		Style:       req.Style,
		Script:      req.Text,
		DurationSec: dur,
	})

	httpjson.Write(w, http.StatusOK, GenerateResponse{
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

func (h *Handler) handleServeAudio(w http.ResponseWriter, r *http.Request) {
	filename := filepath.Base(r.PathValue("filename"))
	ext := strings.ToLower(filepath.Ext(filename))
	if filename == "." || filename == "/" || (ext != ".mp3" && ext != ".wav" && ext != ".srt" && ext != ".vtt") {
		httpjson.Error(w, http.StatusBadRequest, "Invalid media filename.")
		return
	}

	base := strings.TrimSuffix(filename, filepath.Ext(filename))
	fullPath := filepath.Join(h.cfg.OutputDir, base, filename)
	if _, err := os.Stat(fullPath); err != nil {
		// Backward compatibility for legacy flat files directly in OutputDir
		fullPath = filepath.Join(h.cfg.OutputDir, filename)
		if _, err := os.Stat(fullPath); err != nil {
			httpjson.Error(w, http.StatusNotFound, "File not found.")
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

func (h *Handler) handleDeleteFile(w http.ResponseWriter, r *http.Request) {
	baseName := filepath.Base(r.PathValue("baseName"))
	if baseName == "" || baseName == "." || baseName == "/" || strings.Contains(baseName, "..") {
		httpjson.Error(w, http.StatusBadRequest, "Invalid file name.")
		return
	}

	deleted := 0
	itemDir := filepath.Join(h.cfg.OutputDir, baseName)
	for _, ext := range []string{".mp3", ".wav", ".srt", ".vtt"} {
		if err := os.Remove(filepath.Join(itemDir, baseName+ext)); err == nil {
			deleted++
		}
		if err := os.Remove(filepath.Join(h.cfg.OutputDir, baseName+ext)); err == nil {
			deleted++
		}
	}
	_ = os.Remove(itemDir) // removes per-generation folder if empty
	if deleted == 0 {
		httpjson.Error(w, http.StatusNotFound, "No matching audio files found to delete.")
		return
	}
	httpjson.Write(w, http.StatusOK, map[string]any{"ok": true, "deleted": deleted})
}
