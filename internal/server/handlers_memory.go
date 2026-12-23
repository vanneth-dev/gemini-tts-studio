package server

import (
	"encoding/json"
	"io"
	"net/http"
	"strings"
)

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
		Rating   string  `json:"rating"`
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
