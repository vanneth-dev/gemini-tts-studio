package memory

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"gemini-tts-studio/go/internal/config"
	"os"
	"os/exec"
	"strings"
)

type LearnResult struct {
	Summary            string             `json:"summary"`
	NewRules           []LearnedRule      `json:"newRules"`
	PronunciationFixes []PronunciationFix `json:"pronunciationFixes"`
	ImprovedStyle      string             `json:"improvedStyle"`
	SuggestedSpeed     float64            `json:"suggestedSpeed,omitempty"`
	AgentUsed          string             `json:"agentUsed,omitempty"`
}

type ImproveResult struct {
	ImprovedStyle  string   `json:"improvedStyle"`
	ImprovedScript string   `json:"improvedScript"`
	ChangesSummary []string `json:"changesSummary"`
	AgentUsed      string   `json:"agentUsed,omitempty"`
}

func (h *Handler) ResolveLocalAgentQueue(requested string) ([]config.LocalAgent, error) {
	agents := config.DetectLocalAgents()
	if len(agents) == 0 {
		return nil, errors.New("no local AI agents found (install agy, codex, claude, gemini, or ollama)")
	}

	req := strings.ToLower(strings.TrimSpace(requested))
	if req == "" || req == "auto" {
		if def := strings.ToLower(strings.TrimSpace(h.cfg.DefaultLocalAgent)); def != "" && def != "auto" {
			var ordered []config.LocalAgent
			for _, a := range agents {
				if a.ID == def {
					ordered = append(ordered, a)
				}
			}
			for _, a := range agents {
				if a.ID != def {
					ordered = append(ordered, a)
				}
			}
			if len(ordered) > 0 {
				return ordered, nil
			}
		}
		return agents, nil
	}

	for _, a := range agents {
		if a.ID == req {
			return []config.LocalAgent{a}, nil
		}
	}
	return nil, fmt.Errorf("local AI agent %q is not installed on this machine", requested)
}

func (h *Handler) callLocalAgentJSON(ctx context.Context, requestedAgent, prompt string) (string, string, error) {
	queue, err := h.ResolveLocalAgentQueue(requestedAgent)
	if err != nil {
		return "", "", err
	}

	var errs []string
	for _, agent := range queue {
		raw, runErr := runLocalAgentCLI(ctx, agent, prompt)
		if runErr != nil {
			errs = append(errs, fmt.Sprintf("%s: %v", agent.ID, runErr))
			continue
		}
		jsonStr, parseErr := extractJSONObject(raw)
		if parseErr != nil {
			errs = append(errs, fmt.Sprintf("%s: %v", agent.ID, parseErr))
			continue
		}
		return jsonStr, agent.ID, nil
	}

	return "", "", errors.New("local AI agent failed: " + strings.Join(errs, " | "))
}

