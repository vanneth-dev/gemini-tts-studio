package main

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net/http"
	"strings"
)

type LearnResult struct {
	Summary            string             `json:"summary"`
	NewRules           []LearnedRule      `json:"newRules"`
	PronunciationFixes []PronunciationFix `json:"pronunciationFixes"`
	ImprovedStyle      string             `json:"improvedStyle"`
	SuggestedSpeed     float64            `json:"suggestedSpeed,omitempty"`
}

type ImproveResult struct {
	ImprovedStyle  string   `json:"improvedStyle"`
	ImprovedScript string   `json:"improvedScript"`
	ChangesSummary []string `json:"changesSummary"`
}

func (s *Server) callAgentJSON(ctx context.Context, prompt string, keys []string) (string, error) {
	reqBody := map[string]any{
		"contents": []map[string]any{
			{"parts": []map[string]any{{"text": prompt}}},
		},
		"generationConfig": map[string]any{
			"temperature":      0.3,
			"responseMimeType": "application/json",
		},
	}
	bodyBytes, err := json.Marshal(reqBody)
	if err != nil {
		return "", err
	}

	var lastErr error
	for _, model := range s.cfg.AgentModels {
		for _, key := range keys {
			url := fmt.Sprintf("%s/%s:generateContent?key=%s", s.cfg.GeminiBaseURL, model, key)
			req, err := http.NewRequestWithContext(ctx, http.MethodPost, url, bytes.NewReader(bodyBytes))
			if err != nil {
				return "", err
			}
			req.Header.Set("Content-Type", "application/json")

			resp, err := s.httpClient.Do(req)
			if err != nil {
				lastErr = err
				continue
			}
			respBytes, readErr := io.ReadAll(resp.Body)
			resp.Body.Close()
			if readErr != nil {
				lastErr = readErr
				continue
			}
			if resp.StatusCode != http.StatusOK {
				lastErr = errors.New(extractAPIError(respBytes, resp.StatusCode))
				if resp.StatusCode == http.StatusTooManyRequests || resp.StatusCode == http.StatusForbidden {
					continue
				}
				return "", lastErr
			}

			var parsed struct {
				Candidates []struct {
					Content struct {
						Parts []struct {
							Text string `json:"text"`
						} `json:"parts"`
					} `json:"content"`
				} `json:"candidates"`
			}
			if err := json.Unmarshal(respBytes, &parsed); err != nil {
				return "", err
			}
			for _, c := range parsed.Candidates {
				for _, p := range c.Content.Parts {
					if strings.TrimSpace(p.Text) != "" {
						return strings.TrimSpace(p.Text), nil
					}
				}
			}
			lastErr = errors.New("agent returned empty response")
		}
	}
	if lastErr == nil {
		lastErr = errors.New("agent call failed")
	}
	return "", lastErr
}

func (s *Server) runSelfLearningAgent(ctx context.Context, run GenerationRun, rating, feedback string, mem AgentMemoryData, keys []string) (LearnResult, error) {
	var existingRules []string
	for _, r := range mem.LearnedRules {
		existingRules = append(existingRules, "- ["+r.Category+"] "+r.Rule)
	}

	prompt := fmt.Sprintf(`You are a self-improving AI Voiceover Optimization Agent for Gemini TTS (Khmer + English tech tutorials).
The user just rated a generated voiceover and gave feedback. Analyze what worked or failed and distill concrete, reusable rules so future voiceovers automatically sound better.

Current Voiceover Metadata:
- Voice: %s
- Speed: %.2fx
- Rating: %s
- User Feedback: %q
- Style Prompt Used: %q

Already Learned Rules (do not duplicate these):
%s

Return ONLY valid JSON with this exact schema:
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

	raw, err := s.callAgentJSON(ctx, prompt, keys)
	if err != nil {
		return LearnResult{}, err
	}
	var res LearnResult
	if err := json.Unmarshal([]byte(raw), &res); err != nil {
		return LearnResult{}, fmt.Errorf("invalid agent JSON: %w", err)
	}
	return res, nil
}

func (s *Server) runAutoImproveAgent(ctx context.Context, style, script string, mem AgentMemoryData, keys []string) (ImproveResult, error) {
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

	prompt := fmt.Sprintf(`You are an AI Voiceover Coach Agent for Gemini TTS specializing in natural Cambodian Khmer + English tech scripts.
Apply the user's learned rules and pronunciation fixes to polish the Style Prompt and Script BEFORE audio generation.
Keep the user's exact meaning, humor, and Khmer voice—only improve TTS speakability (remove awkward symbols/timestamps, smooth punctuation for natural pauses, fix hard-to-pronounce tokens, and refine the style prompt).

Active Learned Rules:
%s

Pronunciation Replacements:
%s

Current Style Prompt:
%q

Current Script:
%q

Return ONLY valid JSON with this exact schema:
{
  "improvedStyle": "polished style prompt",
  "improvedScript": "polished Khmer/English script ready for Gemini TTS",
  "changesSummary": ["short bullet 1", "short bullet 2"]
}`,
		strings.Join(activeRules, "\n"), strings.Join(fixes, "\n"), style, script)

	raw, err := s.callAgentJSON(ctx, prompt, keys)
	if err != nil {
		return ImproveResult{}, err
	}
	var res ImproveResult
	if err := json.Unmarshal([]byte(raw), &res); err != nil {
		return ImproveResult{}, fmt.Errorf("invalid agent JSON: %w", err)
	}
	return res, nil
}
