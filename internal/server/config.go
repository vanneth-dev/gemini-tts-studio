package server

import (
	"bufio"
	"os"
	"os/exec"
	"path/filepath"
	"runtime"
	"strings"
)

// AppConfig centralizes all endpoints, models, voices, presets, and runtime settings.
type AppConfig struct {
	StudioRoot        string
	Host              string
	Port              string
	OutputDir         string
	VideoOutputDir    string
	MemoryPath        string
	DBPath            string
	GeminiBaseURL     string
	APIKeys           []string
	LocalAgents       []LocalAgent
	DefaultLocalAgent string
	Models            []OptionItem
	Voices            []OptionItem
	StylePresets      []StylePreset
	Facebook          FacebookConfig
	YouTube           YouTubeConfig
	TelegramAPIBase   string
	TikTokAPIBase     string
}

// FacebookConfig centralizes Meta Graph API base URL, version, App OAuth, and Page credentials from .env.
type FacebookConfig struct {
	GraphBaseURL    string
	GraphAPIVersion string
	AppID           string
	AppSecret       string
	UserAccessToken string
	PageID          string
	PageAccessToken string
}

// YouTubeConfig centralizes YouTube Data API v3 base URL and OAuth credentials from .env.
type YouTubeConfig struct {
	APIBaseURL    string
	OAuthTokenURL string
	ClientID      string
	ClientSecret  string
	RefreshToken  string
}

type LocalAgent struct {
	ID          string `json:"id"`
	Label       string `json:"label"`
	Path        string `json:"path"`
	Description string `json:"description,omitempty"`
}

type OptionItem struct {
	ID          string `json:"id"`
	Label       string `json:"label"`
	Description string `json:"description,omitempty"`
}

type StylePreset struct {
	ID     string `json:"id"`
	Name   string `json:"name"`
	Prompt string `json:"prompt"`
	Engine string `json:"engine,omitempty"`
}

