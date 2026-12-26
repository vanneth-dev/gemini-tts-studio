export interface ParsedPostTxt {
  title: string;
  tags: string;
  firstComment: string;
  caption: string;
}

export const SAFE_TITLE_MAX_CHARS = 95;

/**
 * Truncates text to at most `maxLen` UTF-16 code units without ever slicing
 * inside a Khmer grapheme cluster (coeng + subscript consonant / dependent vowels).
 * Prefers cutting at a clean word or separator boundary when one is nearby.
 */
export function truncateKhmerSafe(
  input: string,
  maxLen: number = SAFE_TITLE_MAX_CHARS,
): string {
  const clean = input.trim();
  if (!clean || clean.length <= maxLen) return clean;

  let graphemes: string[];
  if (typeof Intl !== "undefined" && "Segmenter" in Intl) {
    const segmenter = new Intl.Segmenter("km", { granularity: "grapheme" });
    graphemes = Array.from(segmenter.segment(clean), (s) => s.segment);
  } else {
    graphemes = Array.from(clean);
  }

  let acc = "";
  let lastBreakIdx = -1;
  const minBreakIdx = Math.floor(maxLen * 0.6);

  for (const g of graphemes) {
    if (acc.length + g.length > maxLen) break;
    acc += g;
    if (/^[\s—–\-|,:;/]$/.test(g) && acc.length >= minBreakIdx) {
      lastBreakIdx = acc.length;
    }
  }

  let result = lastBreakIdx >= minBreakIdx ? acc.slice(0, lastBreakIdx) : acc;
  // Strip dangling Khmer coeng (\u17D2), zero-width chars, and trailing separators
  result = result
    .replace(/[\u17D2\u200B-\u200D\s—–\-|,:;/]+$/u, "")
    .trim();

  return result;
}

/**
 * Parses the 1-option auto-post format:
 *   TITLE: ...
 *   TAGS: ...
 *   FIRST_COMMENT: ... (optional)
 *   CAPTION:
 *   ...
 * Also gracefully cleans legacy multi-option post.txt files into 1 usable title + caption.
 */
export function parsePostTxt(raw: string, fallbackName: string): ParsedPostTxt {
  const cleanFallback = fallbackName
    .replace(/[-_]+/g, " ")
    .replace(/\b\w/g, (c) => c.toUpperCase());

  const text = raw.replace(/\r\n/g, "\n").trim();
  if (!text) {
    return {
      title: truncateKhmerSafe(`${cleanFallback} #Shorts`, SAFE_TITLE_MAX_CHARS),
      tags: "khmertech, coding, programming, shorts",
      firstComment: "",
      caption: "",
    };
  }

  // Structured 1-option format: TITLE: / TAGS: / FIRST_COMMENT: / CAPTION:
  const titleMatch = text.match(/^TITLE:\s*(.+)$/im);
  const tagsMatch = text.match(/^TAGS:\s*(.+)$/im);
  const firstCommentMatch = text.match(/^FIRST_COMMENT:\s*(.*)$/im);
  const captionMatch = text.match(/^CAPTION:\s*\n?([\s\S]+)$/im);

  if (titleMatch || captionMatch) {
    const title = truncateKhmerSafe(
      titleMatch?.[1]?.trim() || `${cleanFallback} #Shorts`,
      SAFE_TITLE_MAX_CHARS,
    );
    const tags = tagsMatch?.[1]?.trim() || "khmertech, coding, programming, shorts";
    const firstComment = firstCommentMatch?.[1]?.trim() || "";
    const caption = captionMatch?.[1]?.trim() || text;
    return { title, tags, firstComment, caption };
  }

  // Legacy fallback: extract first non-header line as title and keep full text
  const lines = text
    .split("\n")
    .map((l) => l.trim())
    .filter((l) => l && !l.startsWith("#") && !l.startsWith("===") && !l.startsWith("---"));

  const firstLine = (lines[0] ?? `${cleanFallback} #Shorts`)
    .replace(/^\d+[.)]\s*/, "")
    .replace(/^\*\*|\*\*$/g, "")
    .trim();

  return {
    title: truncateKhmerSafe(firstLine, SAFE_TITLE_MAX_CHARS),
    tags: "khmertech, coding, programming, shorts",
    firstComment: "",
    caption: text,
  };
}

const TIMESTAMP_LINE_RE =
  /^\s*(?:[-•*–—▪▸►⏳⏱⏰🕒📍👉🔹🔸]\s*|\ufe0f\s*)*[\[(]?\d{1,2}:\d{2}(?::\d{2})?[\])]?(?:\s*[-–—|:]\s*|\s+|$)/;

