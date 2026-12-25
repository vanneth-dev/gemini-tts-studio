package video

import (
	"bytes"
	"context"
	"crypto/rand"
	"encoding/hex"
	"fmt"
	"gemini-tts-studio/go/internal/config"
	"gemini-tts-studio/go/internal/memory"
	"gemini-tts-studio/go/internal/tts"
	"io"
	"os"
	"os/exec"
	"path/filepath"
	"strings"
	"sync"
	"time"
)

type VideoGenRequest struct {
	VoiceStyle     string `json:"voiceStyle"`
	Topic          string `json:"topic"`
	Script         string `json:"script"`
	SourceBaseName string `json:"sourceBaseName"`
	Format         string `json:"format"`   // "9:16" | "16:9"
	Duration       string `json:"duration"` // "45-60s" | "75-90s" | "2-3min" | "original"
	VisualStyle    string `json:"visualStyle"`
	Theme          string `json:"theme"`
	Voice          string `json:"voice"`
	Model          string `json:"model"`
	Agent          string `json:"agent"`
	ProjectName    string `json:"projectName"`
}

type VideoJob struct {
	ID         string `json:"id"`
	Status     string `json:"status"` // "running" | "done" | "error" | "canceled"
	Agent      string `json:"agent"`
	ProjectDir string `json:"projectDir"`
	VideoFile  string `json:"videoFile,omitempty"`
	Log        string `json:"log"`
	Error      string `json:"error,omitempty"`
	StartedAt  string `json:"startedAt"`
	FinishedAt string `json:"finishedAt,omitempty"`

	cancel context.CancelFunc
}

type VideoJobManager struct {
	mu   sync.RWMutex
	jobs map[string]*VideoJob
}

func NewJobManager() *VideoJobManager {
	return &VideoJobManager{jobs: make(map[string]*VideoJob)}
}

func (m *VideoJobManager) Get(id string) (*VideoJob, bool) {
	m.mu.RLock()
	defer m.mu.RUnlock()
	j, ok := m.jobs[id]
	if !ok {
		return nil, false
	}
	cp := *j
	cp.cancel = nil
	return &cp, true
}

func (m *VideoJobManager) CancelJob(id string) bool {
	m.mu.Lock()
	j, ok := m.jobs[id]
	var fn context.CancelFunc
	if ok && j.Status == "running" {
		fn = j.cancel
		j.Status = "canceled"
		j.FinishedAt = time.Now().Format("15:04:05")
	}
	m.mu.Unlock()
	if fn != nil {
		fn()
		return true
	}
	return false
}

type cappedLogBuffer struct {
	mu  sync.Mutex
	buf bytes.Buffer
	max int
	cb  func(string)
}

func (c *cappedLogBuffer) Write(p []byte) (int, error) {
	c.mu.Lock()
	c.buf.Write(p)
	if c.buf.Len() > c.max {
		b := c.buf.Bytes()
		c.buf.Reset()
		c.buf.Write(b[len(b)-c.max:])
	}
	snap := c.buf.String()
	c.mu.Unlock()
	if c.cb != nil {
		c.cb(snap)
	}
	return len(p), nil
}

func newJobID() string {
	b := make([]byte, 4)
	_, _ = rand.Read(b)
	return hex.EncodeToString(b)
}

