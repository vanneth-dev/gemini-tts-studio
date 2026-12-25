---
name: khmer-slide-deck
description: Use when asked to create, design, revise, or explain any topic as Khmer slides, a slide deck, presentation, Google Slides, PPTX, PDF deck, social carousel (4:5 or 1:1), or beginner visual guide ("gen slide deck", "ធ្វើស្លាយ", "Google Slides", "ពន្យល់ជា slide", "សម្រាប់អ្នកថ្មី", or post-project Khmer summary slides).
---

# Khmer Slide Deck

Create clean, easy-to-read, beginner-friendly Khmer slide decks that combine **simple Khmer text**, **clear diagrams**, and **clean visual illustrations** so newcomers understand a topic immediately and enjoy reading every slide.

**Choose for quality across all formats, revisions and AUTO MODE.** Respect explicit constraints and approved content. Use the agent’s hosted tools alone when they match or exceed local quality. Automatically use local tools for steps they handle better or when hosted capabilities are missing. Recommend the finished format without asking users to choose tools.
- Judge Khmer shaping, contrast, diagram clarity, editability and export fidelity. For example, keep good hosted artwork and use the HTML template with SVG labels if generated labels break Khmer clusters. Preserve editable text for Slides and PPTX.
- When uncertain, check a representative dense slide before building the rest. Repair failed steps and recheck the export. Follow browser restrictions below. Confirm paid usage and private uploads first.
- Use paths and commands only for local steps. If neither route can export, supply standalone HTML or editable content in chat. Report missing outputs or checks.

## Core Principles

1. **Beginner-First (`សម្រាប់អ្នកថ្មី`):** Write as if explaining to a smart friend seeing the topic for the very first time. Use short spoken-friendly Khmer sentences, everyday analogies, and a 1-line Khmer explanation whenever an English technical term appears.
2. **One Idea Per Slide:** Never cram paragraphs onto a slide. Aim for **1 clear title + 1 visual/diagram + at most 3–4 short points** (6–12 words each) with ≥30% whitespace.
3. **Flawless Khmer Text Rendering:** Keep **all Khmer text as real HTML/SVG text** using `Kantumruy Pro` (`line-height: 1.6–1.65; body 18–21px`) so stacked consonants (`ជើងអក្សរ`) and vowels never clip or scramble. Never ask `image-generator` to draw Khmer text inside images. **Never trust offline `.pptx` previews for Khmer** — viewers without the Khmer font drop every Khmer glyph silently.
4. Use 1px borders, 2–4px radii, minimal shadows and ≥4.5:1 text contrast.

## 1. Workflow Router

| Situation | Action | Default Output |
| --- | --- | --- |
| **New topic** | Run short Guided Mode (below) only for missing items, then execute **Steps 1–4** | `slides/<topic-slug>/index.html` + `assets/images/` |
| **After completing a project/task** | Pull verified facts from the current session's code/files/docs (no need to re-interview), then build a beginner-friendly explainer deck | `slides/<topic-slug>/index.html` |
| **Existing deck revision** | Edit only requested slides and keep approved style/layout consistent | Updated `index.html` / requested assets |
| **Social carousel request** | Switch aspect ratio to `4:5` (`1080×1350`) or `1:1` (`1080×1080`) | HTML carousel + PNG export instructions |
| **Google Slides / PPTX requested** | Load [references/google-slides-mode.md](references/google-slides-mode.md) — build editable `.pptx` (for File → Import slides) or use connected Google Slides tools; keep `Kantumruy Pro` (Google Font, native in Google Slides) | `.pptx` + `assets/images/` (or live Slides URL) |

## 2. Guided Mode (2-Step Khmer Interview — Never Guess Unclear Details)

Use **Khmer** with clickable options (recommendation first). **Never assume any unclear preference** — ask missing details in **2 quick steps** so the deck matches 100% of what the user wants. (If the user says `AUTO MODE` or *"make it now with defaults"*, skip straight to building.)