const CHAPTER_HEADER_RE =
  /^\s*(?:[^\p{L}\p{N}\s]\s*)*(?:ជំពូក(?:ក្នុងវីដេអូ)?|មាតិកា(?:ក្នុងវីដេអូ|វីដេអូ)?|(?:video\s+)?chapters?|timestamps?|timecodes?|table\s+of\s+contents)(?:\s*\([^)]*\))?\s*[:：៖-]?\s*$/iu;

const ENGAGEMENT_CTA_RE =
  /(?:ខមិន|ខំមិន|បញ្ចេញមតិ|ចែករំលែកខាងក្រោម|សរសេរខាងក្រោម|កុំភ្លេចចុច\s*(?:like|share|follow|subscribe)|comment\s+below|drop\s+a\s+comment|leave\s+a\s+comment|let\s+(?:me|us)\s+know\s+in\s+the\s+comments?|don'?t\s+forget\s+to\s+(?:like|subscribe|follow|share))/i;

export function stripEngagementCTAs(caption: string): string {
  const normalized = caption.replace(/\r\n?/g, "\n");
  if (!normalized.trim()) return "";
  const kept = normalized.split("\n").filter((line) => {
    const trimmed = line.trim();
    if (
      trimmed &&
      trimmed.length <= 160 &&
      !trimmed.startsWith("#") &&
      ENGAGEMENT_CTA_RE.test(trimmed)
    ) {
      return false;
    }
    return true;
  });
  return kept
    .map((line) => line.replace(/[ \t]+$/, ""))
    .join("\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

export function stripLeadingTitle(caption: string, title: string): string {
  const normalized = caption.replace(/\r\n?/g, "\n").trim();
  const cleanTitle = title.trim();
  if (!normalized || !cleanTitle) return normalized;
  const lines = normalized.split("\n");
  if (lines[0].trim().toLowerCase() === cleanTitle.toLowerCase()) {
    return lines.slice(1).join("\n").trim();
  }
  return normalized;
}

/**
 * Returns true when the caption contains YouTube-style chapter timestamp lines (e.g. "00:00 Intro").
 */
export function hasVideoChapters(caption: string): boolean {
  const lines = caption.replace(/\r\n?/g, "\n").split("\n");
  return lines.some((line) => TIMESTAMP_LINE_RE.test(line.trim()));
}

/**
 * Strips video chapter section headers and timestamp lines (00:00, 00:58, ...)
 * and collapses extra blank lines so non-YouTube captions stay clean.
 */
export function stripVideoChapters(caption: string): string {
  const normalized = caption.replace(/\r\n?/g, "\n");
  if (!normalized.trim()) return "";

  const lines = normalized.split("\n");
  const drop = new Array<boolean>(lines.length).fill(false);

  for (let i = 0; i < lines.length; i++) {
    const trimmed = lines[i].trim();
    if (!trimmed) continue;
    if (TIMESTAMP_LINE_RE.test(trimmed) || CHAPTER_HEADER_RE.test(trimmed)) {
      drop[i] = true;
    }
  }

  // Drop short custom header lines ending with ':' or '៖' sitting directly above a timestamp block
  for (let i = 0; i < lines.length; i++) {
    if (drop[i]) continue;
    const trimmed = lines[i].trim();
    if (!trimmed || trimmed.length > 80) continue;
    if (!/[:：៖]$/.test(trimmed)) continue;

    let nextIdx = -1;
    for (let j = i + 1; j < lines.length; j++) {
      if (lines[j].trim()) {
        nextIdx = j;
        break;
      }
    }
    if (
      nextIdx !== -1 &&
      nextIdx - i <= 2 &&
      TIMESTAMP_LINE_RE.test(lines[nextIdx].trim())
    ) {
      drop[i] = true;
    }
  }

  return lines
    .filter((_, idx) => !drop[idx])
    .map((line) => line.replace(/[ \t]+$/, ""))
    .join("\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

/**
 * Formats a caption for a target platform:
 * - YouTube: keeps chapter headers & timestamps verbatim for auto-chapters.
 * - Facebook, TikTok, Instagram, Telegram, etc.: strips chapter headers & timestamps cleanly.
 */
export function formatCaptionForPlatform(
  caption: string,
  platform: string,
): string {
  const normalized = caption.replace(/\r\n?/g, "\n");
  const p = platform.trim().toLowerCase();
  if (p === "youtube") {
    return normalized.trim();
  }
  const cleaned = stripVideoChapters(normalized);
  if (p === "facebook") {
    return stripEngagementCTAs(cleaned);
  }
  return cleaned;
}