func (h *Handler) StartJob(req VideoGenRequest) (*VideoJob, error) {
	queue, err := memory.ResolveLocalAgentQueue(h.cfg, req.Agent)
	if err != nil {
		return nil, err
	}
	// Prefer an agent capable of full workspace execution (agy, codex, claude)
	var chosen config.LocalAgent
	for _, a := range queue {
		if a.ID == "agy" || a.ID == "codex" || a.ID == "claude" {
			chosen = a
			break
		}
	}
	if chosen.ID == "" {
		return nil, fmt.Errorf("no local coding agent (agy, codex, or claude) installed for full video generation")
	}

	slug := tts.SanitizeBaseName(req.ProjectName)
	if slug == "" {
		slug = tts.SanitizeBaseName(req.SourceBaseName)
	}
	if slug == "" {
		slug = "video_" + time.Now().Format("20060102_150405")
	}
	projectDir := filepath.Join(h.cfg.VideoOutputDir, slug)
	if err := os.MkdirAll(projectDir, 0o755); err != nil {
		return nil, fmt.Errorf("failed to create project folder: %w", err)
	}

	// Stage existing voiceover.mp3 + captions.srt cleanly into public/audio/ & assets/
	audioDir := filepath.Join(projectDir, "public", "audio")
	assetsDir := filepath.Join(projectDir, "assets")
	outputDir := filepath.Join(projectDir, "output")
	_ = os.MkdirAll(audioDir, 0o755)
	_ = os.MkdirAll(assetsDir, 0o755)
	_ = os.MkdirAll(outputDir, 0o755)

	hasVoiceover := false
	if base := tts.SanitizeBaseName(req.SourceBaseName); base != "" {
		mp3Src := filepath.Join(h.cfg.OutputDir, base, base+".mp3")
		if _, err := os.Stat(mp3Src); err != nil {
			mp3Src = filepath.Join(h.cfg.OutputDir, base+".mp3")
		}
		if copyFileSimple(mp3Src, filepath.Join(audioDir, "voiceover.mp3")) == nil {
			hasVoiceover = true
		}
		srtSrc := filepath.Join(h.cfg.OutputDir, base, base+".srt")
		if _, err := os.Stat(srtSrc); err != nil {
			srtSrc = filepath.Join(h.cfg.OutputDir, base+".srt")
		}
		_ = copyFileSimple(srtSrc, filepath.Join(assetsDir, "captions.srt"))
	}

	if strings.TrimSpace(req.Script) != "" {
		_ = os.WriteFile(filepath.Join(assetsDir, "script.txt"), []byte(strings.TrimSpace(req.Script)+"\n"), 0o644)
	}

	prompt := buildFullVideoPrompt(req, projectDir, hasVoiceover)
	prompt += fmt.Sprintf("Studio root: %q. Use skills/khmer-reel-video-studio and .video-template under that root.\n", h.cfg.StudioRoot)

	ctx, cancel := context.WithTimeout(context.Background(), 25*time.Minute)
	job := &VideoJob{
		ID:         newJobID(),
		Status:     "running",
		Agent:      chosen.ID,
		ProjectDir: projectDir,
		Log:        fmt.Sprintf("Starting full video generation via local agent [%s] in %s...\n", chosen.ID, projectDir),
		StartedAt:  time.Now().Format("15:04:05"),
		cancel:     cancel,
	}

	h.jobs.mu.Lock()
	h.jobs.jobs[job.ID] = job
	h.jobs.mu.Unlock()

	go h.runVideoJobProcess(ctx, job, chosen, projectDir, prompt)

	cp := *job
	cp.cancel = nil
	return &cp, nil
}

func (h *Handler) runVideoJobProcess(ctx context.Context, job *VideoJob, agent config.LocalAgent, projectDir, prompt string) {
	defer func() {
		if job.cancel != nil {
			job.cancel()
		}
	}()

	var cmd *exec.Cmd
	switch agent.ID {
	case "agy":
		cmd = exec.CommandContext(ctx, agent.Path,
			"--dangerously-skip-permissions",
			"--output-format", "text",
			"-p", prompt,
		)
	case "codex":
		cmd = exec.CommandContext(ctx, agent.Path,
			"exec",
			"--dangerously-bypass-approvals-and-sandbox",
			"--skip-git-repo-check",
			"-",
		)
		cmd.Stdin = strings.NewReader(prompt)
	case "claude":
		cmd = exec.CommandContext(ctx, agent.Path,
			"--dangerously-skip-permissions",
			"-p",
			"--output-format", "text",
		)
		cmd.Stdin = strings.NewReader(prompt)
	default:
		h.finishVideoJob(job.ID, "error", "", "unsupported agent: "+agent.ID)
		return
	}
	cmd.Dir = projectDir

	logBuf := &cappedLogBuffer{
		max: 32 * 1024,
		cb: func(text string) {
			h.jobs.mu.Lock()
			if j, ok := h.jobs.jobs[job.ID]; ok {
				j.Log = text
			}
			h.jobs.mu.Unlock()
		},
	}
	_, _ = logBuf.Write([]byte(fmt.Sprintf("[%s] Running %s in %s...\n", time.Now().Format("15:04:05"), agent.ID, projectDir)))
	cmd.Stdout = logBuf
	cmd.Stderr = logBuf

	err := cmd.Run()
	if ctx.Err() == context.Canceled {
		h.finishVideoJob(job.ID, "canceled", "", "Canceled by user.")
		return
	}
	if err != nil {
		h.finishVideoJob(job.ID, "error", "", err.Error())
		return
	}

	// Find generated .mp4 in output/ first, then projectDir root
	mp4File := ""
	var newestMod int64
	for _, scanDir := range []string{filepath.Join(projectDir, "output"), projectDir} {
		if entries, rErr := os.ReadDir(scanDir); rErr == nil {
			for _, e := range entries {
				if !e.IsDir() && strings.HasSuffix(strings.ToLower(e.Name()), ".mp4") {
					if info, iErr := e.Info(); iErr == nil && info.ModTime().Unix() >= newestMod {
						newestMod = info.ModTime().Unix()
						mp4File = filepath.Join(scanDir, e.Name())
					}
				}
			}
		}
		if mp4File != "" {
			break
		}
	}
	h.finishVideoJob(job.ID, "done", mp4File, "")
}

