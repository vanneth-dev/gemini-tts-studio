export interface ParsedPostTxt {
  title: string;
  tags: string;
  firstComment: string;
  caption: string;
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
      title: `${cleanFallback} #Shorts`,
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
    const title = (titleMatch?.[1]?.trim() || `${cleanFallback} #Shorts`).slice(0, 100);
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
    title: firstLine.slice(0, 100),
    tags: "khmertech, coding, programming, shorts",
    firstComment: "",
    caption: text,
  };
}