### A — Topic Type only
Ask this first in Guided Mode and wait. Mark a supplied type as answered. Offer numbered Khmer choices or free text.
Ask `បងចង់ធ្វើស្លាយប្រភេទណាថ្ងៃនេះ?`:
- **Coding / IT Beginner Guide** (`មេរៀនកូដ / IT សម្រាប់អ្នកថ្មី` — Dark Tech theme)
- **General / Life / Business Explainer** (`ពន្យល់មេរៀនទូទៅ / អាជីវកម្ម` — Light Neutral theme)
- **Step-by-Step Tutorial / Setup** (`របៀបធ្វើ / ដំឡើងជាជំហាន`)
- **Comparison / Pros & Cons** (`ប្រៀបធៀបជម្រើស / គួរធ្វើ និងមិនគួរធ្វើ`)
- **Summary Deck From Completed Project / Video** (`សង្ខេបពីគម្រោង ឬវីដេអូដែលទើបធ្វើរួច`)

### B — One short Khmer message
If no topic is fixed, automatically offer **5–10** numbered Khmer ideas (5 by default), each a one-line social hook with a distinct payoff. Mix local situations, mistakes, surprises and practical wins. Star the best fit with one short reason. Accept a number or an original topic.
Before suggesting ideas compare accessible `reels/` and `slides/` names, titles and opening lines. Replace translated or reworded repeats of the same premise and payoff. Without workspace access use supplied history and disclose the limit. Never claim virality or an unchecked search.
Below the ideas show only unanswered choices in one compact recommendation line. Offer alternatives inline or on request. Accept “លេខ ២ តាមការណែនាំ” or edits without another questionnaire.
1. Recommend beginners unless a specific audience is supplied.
2. **Format & Size:** **16:9 Interactive HTML Deck + PDF** *(Recommended)*, **Google Slides** (cloud editable), PPTX, 1:1 or **4:5 Carousel** (Facebook/Telegram).
3. **Theme:** Recommend the matching palette below or accept a light/dark override.
4. **Slide Count:** `8–11 slides` *(Recommended)*, `5–6` (Quick), or `12–15` (Deep Guide).
5. **Creator Footer:** Default `@vannethtak · Full-Stack Developer` — always let the user **keep, edit, or skip** it.

## 3. Production Pipeline (Steps 1–4)