func (h *Handler) finishVideoJob(id, status, videoFile, errMsg string) {
	h.jobs.mu.Lock()
	defer h.jobs.mu.Unlock()
	if j, ok := h.jobs.jobs[id]; ok {
		if j.Status == "canceled" && status != "canceled" {
			return
		}
		j.Status = status
		j.VideoFile = videoFile
		j.Error = errMsg
		j.FinishedAt = time.Now().Format("15:04:05")
	}
}

func buildFullVideoPrompt(req VideoGenRequest, projectDir string, hasVoiceover bool) string {
	format := req.Format
	if format == "" {
		format = "9:16"
	}
	dur := req.Duration
	if dur == "" {
		dur = "45-60s"
	}
	style := req.VisualStyle
	if style == "" {
		style = "AI recommendation"
	}
	theme := req.Theme
	if theme == "" {
		theme = "AI recommendation"
	}
	voice, model := config.DefaultVoiceModel(req.Voice, req.Model)
	direction := strings.TrimSpace(req.VoiceStyle)
	if direction == "" && voice == config.ReelVoice {
		direction = config.ReelStyle
	}
	var b strings.Builder
	b.WriteString("AUTO MODE (skip pre-flight questions and script approval, execute end-to-end now).\n")
	fmt.Fprintf(&b, "Use the khmer-reel-video-studio skill in this project directory (%s).\n", projectDir)
	b.WriteString("Choose the animation and kit by subject when AI recommendation is selected. Explain the choice in the final summary.\n")
	if hasVoiceover {
		b.WriteString("public/audio/voiceover.mp3 (and assets/captions.srt if present) are ALREADY staged cleanly — use Voiceover-to-Video Mode (skip TTS).\n")
	} else {
		b.WriteString(fmt.Sprintf("Generate a clean dry voiceover via http://127.0.0.1:8787/api/generate using model=%q, voice=%q, style=%q, speed=1, enableSfx=false. Keep performance directions out of the spoken script and captions.\n", model, voice, direction))
	}
	if t := strings.TrimSpace(req.Topic); t != "" {
		b.WriteString("Topic: " + t + "\n")
	}
	if strings.TrimSpace(req.Script) != "" {
		b.WriteString("Script is saved in assets/script.txt — use it directly (clean TTS hygiene).\n")
	}
	b.WriteString(fmt.Sprintf("Video Format: %s @ 30fps (Fast Reels Mode, --concurrency=6) | Target Length: %s | Visual Style: %s | Visual Kit: %s\n", format, dur, style, theme))
	b.WriteString("Keep folder structure spotless: final deliverables ONLY inside output/ (.mp4, thumbnail.png, captions.srt, post.txt), source code in src/ (components/ + scenes/), static media in public/, Go helpers in scripts/, delete temp previews after verifying.\n")
	return b.String()
}

func copyFileSimple(src, dst string) error {
	in, err := os.Open(src)
	if err != nil {
		return err
	}
	defer in.Close()
	out, err := os.Create(dst)
	if err != nil {
		return err
	}
	defer out.Close()
	if _, err := io.Copy(out, in); err != nil {
		return err
	}
	return out.Close()
}
