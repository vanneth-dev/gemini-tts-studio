package captionfmt

import (
	"regexp"
	"strings"
)

var (
	// Matches timestamp lines such as:
	//   00:00 Intro
	//   0:58 Chapter 1
	//   1:02:15 Deep dive
	//   - 02:14 Topic
	//   • [03:30] Topic
	//   ⏱️ 04:52 Topic
	timestampLineRe = regexp.MustCompile(`^\s*(?:[-•*–—▪▸►⏳⏱⏰🕒📍👉🔹🔸]\s*|\x{fe0f}\s*)*[\[\(]?\d{1,2}:\d{2}(?::\d{2})?[\]\)]?(?:\s*[-–—|:]\s*|\s+|$)`)

	// Matches explicit Khmer/English chapter section headings (with optional emojis/colons):
	//   ជំពូកក្នុងវីដេអូ (Chapters):
	//   ជំពូកក្នុងវីដេអូ៖
	//   មាតិកា:
	//   Chapters:
	//   Video Chapters:
	//   Timestamps:
	chapterHeaderRe = regexp.MustCompile(`(?i)^\s*(?:[^\p{L}\p{N}\s]\s*)*(?:ជំពូក(?:ក្នុងវីដេអូ)?|មាតិកា(?:ក្នុងវីដេអូ|វីដេអូ)?|(?:video\s+)?chapters?|timestamps?|timecodes?|table\s+of\s+contents)(?:\s*\([^)]*\))?\s*[:：៖-]?\s*$`)

	// Collapses 3+ consecutive newlines into a single blank line.
	multiBlankLineRe = regexp.MustCompile(`\n{3,}`)

	// Matches standalone engagement/comment/subscribe CTA lines (Khmer and English)
	// that clutter Facebook captions.
	engagementCTARe = regexp.MustCompile(`(?i)(?:ខមិន|ខំមិន|បញ្ចេញមតិ|ចែករំលែកខាងក្រោម|សរសេរខាងក្រោម|កុំភ្លេចចុច\s*(?:like|share|follow|subscribe)|comment\s+below|drop\s+a\s+comment|leave\s+a\s+comment|let\s+(?:me|us)\s+know\s+in\s+the\s+comments?|don'?t\s+forget\s+to\s+(?:like|subscribe|follow|share))`)
)

func FormatForPlatform(caption, platform string) string {
	normalized := normalizeNewlines(caption)
	p := strings.ToLower(strings.TrimSpace(platform))
	if p == "youtube" {
		return strings.TrimSpace(normalized)
	}
	cleaned := StripVideoChapters(normalized)
	if p == "facebook" {
		cleaned = StripEngagementCTAs(cleaned)
	}
	return cleaned
}

func StripLeadingTitle(caption, title string) string {
	normalized := strings.TrimSpace(normalizeNewlines(caption))
	cleanTitle := strings.TrimSpace(title)
	if normalized == "" || cleanTitle == "" {
		return normalized
	}
	lines := strings.Split(normalized, "\n")
	if strings.EqualFold(strings.TrimSpace(lines[0]), cleanTitle) {
		return strings.TrimSpace(strings.Join(lines[1:], "\n"))
	}
	return normalized
}

func StripEngagementCTAs(caption string) string {
	normalized := normalizeNewlines(caption)
	if strings.TrimSpace(normalized) == "" {
		return ""
	}
	lines := strings.Split(normalized, "\n")
	var kept []string
	for _, line := range lines {
		trimmed := strings.TrimSpace(line)
		if trimmed != "" && len([]rune(trimmed)) <= 160 && !strings.HasPrefix(trimmed, "#") && engagementCTARe.MatchString(trimmed) {
			continue
		}
		kept = append(kept, strings.TrimRight(line, " \t"))
	}
	joined := strings.Join(kept, "\n")
	joined = multiBlankLineRe.ReplaceAllString(joined, "\n\n")
	return strings.TrimSpace(joined)
}

// StripVideoChapters removes chapter section headers and timestamp lines from a caption,
// collapses excess blank lines, and trims outer whitespace while preserving the main copy and hashtags.
func StripVideoChapters(caption string) string {
	normalized := normalizeNewlines(caption)
	if strings.TrimSpace(normalized) == "" {
		return ""
	}

	lines := strings.Split(normalized, "\n")
	drop := make([]bool, len(lines))

	// Pass 1: mark timestamp lines and explicit chapter header lines.
	for i, line := range lines {
		trimmed := strings.TrimSpace(line)
		if trimmed == "" {
			continue
		}
		if timestampLineRe.MatchString(trimmed) || chapterHeaderRe.MatchString(trimmed) {
			drop[i] = true
		}
	}

	// Pass 2: if a short header-like line ending with ':' or '៖' sits immediately above
	// a dropped timestamp block (allowing at most 1 blank line in between), drop that
	// header too so it is not left dangling.
	for i := 0; i < len(lines); i++ {
		if drop[i] {
			continue
		}
		trimmed := strings.TrimSpace(lines[i])
		if trimmed == "" || len([]rune(trimmed)) > 80 {
			continue
		}
		if !(strings.HasSuffix(trimmed, ":") || strings.HasSuffix(trimmed, "：") || strings.HasSuffix(trimmed, "៖")) {
			continue
		}
		nextIdx := nextNonEmptyIndex(lines, i+1)
		if nextIdx != -1 && nextIdx-i <= 2 && timestampLineRe.MatchString(strings.TrimSpace(lines[nextIdx])) {
			drop[i] = true
		}
	}

	var kept []string
	for i, line := range lines {
		if drop[i] {
			continue
		}
		kept = append(kept, strings.TrimRight(line, " \t"))
	}

	joined := strings.Join(kept, "\n")
	joined = multiBlankLineRe.ReplaceAllString(joined, "\n\n")
	return strings.TrimSpace(joined)
}

func normalizeNewlines(s string) string {
	s = strings.ReplaceAll(s, "\r\n", "\n")
	return strings.ReplaceAll(s, "\r", "\n")
}

func nextNonEmptyIndex(lines []string, start int) int {
	for i := start; i < len(lines); i++ {
		if strings.TrimSpace(lines[i]) != "" {
			return i
		}
	}
	return -1
}