### Step 1 — Verify Facts & Plan the Story Arc
- **Zero Fake Info:** Do not invent stats, prices, dates, or benchmarks. Verify live facts via `search_web` when needed, or ground everything in the completed workspace files.
- **Beginner Story Arc (8–11 slides default):**
  1. **Cover:** Big clean Khmer title + 1-line subtitle + clean hero art (or terminal window frame for coding decks).
  2. **Roadmap / Why Care:** Relatable pain point OR clean `#01–#07` overview roadmap.
  3. **Simple Big Picture:** What is it in 1 simple sentence + everyday analogy + overview diagram (e.g. `Input → Process → Output`).
  4. **Compare / Key Parts (2–3 slides):** Side-by-side comparison cards (e.g. 3 options), numbered concepts, or setup guide.
  5. **Actionable Rule:** Step flow, project cards or a ratio bar only with verified quantities.
  6. **Real-World Example / Debug Console:** Concrete walkthrough or red-error → green-fix terminal + encouragement note.
  7. **Quick Check (Quiz / Do vs Don't):** `Option A vs Option B` quiz or clean Do/Don't comparison.
  8. **Recap & Next Step:** Numbered recap chips + `Next Part` teaser / action checklist to try today.

### Step 2 — Generate Clean Illustrations & Diagrams
Load [references/slide-layouts-and-diagrams.md](references/slide-layouts-and-diagrams.md).
- **Use SVG/HTML diagrams for:** flows, architecture, timelines, step numbers, comparisons, pros/cons, and labeled callouts. (100% crisp, zero blurry Khmer text.)
- **Use `image-generator` for:** hero cover art, friendly editorial spot illustrations, visual metaphors, and simple scene drawings.
  - Prompt rule: **flat/clean modern editorial illustration, soft neutral background matching slide surface, zero text, zero letters, zero watermarks.**
  - Save images inside `slides/<topic-slug>/assets/images/` and reference with relative paths (`assets/images/hero.png`).
  - Keep style consistent across all generated images in the same deck.

### Step 3 — Build the Self-Contained Slide Deck
Load [references/khmer-design-tokens.md](references/khmer-design-tokens.md) and start from [assets/deck-template.html](assets/deck-template.html).
- Keep the entire deck in `slides/<topic-slug>/index.html` (CSS + JS inline, images in `assets/images/`).
- Set `lang="km"` and set `data-theme="dark"` or `"light"` on the root and load Google Font `Kantumruy Pro` (with system Khmer fallback).
- Add keyboard navigation (`←` / `→` / `Space`), clickable dot/counter progress bar, slide overview hint, and clean `@media print` CSS so **Print → Save as PDF** exports pages at the chosen aspect ratio with zero overflow.
- Vary slide layouts so consecutive slides do not look repetitive (e.g., Cover → Split Text+Art → Full Diagram → Step Cards → Do/Don't → Checklist).

### Step 4 — Review & Deliver
1. **Content & Clarity Check:**
   - Every slide has one clear takeaway and passes the "can a beginner understand this in 5 seconds?" test.
   - Check stacked marks in `ស្ត្រី សង្គ្រោះ កម្មវិធី` in headings, nodes and PDF. Shorten copy if it crowds the frame.
   - Print/PDF layout rules and image relative paths are valid (check embedded assets or supplied links).
2. **Visual Verification:** Only run browser automation/Playwright/screenshots if the user explicitly asks in that message; otherwise note `not verified in browser` and give the user the direct file link to open in their browser.
3. **Final Reply:** Provide the actual artifact, link or inline content, summarize the slide outline in 1 short table, include quick tips (Press `←`/`→` to navigate, `Cmd+P` → Save as PDF), and optionally offer: `បងចង់ឱ្យខ្ញុំបង្កើត Khmer 2D/3D Reel ពីស្លាយនេះបន្ថែមអត់?` (routes to `khmer-video-studio`).

## 4. Web Chat / Standalone Upload Mode (When Only `SKILL.md` Is Uploaded)

When the template is absent, return complete HTML with inline CSS, JS and SVG. Use the selected dimensions (default 1280×720) for both canvas and @page. Hide controls and show every slide on a separate printed page. For Google Slides/PPTX without export tools, give slide-by-slide editable text, layout and speaker notes.

- **Light Neutral (General/Life/Business):** BG `#FAF9F6`, card `#FFFFFF` (`1px solid #E3E1D8`), muted `#F2F1EC`, ink `#1F2421`, muted ink `#5B645F`, accent `#1F6E6C` (soft `#E6F2F1`), ok `#286F46`, warn `#A44808`.
- **Dark Tech Explainer (Coding/IT):** BG `#0D1520` (subtle grid `rgba(148,163,184,0.06)`), card `#151F2E` (`1px solid rgba(148,163,184,0.22)`), ink `#F1F5F9`, muted `#A3B1C2`, accents sky `#38BDF8`, mint `#34D399`, amber `#FBBF24`, coral `#FB7185`.
- **Icons & Visuals:** Always use **colored inline SVG icons** (`stroke="currentColor"`, never dark emoji on dark cards), clean HTML/SVG diagrams (Flow, Roadmap `#01–#07`, verified ratio bar, Debug Terminal, Quiz `Option A vs B`, Do/Don't), and text-free illustration prompts if images are needed.
- Keep Khmer runs intact. No per-letter spans, added tracking, forced breaks or fixed-height label boxes. Wait for the font before export.
- Use a two-column cover, then 3 equal flexible HTML nodes with arrows between them and one highlighted step. For Dark Tech add a terminal panel with Latin code and Khmer explanation outside the code. For Light Neutral use paired action and caution cards.

## 5. Common Mistakes to Avoid

| Mistake | Fix |
| :--- | :--- |
| Rendering Khmer text inside AI-generated images | Keep generated art 100% text-free; overlay real HTML/SVG `Kantumruy Pro` text |
| Fixed-height boxes clipping Khmer subscripts (`ជើងអក្សរ`) | Use `min-height` + `line-height: 1.6–1.65`; test dense words (`ស្ត្រី សង្គ្រោះ កម្មវិធី`) |
| Cramming > 4 bullets or paragraphs onto one slide | Split into 2 slides; keep ≥ 30% whitespace and 6–12 words per point |
| Using dark emojis on dark cards or low-contrast text | Use colored inline SVG icons (`stroke="currentColor"`) and ≥ 4.5:1 contrast |
| Trusting offline `.pptx` viewers for Khmer glyphs | Verify in Google Slides (native `Kantumruy Pro`) or HTML/PDF export |