func runLocalAgentCLI(ctx context.Context, agent config.LocalAgent, prompt string) (string, error) {
	switch agent.ID {
	case "agy":
		cmd := exec.CommandContext(ctx, agent.Path,
			"--disable-slash-commands",
			"--effort", "low",
			"--output-format", "text",
			"-p", prompt,
		)
		var stdout, stderr bytes.Buffer
		cmd.Stdout = &stdout
		cmd.Stderr = &stderr
		if err := cmd.Run(); err != nil {
			msg := strings.TrimSpace(stderr.String())
			if msg == "" {
				msg = strings.TrimSpace(stdout.String())
			}
			return "", fmt.Errorf("%v (%s)", err, truncateSnippet(msg, 240))
		}
		out := strings.TrimSpace(stdout.String())
		if out == "" {
			return "", errors.New("empty response")
		}
		return out, nil

	case "codex":
		tmpFile, err := os.CreateTemp("", "tts-codex-*.txt")
		if err != nil {
			return "", err
		}
		tmpPath := tmpFile.Name()
		tmpFile.Close()
		defer os.Remove(tmpPath)

		cmd := exec.CommandContext(ctx, agent.Path,
			"exec",
			"--ephemeral",
			"--skip-git-repo-check",
			"--sandbox", "read-only",
			"-o", tmpPath,
			"-",
		)
		cmd.Stdin = strings.NewReader(prompt)
		var stdout, stderr bytes.Buffer
		cmd.Stdout = &stdout
		cmd.Stderr = &stderr
		if err := cmd.Run(); err != nil {
			msg := strings.TrimSpace(stderr.String())
			if msg == "" {
				msg = strings.TrimSpace(stdout.String())
			}
			return "", fmt.Errorf("%v (%s)", err, truncateSnippet(msg, 240))
		}
		data, err := os.ReadFile(tmpPath)
		if err != nil {
			return "", err
		}
		out := strings.TrimSpace(string(data))
		if out == "" {
			out = strings.TrimSpace(stdout.String())
		}
		if out == "" {
			return "", errors.New("empty response")
		}
		return out, nil

	case "claude":
		cmd := exec.CommandContext(ctx, agent.Path,
			"-p",
			"--output-format", "text",
		)
		cmd.Stdin = strings.NewReader(prompt)
		var stdout, stderr bytes.Buffer
		cmd.Stdout = &stdout
		cmd.Stderr = &stderr
		if err := cmd.Run(); err != nil {
			msg := strings.TrimSpace(stderr.String())
			if msg == "" {
				msg = strings.TrimSpace(stdout.String())
			}
			return "", fmt.Errorf("%v (%s)", err, truncateSnippet(msg, 240))
		}
		out := strings.TrimSpace(stdout.String())
		if out == "" {
			return "", errors.New("empty response")
		}
		return out, nil

	case "gemini":
		cmd := exec.CommandContext(ctx, agent.Path, "-p", prompt)
		var stdout, stderr bytes.Buffer
		cmd.Stdout = &stdout
		cmd.Stderr = &stderr
		if err := cmd.Run(); err != nil {
			msg := strings.TrimSpace(stderr.String())
			if msg == "" {
				msg = strings.TrimSpace(stdout.String())
			}
			return "", fmt.Errorf("%v (%s)", err, truncateSnippet(msg, 240))
		}
		out := strings.TrimSpace(stdout.String())
		if out == "" {
			return "", errors.New("empty response")
		}
		return out, nil

	case "ollama":
		model := strings.TrimSpace(os.Getenv("TTS_OLLAMA_MODEL"))
		if model == "" {
			if listOut, err := exec.CommandContext(ctx, agent.Path, "list").Output(); err == nil {
				lines := strings.Split(strings.TrimSpace(string(listOut)), "\n")
				if len(lines) >= 2 {
					fields := strings.Fields(lines[1])
					if len(fields) > 0 {
						model = fields[0]
					}
				}
			}
		}
		if model == "" {
			return "", errors.New("no Ollama model installed (set TTS_OLLAMA_MODEL or run ollama pull)")
		}
		cmd := exec.CommandContext(ctx, agent.Path, "run", model)
		cmd.Stdin = strings.NewReader(prompt)
		var stdout, stderr bytes.Buffer
		cmd.Stdout = &stdout
		cmd.Stderr = &stderr
		if err := cmd.Run(); err != nil {
			msg := strings.TrimSpace(stderr.String())
			return "", fmt.Errorf("%v (%s)", err, truncateSnippet(msg, 240))
		}
		out := strings.TrimSpace(stdout.String())
		if out == "" {
			return "", errors.New("empty response")
		}
		return out, nil

	default:
		return "", fmt.Errorf("unsupported local agent %q", agent.ID)
	}
}

func extractJSONObject(raw string) (string, error) {
	s := strings.TrimSpace(raw)
	if s == "" {
		return "", errors.New("empty agent output")
	}

	// Fast path: already valid JSON object
	if strings.HasPrefix(s, "{") && json.Valid([]byte(s)) {
		return s, nil
	}

	// Strip ```json ... ``` or ``` ... ``` fences if present
	if idx := strings.Index(s, "```"); idx != -1 {
		rest := s[idx+3:]
		if nl := strings.IndexByte(rest, '\n'); nl != -1 {
			rest = rest[nl+1:]
		}
		if end := strings.Index(rest, "```"); end != -1 {
			candidate := strings.TrimSpace(rest[:end])
			if strings.HasPrefix(candidate, "{") && json.Valid([]byte(candidate)) {
				return candidate, nil
			}
		}
	}

	// Scan for balanced outermost JSON object
	start := strings.IndexByte(s, '{')
	if start == -1 {
		return "", fmt.Errorf("response is not JSON: %s", truncateSnippet(s, 180))
	}
	depth := 0
	inString := false
	escaped := false
	for i := start; i < len(s); i++ {
		ch := s[i]
		if inString {
			if escaped {
				escaped = false
				continue
			}
			if ch == '\\' {
				escaped = true
				continue
			}
			if ch == '"' {
				inString = false
			}
			continue
		}
		switch ch {
		case '"':
			inString = true
		case '{':
			depth++
		case '}':
			depth--
			if depth == 0 {
				candidate := strings.TrimSpace(s[start : i+1])
				if json.Valid([]byte(candidate)) {
					return candidate, nil
				}
			}
		}
	}
	return "", fmt.Errorf("could not extract valid JSON: %s", truncateSnippet(s, 180))
}

