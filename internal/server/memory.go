package server

import (
	"crypto/rand"
	"encoding/hex"
	"encoding/json"
	"os"
	"strings"
	"sync"
	"time"
)

type LearnedRule struct {
	ID        string `json:"id"`
	Category  string `json:"category"` // "style" | "pacing" | "pronunciation"
	Rule      string `json:"rule"`
	Enabled   bool   `json:"enabled"`
	Source    string `json:"source"` // "agent" | "user"
	CreatedAt string `json:"createdAt"`
}

type PronunciationFix struct {
	ID      string `json:"id"`
	Find    string `json:"find"`
	Replace string `json:"replace"`
	Enabled bool   `json:"enabled"`
}

type GenerationRun struct {
	ID          string  `json:"id"`
	BaseName    string  `json:"baseName"`
	Voice       string  `json:"voice"`
	Model       string  `json:"model"`
	Speed       float64 `json:"speed"`
	Style       string  `json:"style"`
	Script      string  `json:"script"`
	DurationSec float64 `json:"durationSec"`
	Rating      string  `json:"rating,omitempty"`   // "" | "good" | "bad"
	Feedback    string  `json:"feedback,omitempty"` // user note
	LearnedNote string  `json:"learnedNote,omitempty"`
	CreatedAt   string  `json:"createdAt"`
}

type AgentMemoryData struct {
	AutoApply         bool               `json:"autoApply"`
	PreferredVoice    string             `json:"preferredVoice,omitempty"`
	PreferredSpeed    float64            `json:"preferredSpeed,omitempty"`
	LearnedRules      []LearnedRule      `json:"learnedRules"`
	PronunciationFix  []PronunciationFix `json:"pronunciationFixes"`
	Runs              []GenerationRun    `json:"runs"`
	TotalLearnedCount int                `json:"totalLearnedCount"`
}

type MemoryStore struct {
	mu   sync.RWMutex
	path string
	data AgentMemoryData
}

func newMemoryStore(path string) *MemoryStore {
	ms := &MemoryStore{
		path: path,
		data: AgentMemoryData{
			AutoApply: true,
			LearnedRules: []LearnedRule{
				{
					ID:        "seed-1",
					Category:  "pronunciation",
					Rule:      "Pronounce English Git commands clearly with a brief natural pause before each command.",
					Enabled:   true,
					Source:    "seed",
					CreatedAt: time.Now().Format("2006-01-02 15:04"),
				},
			},
			PronunciationFix: []PronunciationFix{
				{ID: "p-1", Find: "->", Replace: ", ", Enabled: true},
				{ID: "p-2", Find: "git push --force", Replace: "git push force", Enabled: true},
				{ID: "p-3", Find: ".gitignore", Replace: "gitignore", Enabled: true},
				{ID: "p-4", Find: ".env", Replace: "env", Enabled: true},
				{ID: "p-5", Find: "node_modules", Replace: "node modules", Enabled: true},
				{ID: "p-6", Find: "Approve & Merge", Replace: "Approve និង Merge", Enabled: true},
				{ID: "p-7", Find: "Pull Request (PR)", Replace: "Pull Request ឬ PR", Enabled: true},
				{ID: "p-8", Find: "feat/login", Replace: "feat login", Enabled: true},
				{ID: "p-9", Find: "_", Replace: " ", Enabled: true},
			},
			Runs: []GenerationRun{},
		},
	}

	if raw, err := os.ReadFile(path); err == nil && len(raw) > 0 {
		var loaded AgentMemoryData
		if err := json.Unmarshal(raw, &loaded); err == nil {
			ms.data = loaded
		}
	} else {
		_ = ms.saveLocked()
	}
	return ms
}

func (ms *MemoryStore) Snapshot() AgentMemoryData {
	ms.mu.RLock()
	defer ms.mu.RUnlock()

	out := ms.data
	out.LearnedRules = append([]LearnedRule(nil), ms.data.LearnedRules...)
	out.PronunciationFix = append([]PronunciationFix(nil), ms.data.PronunciationFix...)
	out.Runs = append([]GenerationRun(nil), ms.data.Runs...)
	return out
}

func (ms *MemoryStore) SetAutoApply(enabled bool) error {
	ms.mu.Lock()
	defer ms.mu.Unlock()
	ms.data.AutoApply = enabled
	return ms.saveLocked()
}

func (ms *MemoryStore) RecordRun(run GenerationRun) (GenerationRun, error) {
	ms.mu.Lock()
	defer ms.mu.Unlock()

	if run.ID == "" {
		run.ID = shortID()
	}
	if run.CreatedAt == "" {
		run.CreatedAt = time.Now().Format("2006-01-02 15:04")
	}
	ms.data.Runs = append([]GenerationRun{run}, ms.data.Runs...)
	if len(ms.data.Runs) > 50 {
		ms.data.Runs = ms.data.Runs[:50]
	}
	return run, ms.saveLocked()
}

func (ms *MemoryStore) FindRunByBaseName(baseName string) (GenerationRun, bool) {
	ms.mu.RLock()
	defer ms.mu.RUnlock()
	for _, r := range ms.data.Runs {
		if r.BaseName == baseName {
			return r, true
		}
	}
	return GenerationRun{}, false
}