func loadConfig() AppConfig {
	loadDotEnv(".env")

	host := strings.TrimSpace(os.Getenv("TTS_HOST"))
	if host == "" {
		host = "127.0.0.1"
	}

	port := strings.TrimSpace(os.Getenv("TTS_PORT"))
	if port == "" {
		port = "8787"
	}

	root := studioPath(".", os.Getenv("TTS_STUDIO_ROOT"), ".")
	outDir := studioPath(root, os.Getenv("TTS_OUTPUT_DIR"), "studio/audio")
	videoDir := studioPath(root, os.Getenv("TTS_VIDEO_DIR"), "studio/projects")
	memPath := studioPath(root, os.Getenv("TTS_MEMORY_PATH"), "memory.json")
	dbPath := studioPath(root, os.Getenv("STUDIO_DB_PATH"), "studio/studio.db")

	var keys []string
	for _, envName := range []string{"GEMINI_API_KEY", "GEMINI_API_KEY_2", "GEMINI_API_KEY_3"} {
		if k := strings.TrimSpace(os.Getenv(envName)); k != "" {
			keys = append(keys, k)
		}
	}

	localAgents := detectLocalAgents()
	defaultAgent := strings.TrimSpace(os.Getenv("TTS_LOCAL_AGENT"))
	if defaultAgent == "" && len(localAgents) > 0 {
		defaultAgent = localAgents[0].ID
	}

	fbBaseURL := strings.TrimRight(strings.TrimSpace(os.Getenv("FACEBOOK_GRAPH_BASE_URL")), "/")
	if fbBaseURL == "" {
		fbBaseURL = "https://graph.facebook.com"
	}
	fbAPIVersion := strings.TrimSpace(os.Getenv("FACEBOOK_GRAPH_API_VERSION"))
	if fbAPIVersion == "" {
		fbAPIVersion = "v26.0"
	}

	ytBaseURL := strings.TrimRight(strings.TrimSpace(os.Getenv("YOUTUBE_API_BASE_URL")), "/")
	if ytBaseURL == "" {
		ytBaseURL = "https://www.googleapis.com"
	}
	ytOAuthURL := strings.TrimSpace(os.Getenv("YOUTUBE_OAUTH_TOKEN_URL"))
	if ytOAuthURL == "" {
		ytOAuthURL = "https://oauth2.googleapis.com/token"
	}

	return AppConfig{
		StudioRoot:        root,
		Host:              host,
		Port:              port,
		OutputDir:         outDir,
		VideoOutputDir:    videoDir,
		MemoryPath:        memPath,
		DBPath:            dbPath,
		GeminiBaseURL:     "https://generativelanguage.googleapis.com/v1beta/models",
		APIKeys:           keys,
		LocalAgents:       localAgents,
		DefaultLocalAgent: defaultAgent,
		Facebook: FacebookConfig{
			GraphBaseURL:    fbBaseURL,
			GraphAPIVersion: fbAPIVersion,
			AppID:           strings.TrimSpace(os.Getenv("FACEBOOK_APP_ID")),
			AppSecret:       strings.TrimSpace(os.Getenv("FACEBOOK_APP_SECRET")),
			UserAccessToken: strings.TrimSpace(os.Getenv("FACEBOOK_USER_ACCESS_TOKEN")),
			PageID:          strings.TrimSpace(os.Getenv("FACEBOOK_PAGE_ID")),
			PageAccessToken: strings.TrimSpace(os.Getenv("FACEBOOK_PAGE_ACCESS_TOKEN")),
		},
		YouTube: YouTubeConfig{
			APIBaseURL:    ytBaseURL,
			OAuthTokenURL: ytOAuthURL,
			ClientID:      strings.TrimSpace(os.Getenv("YOUTUBE_CLIENT_ID")),
			ClientSecret:  strings.TrimSpace(os.Getenv("YOUTUBE_CLIENT_SECRET")),
			RefreshToken:  strings.TrimSpace(os.Getenv("YOUTUBE_REFRESH_TOKEN")),
		},
		TelegramAPIBase: strings.TrimRight(strings.TrimSpace(os.Getenv("TELEGRAM_API_BASE_URL")), "/"),
		TikTokAPIBase:   strings.TrimRight(strings.TrimSpace(os.Getenv("TIKTOK_API_BASE_URL")), "/"),
		Models: []OptionItem{
			{ID: reelModel, Label: "Gemini 3.8 Flash TTS", Description: "Reel voice default"},
			{ID: "edge-neural-khmer", Label: "Native Khmer Neural TTS", Description: "100% native Cambodian Khmer, free, no API key"},
			{ID: "gemini-2.5-flash-preview-tts", Label: "Gemini 2.5 Flash TTS", Description: "Fast, free-tier friendly"},
			{ID: "gemini-2.5-pro-preview-tts", Label: "Gemini 2.5 Pro TTS", Description: "Highest quality (paid tier)"},
		},
		Voices: []OptionItem{
			{ID: "km-KH-PisethNeural", Label: "Piseth (Native Khmer Male)", Description: "100% native Cambodian male — clean, warm brother voice"},
			{ID: "km-KH-SreymomNeural", Label: "Sreymom (Native Khmer Female)", Description: "100% native Cambodian female — clean & clear"},
			{ID: "Charon", Label: "Charon (Gemini)", Description: "Deep, warm male"},
			{ID: "Orus", Label: "Orus (Gemini)", Description: "Firm, confident male"},
			{ID: "Puck", Label: "Puck (Gemini)", Description: "Upbeat, lively male"},
			{ID: "Kore", Label: "Kore (Gemini)", Description: "Clear, bright female"},
			{ID: "Fenrir", Label: "Fenrir (Gemini)", Description: "Excitable, energetic male"},
			{ID: "Aoede", Label: "Aoede (Gemini)", Description: "Breezy, friendly female"},
			{ID: "Zephyr", Label: "Zephyr (Gemini)", Description: "Crisp, clear female"},
			{ID: "Leda", Label: "Leda (Gemini)", Description: "Youthful, warm female"},
		},
		StylePresets: []StylePreset{
			{ID: "charon-first-take", Name: "Skill Default · Native Phnom Penh Brother (Charon)", Prompt: reelStyle, Engine: "gemini"},
			{
				ID:     "edge-clean-khmer",
				Name:   "Edge Native Khmer · Clean Natural Voice (Default)",
				Prompt: "Pure 100% native Cambodian Khmer neural voice — clean, natural, zero pitch or EQ distortion.",
				Engine: "edge",
			},
			{
				ID:     "khmer-brother-clean-human",
				Name:   "Gemini · Clean Real Human Brother (No Laugh)",
				Prompt: "100% real native Cambodian male in his late 20s speaking clean, natural modern Phnom Penh Khmer directly into a close studio mic—warm, calm older brother (\"Bro\") voice with authentic Khmer accent like Google/Gemini TTS, never robotic, never newsreader, no forced laughter. Relaxed natural breathing, subtle micro-pauses between thoughts, warm chest resonance, smooth natural cadence, and crystal-clear same-voice transitions into English terms.",
				Engine: "gemini",
			},
			{ID: "charon-no-laugh", Name: "Charon · Real Human Phnom Penh (no laughter)", Prompt: "Real native Cambodian male in his late 20s speaking modern everyday Phnom Penh Khmer directly into a close podcast mic, like a warm, grounded older brother chatting with a friend across a coffee table—never like a TV newsreader, radio announcer, or AI narrator. Non-tonal authentic Phnom Penh cadence with relaxed natural breathing, subtle micro-pauses between thoughts, natural speed shifts (lighter on setup phrases, slightly slower on key takeaways), and smooth same-voice transitions into English tech terms without breaking accent or chest resonance. Keep a genuine friendly warmth without laughing, never over-act, and never read stage directions aloud."},
			{ID: "khmer-real-human-story", Name: "Charon · Real Human Storytelling (Intimate Podcast)", Prompt: "Real native Cambodian male speaking natural modern Phnom Penh Khmer into a close studio mic, intimate podcast storytelling vibe—calm, reflective, genuinely human, zero announcer polish. Use soft natural inhales between thoughts, unhurried conversational rhythm, gentle pitch drops on Khmer sentence-final particles, and seamless same-voice blending into English terms. Warm, trustworthy finish with zero theatrical exaggeration."},
			{
				ID:     "khmer-phnom-penh-charon-funny",
				Name:   "Khmer Phnom Penh Comedy Bro (Expressive + Natural Chuckles)",
				Prompt: "100% native Cambodian male with an authentic modern Phnom Penh Khmer accent—sounding 90-100% like a real human older-brother senior developer (\"Bro\") joking and talking naturally with friends on Facebook Reels and TikTok, NEVER like an AI or translated script. Deliver with warm, lively human comedic energy, natural breathing, a cheeky playful smile in your voice, expressive teasing reactions on funny lines, and a crisp tiny beat right before punchlines. Add a short, soft, natural amused chuckle 2-3 times right after the funniest jokes or ridiculous analogies in the same voice (never laughing over words, never forced), then resume clearly. Keep every Khmer word 100% native non-tonal Cambodian pronunciation (never robotic) with smooth, crystal-clear transitions into English tech terms, playful mock-serious drama on warnings, and an energetic friendly Bro invite to Save and Follow.",
			},
			{
				ID:     "khmer-comedy-reels-max",
				Name:   "Khmer Comedy Reels MAX (Extra Funny & Expressive)",
				Prompt: "Cambodian male, authentic Phnom Penh Khmer accent—super funny, witty, high-energy Cambodian tech comedian and older brother (\"Bro\") teasing friends about coding disasters on TikTok and Facebook Reels. Use lively comedic storytelling, playful sarcasm, amused chuckling warmth on ridiculous examples, dramatic mock-panic on warnings, and crisp pauses right before punchlines so viewers laugh out loud while still hearing every Khmer and English tech word cleanly and naturally.",
			},
			{
				ID:     "khmer-phnom-penh-charon",
				Name:   "Khmer Phnom Penh Male (Charon — Clear & Natural)",
				Prompt: "Cambodian male, standard Khmer Phnom Penh accent, warm, confident, clear articulation, moderate speaking pace, natural Khmer-English transitions, brief pauses between items.",
			},
			{
				ID:     "khmer-dev-bro-reels",
				Name:   "Khmer Dev Bro (Punchy Reels + Funny)",
				Prompt: "Speak in a 100% natural, authentic modern Cambodian Khmer voice—like a charismatic, street-smart Phnom Penh senior developer (\"Bro\") explaining coding to friends on Facebook Reels and TikTok. Keep the voice crystal-clear, warm, and super relatable, never robotic or formal. Deliver the opening hook with bright, teasing energy and fast comedic rhythm. Throughout the tutorial, keep a crisp, upbeat medium-fast pace with a natural smile in your voice, playful vocal inflection, and a tiny comedic beat right before punchlines so jokes land cleanly without rushing. Pronounce English Git commands cleanly and smoothly with a brief micro-pause before each command so every step is effortless to follow, add confident mock-serious emphasis on warnings, and close with a warm, friendly Bro-style invite to Save and Follow.",
			},
			{
				ID:     "khmer-viral-creator",
				Name:   "Khmer Viral Tech Creator (Clear + Balanced)",
				Prompt: "Speak in a crystal-clear, warm, and authentic Cambodian Khmer voice—like a charismatic older-brother senior developer who makes coding easy and fun to watch on Facebook Reels and TikTok. Open with a punchy, high-energy hook that immediately grabs attention. Keep pronunciation super crisp and clean throughout, with an upbeat, steady medium-fast pace and a natural smile in your voice. Add light, playful comedic delivery and a brief half-second beat right before punchlines so the jokes land cleanly without rushing. Pronounce English Git and tech commands clearly and smoothly with tiny pauses before key steps so viewers follow effortlessly from start to finish, and end with a warm, friendly invitation to Save and Follow.",
			},
			{
				ID:     "khmer-funny-bro",
				Name:   "Khmer Funny Senior Dev (Extra Playful)",
				Prompt: "Speak in a 100% natural, authentic Cambodian Khmer accent—like a hilarious, friendly senior developer or older brother teasing junior devs while teaching. Use lively, expressive conversational Khmer intonation with natural comedic pauses right before punchlines, playful exaggeration on the funny parts, and clear, smooth pronunciation of English tech terms so it sounds like a real Cambodian tech creator on Facebook Reels.",
			},
			{
				ID:     "khmer-mentor",
				Name:   "Khmer Tech Mentor (Clear & Fast)",
				Prompt: "Speak in a clear, energetic, and friendly Khmer tech-mentor voice tailored to fit a fast-paced tutorial video. Start the opening hook with high energy and slight emphasis, then keep a steady, upbeat, medium-fast pace with brief half-second pauses between paragraphs so the voice syncs cleanly with on-screen diagrams. Pronounce English tech terms clearly and naturally without rushing.",
			},
			{
				ID:     "khmer-casual-bro",
				Name:   "Khmer Casual Older Brother",
				Prompt: "Speak in a 100% natural, authentic Cambodian Khmer accent—like a friendly, warm older brother chatting casually with junior devs. Keep the tone warm, upbeat, and expressive with steady tutorial pacing and brief natural pauses before key commands.",
			},
			{
				ID:     "english-tutorial",
				Name:   "English Tech Tutorial (Crisp)",
				Prompt: "Speak in a clear, engaging, and well-paced tech educator voice suitable for YouTube and Reels tutorials. Keep energy upbeat with crisp pronunciation and clean pauses between sections.",
			},
			{
				ID:     "custom",
				Name:   "Custom Style",
				Prompt: "",
			},
		},
	}
}

