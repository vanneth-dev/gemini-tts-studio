export interface ParsedPostTxt {
  title: string;
  tags: string;
  caption: string;
}

/**
 * Parses the 1-option auto-post format:
 *   TITLE: ...
 *   TAGS: ...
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
      caption: "",
    };
  }

  // Structured 1-option format: TITLE: / TAGS: / CAPTION:
  const titleMatch = text.match(/^TITLE:\s*(.+)$/im);
  const tagsMatch = text.match(/^TAGS:\s*(.+)$/im);
  const captionMatch = text.match(/^CAPTION:\s*\n?([\s\S]+)$/im);

  if (titleMatch || captionMatch) {
    const title = (titleMatch?.[1]?.trim() || `${cleanFallback} #Shorts`).slice(0, 100);
    const tags = tagsMatch?.[1]?.trim() || "khmertech, coding, programming, shorts";
    const caption = captionMatch?.[1]?.trim() || text;
    return { title, tags, caption };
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
    caption: text,
  };
}