func (ms *MemoryStore) SaveFeedback(baseName, rating, feedback, learnedNote string) error {
	ms.mu.Lock()
	defer ms.mu.Unlock()

	found := false
	for i := range ms.data.Runs {
		if ms.data.Runs[i].BaseName == baseName {
			ms.data.Runs[i].Rating = rating
			ms.data.Runs[i].Feedback = feedback
			if learnedNote != "" {
				ms.data.Runs[i].LearnedNote = learnedNote
			}
			if rating == "good" {
				ms.data.PreferredVoice = ms.data.Runs[i].Voice
				ms.data.PreferredSpeed = ms.data.Runs[i].Speed
			}
			found = true
			break
		}
	}
	if !found {
		ms.data.Runs = append([]GenerationRun{{
			ID:          shortID(),
			BaseName:    baseName,
			Rating:      rating,
			Feedback:    feedback,
			LearnedNote: learnedNote,
			CreatedAt:   time.Now().Format("2006-01-02 15:04"),
		}}, ms.data.Runs...)
	}
	return ms.saveLocked()
}

func (ms *MemoryStore) AddRules(rules []LearnedRule, fixes []PronunciationFix) (int, error) {
	ms.mu.Lock()
	defer ms.mu.Unlock()

	added := 0
	for _, r := range rules {
		text := strings.TrimSpace(r.Rule)
		if text == "" {
			continue
		}
		dup := false
		for _, existing := range ms.data.LearnedRules {
			if strings.EqualFold(strings.TrimSpace(existing.Rule), text) {
				dup = true
				break
			}
		}
		if dup {
			continue
		}
		if r.ID == "" {
			r.ID = shortID()
		}
		if r.Category == "" {
			r.Category = "style"
		}
		if r.Source == "" {
			r.Source = "agent"
		}
		r.Rule = text
		r.Enabled = true
		r.CreatedAt = time.Now().Format("2006-01-02 15:04")
		ms.data.LearnedRules = append([]LearnedRule{r}, ms.data.LearnedRules...)
		added++
	}

	for _, f := range fixes {
		find := strings.TrimSpace(f.Find)
		rep := strings.TrimSpace(f.Replace)
		if find == "" || rep == "" || find == rep {
			continue
		}
		dup := false
		for i := range ms.data.PronunciationFix {
			if ms.data.PronunciationFix[i].Find == find {
				ms.data.PronunciationFix[i].Replace = rep
				ms.data.PronunciationFix[i].Enabled = true
				dup = true
				break
			}
		}
		if !dup {
			ms.data.PronunciationFix = append([]PronunciationFix{{
				ID:      shortID(),
				Find:    find,
				Replace: rep,
				Enabled: true,
			}}, ms.data.PronunciationFix...)
			added++
		}
	}

	if added > 0 {
		ms.data.TotalLearnedCount += added
	}
	return added, ms.saveLocked()
}

func (ms *MemoryStore) ToggleRule(id string, enabled bool) bool {
	ms.mu.Lock()
	defer ms.mu.Unlock()
	for i := range ms.data.LearnedRules {
		if ms.data.LearnedRules[i].ID == id {
			ms.data.LearnedRules[i].Enabled = enabled
			_ = ms.saveLocked()
			return true
		}
	}
	return false
}

func (ms *MemoryStore) DeleteRule(id string) bool {
	ms.mu.Lock()
	defer ms.mu.Unlock()
	for i := range ms.data.LearnedRules {
		if ms.data.LearnedRules[i].ID == id {
			ms.data.LearnedRules = append(ms.data.LearnedRules[:i], ms.data.LearnedRules[i+1:]...)
			_ = ms.saveLocked()
			return true
		}
	}
	return false
}

// ApplyToPrompt injects active learned rules & pronunciation fixes when AutoApply is enabled.
func (ms *MemoryStore) ApplyToPrompt(style, text string) (string, string) {
	ms.mu.RLock()
	defer ms.mu.RUnlock()

	if !ms.data.AutoApply {
		return style, text
	}

	for _, fix := range ms.data.PronunciationFix {
		if fix.Enabled && fix.Find != "" {
			text = strings.ReplaceAll(text, fix.Find, fix.Replace)
		}
	}

	var activeRules []string
	for _, r := range ms.data.LearnedRules {
		if r.Enabled && strings.TrimSpace(r.Rule) != "" {
			activeRules = append(activeRules, r.Rule)
		}
	}
	if len(activeRules) > 0 {
		suffix := " Additional learned guidance: " + strings.Join(activeRules, " ")
		if strings.TrimSpace(style) == "" {
			style = strings.TrimSpace(suffix)
		} else if !strings.Contains(style, "Additional learned guidance:") {
			style = strings.TrimSpace(style) + suffix
		}
	}

	return style, text
}

func (ms *MemoryStore) saveLocked() error {
	raw, err := json.MarshalIndent(ms.data, "", "  ")
	if err != nil {
		return err
	}
	tmp := ms.path + ".tmp"
	if err := os.WriteFile(tmp, raw, 0o600); err != nil {
		return err
	}
	return os.Rename(tmp, ms.path)
}

func shortID() string {
	b := make([]byte, 4)
	_, _ = rand.Read(b)
	return hex.EncodeToString(b)
}