func studioPath(root, raw, fallback string) string {
	home, _ := os.UserHomeDir()
	outDir := strings.TrimSpace(raw)
	if outDir == "" {
		outDir = fallback
	}

	// Expand ~/... for both macOS (/Users/...) and Linux (/home/...)
	if outDir == "~" {
		return home
	}
	if strings.HasPrefix(outDir, "~/") {
		return filepath.Join(home, outDir[2:])
	}

	// Auto-adapt /home/<user>/... <-> /Users/<user>/... when moving .env between Linux and macOS
	if runtime.GOOS == "darwin" && strings.HasPrefix(outDir, "/home/") {
		parts := strings.SplitN(strings.TrimPrefix(outDir, "/home/"), "/", 2)
		if len(parts) == 2 {
			return filepath.Join(home, parts[1])
		}
		return home
	}
	if runtime.GOOS == "linux" && strings.HasPrefix(outDir, "/Users/") {
		parts := strings.SplitN(strings.TrimPrefix(outDir, "/Users/"), "/", 2)
		if len(parts) == 2 {
			return filepath.Join(home, parts[1])
		}
		return home
	}

	if !filepath.IsAbs(outDir) {
		outDir = filepath.Join(root, outDir)
	}
	if absolute, err := filepath.Abs(outDir); err == nil {
		return absolute
	}
	return outDir
}