func truncateSnippet(s string, max int) string {
	s = strings.Join(strings.Fields(s), " ")
	if len(s) <= max {
		return s
	}
	return s[:max] + "..."
}

func (h *Handler) runSelfLearningAgent(ctx context.Context, agentID string, run GenerationRun, rating, feedback string, mem AgentMemoryData) (LearnResult, error) {
	var existingRules []string
	for _, r := range mem.LearnedRules {
		existingRules = append(existingRules, "- ["+r.Category+"] "+r.Rule)
	}

	prompt := fmt.Sprintf(`You are a self-improving AI Voiceover Optimization Agent for Gemini TTS (Khmer + English tech tutorials).
Do NOT run any shell commands or edit any files. Answer directly from the text below.
The user just rated a generated voiceover and gave feedback. Analyze what worked or failed and distill concrete, reusable rules so future voiceovers automatically sound better.

Current Voiceover Metadata:
- Voice: %s
- Speed: %.2fx
- Rating: %s
- User Feedback: %q
- Style Prompt Used: %q

Already Learned Rules (do not duplicate these):
%s

Return ONLY valid JSON (no markdown fences, no commentary) with this exact schema:
{
  "summary": "1-sentence summary of what the agent learned",
  "newRules": [
    {"category": "style|pacing|pronunciation", "rule": "concise actionable instruction for Gemini TTS"}
  ],
  "pronunciationFixes": [
    {"find": "awkward token if any", "replace": "spoken-friendly replacement"}
  ],
  "improvedStyle": "an upgraded version of the Style Prompt incorporating the user's feedback",
  "suggestedSpeed": 1.0
}

Keep newRules to 1-3 crisp, high-signal rules. Leave pronunciationFixes empty [] if none apply.`,
		run.Voice, run.Speed, rating, feedback, run.Style, strings.Join(existingRules, "\n"))

	raw, used, err := h.callLocalAgentJSON(ctx, agentID, prompt)
	if err != nil {
		return LearnResult{}, err
	}
	var res LearnResult
	if err := json.Unmarshal([]byte(raw), &res); err != nil {
		return LearnResult{}, fmt.Errorf("invalid agent JSON from %s: %w", used, err)
	}
	res.AgentUsed = used
	return res, nil
}

func (h *Handler) runAutoImproveAgent(ctx context.Context, agentID, style, script string, mem AgentMemoryData) (ImproveResult, error) {
	var activeRules []string
	for _, r := range mem.LearnedRules {
		if r.Enabled {
			activeRules = append(activeRules, "- ["+r.Category+"] "+r.Rule)
		}
	}
	var fixes []string
	for _, f := range mem.PronunciationFix {
		if f.Enabled {
			fixes = append(fixes, fmt.Sprintf("- %q -> %q", f.Find, f.Replace))
		}
	}

	prompt := fmt.Sprintf(`You are an AI Voiceover Coach Agent specializing in 90-100%% native, authentic Cambodian Phnom Penh spoken Khmer + English tech scripts.
Do NOT run any shell commands or read/edit any files. Answer directly from the text below.
Rewrite any stiff, robotic, or direct English-to-Khmer translated phrasing into natural everyday spoken Phnom Penh Khmer (using authentic spoken flow, natural particles like ហ្មង/អ៊ីចឹង/ណា/ហ្នឹង/សិន, and clear short breathable phrases) so it sounds 100%% like a real Cambodian human talking—never an AI reading a translation.
Also apply the user's learned rules and pronunciation fixes, remove awkward symbols/timestamps, and expand short tech acronyms only when helpful while keeping the user's exact meaning and humor.

Active Learned Rules:
%s

Pronunciation Replacements:
%s

Current Style Prompt:
%q

Current Script:
%q

Return ONLY valid JSON (no markdown fences, no commentary) with this exact schema:
{
  "improvedStyle": "polished style prompt",
  "improvedScript": "polished Khmer/English script ready for Gemini TTS",
  "changesSummary": ["short bullet 1", "short bullet 2"]
}`,
		strings.Join(activeRules, "\n"), strings.Join(fixes, "\n"), style, script)

	raw, used, err := h.callLocalAgentJSON(ctx, agentID, prompt)
	if err != nil {
		return ImproveResult{}, err
	}
	var res ImproveResult
	if err := json.Unmarshal([]byte(raw), &res); err != nil {
		return ImproveResult{}, fmt.Errorf("invalid agent JSON from %s: %w", used, err)
	}
	res.AgentUsed = used
	return res, nil
}

func ResolveLocalAgentQueue(cfg config.AppConfig, requested string) ([]config.LocalAgent, error) {
	h := &Handler{cfg: cfg}
	return h.ResolveLocalAgentQueue(requested)
}