func loadDotEnv(path string) {
	f, err := os.Open(path)
	if err != nil {
		return
	}
	defer f.Close()

	scanner := bufio.NewScanner(f)
	for scanner.Scan() {
		line := strings.TrimSpace(scanner.Text())
		if line == "" || strings.HasPrefix(line, "#") {
			continue
		}
		k, v, ok := strings.Cut(line, "=")
		if !ok {
			continue
		}
		k = strings.TrimSpace(k)
		v = strings.Trim(strings.TrimSpace(v), `"'`)
		if k != "" && os.Getenv(k) == "" {
			_ = os.Setenv(k, v)
		}
	}
}

func detectLocalAgents() []LocalAgent {
	candidates := []struct {
		id          string
		bin         string
		label       string
		description string
	}{
		{"agy", "agy", "Antigravity CLI (agy)", "Local Antigravity agent"},
		{"codex", "codex", "Codex CLI (codex)", "Local OpenAI Codex agent"},
		{"claude", "claude", "Claude Code (claude)", "Local Claude Code agent"},
		{"gemini", "gemini", "Gemini CLI (gemini)", "Local Gemini CLI agent"},
		{"ollama", "ollama", "Ollama (local LLM)", "Local Ollama model"},
	}

	var found []LocalAgent
	for _, c := range candidates {
		if binPath := findLocalBinary(c.bin); binPath != "" {
			found = append(found, LocalAgent{
				ID:          c.id,
				Label:       c.label,
				Path:        binPath,
				Description: c.description,
			})
		}
	}
	return found
}

func findLocalBinary(name string) string {
	if p, err := exec.LookPath(name); err == nil {
		return p
	}
	home, _ := os.UserHomeDir()
	extraDirs := []string{
		filepath.Join(home, ".local", "bin"),
		"/opt/homebrew/bin",
		"/usr/local/bin",
	}
	for _, dir := range extraDirs {
		p := filepath.Join(dir, name)
		if info, err := os.Stat(p); err == nil && !info.IsDir() && info.Mode()&0o111 != 0 {
			return p
		}
	}
	return ""
}
