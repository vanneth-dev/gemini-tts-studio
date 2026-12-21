---
name: khmer-slide-deck
description: Create clean, beautiful, beginner-friendly Khmer slide decks (HTML slides, PDF, social carousel images, or Google Slides) with simple Khmer text, clear diagrams, and matching illustrations. Use whenever the user asks to generate, design, or explain any topic as slides, a slide deck, presentation, Google Slides, carousel, visual guide, or beginner explainer in Khmer ("gen slide deck", "ធ្វើស្លាយ", "Google Slides", "ពន្យល់ជា slide", "សម្រាប់អ្នកថ្មី", or post-project Khmer summary slides).
---

# Khmer Slide Deck

Create clean, easy-to-read, beginner-friendly Khmer slide decks that combine **simple Khmer text**, **clear diagrams**, and **clean visual illustrations** so newcomers understand a topic immediately and enjoy reading every slide.

## Reference Map (Load Only When Needed)

| File | Load When |
| --- | --- |
| [references/khmer-design-tokens.md](references/khmer-design-tokens.md) | Choosing colors, `Kantumruy Pro` typography, spacing, contrast, and beginner Khmer writing style |
| [references/slide-layouts-and-diagrams.md](references/slide-layouts-and-diagrams.md) | Designing slide layouts, SVG/HTML diagrams, and `image-generator` prompts (no broken text in AI images) |
| [assets/deck-template.html](assets/deck-template.html) | Building the default self-contained interactive 16:9 HTML slide deck (keyboard nav + print-to-PDF ready) |
| [references/google-slides-mode.md](references/google-slides-mode.md) | Exporting or preparing a deck for **Google Slides** (team editing, live link, `.pptx` import, or Slides API/plugin) |

---

## Core Principles

1. **Beginner-First (`សម្រាប់អ្នកថ្មី`):** Write as if explaining to a smart friend seeing the topic for the very first time. Use short spoken-friendly Khmer sentences, everyday analogies, and a 1-line Khmer explanation whenever an English technical term appears.
2. **One Idea Per Slide:** Never cram paragraphs onto a slide. Aim for **1 clear title + 1 visual/diagram + at most 3–4 short points** (6–12 words each) with generous whitespace.
3. **Visuals Teach Faster Than Text:** Give every content slide a clear visual anchor—a clean SVG diagram, step flow, comparison table, labeled card, or custom illustration.
4. **Flawless Khmer Text Rendering:** Keep **all Khmer text as real HTML/SVG text** using `Kantumruy Pro` (`line-height: 1.5–1.65`) so stacked consonants (`ជើងអក្សរ`) and vowels never clip or scramble. Never ask `image-generator` to draw Khmer text inside images. **Never trust offline `.pptx` previews for Khmer** — viewers without the Khmer font drop every Khmer glyph silently.
5. **Clean Minimal Aesthetic + Colored SVG Icons:** Choose **Light Neutral** (default, general topics) or **Dark Tech Explainer** (coding/IT tutorials, `@vannethtak` style). Use crisp 1px borders, subtle radius (`2px–8px`), high contrast (`≥ 4.5:1`), minimal shadows, and **colored inline SVG icons** (never dark emoji glyphs on dark cards).

---

## 1. Workflow Router

| Situation | Action | Default Output |
| --- | --- | --- |
| **New topic** | Run short Guided Mode (below) only for missing items, then execute **Steps 1–4** | `slides/<topic-slug>/index.html` + `assets/images/` |
| **After completing a project/task** | Pull verified facts from the current session's code/files/docs (no need to re-interview), then build a beginner-friendly explainer deck | `slides/<topic-slug>/index.html` |
| **Existing deck revision** | Edit only requested slides and keep approved style/layout consistent | Updated `index.html` / requested assets |
| **Social carousel request** | Switch aspect ratio to `4:5` (`1080×1350`) or `1:1` (`1080×1080`) | HTML carousel + PNG export instructions |
| **Google Slides / PPTX requested** | Load [references/google-slides-mode.md](references/google-slides-mode.md) — build editable `.pptx` (for File → Import slides) or use connected Google Slides tools; keep `Kantumruy Pro` (Google Font, native in Google Slides) | `.pptx` + `assets/images/` (or live Slides URL) |

---

## 2. Guided Mode (2-Step Khmer Interview — Never Guess Unclear Details)

Use **Khmer** with clickable options (recommendation first). **Never assume any unclear preference** — ask missing details in **2 quick steps** so the deck matches 100% of what the user wants. (If the user says `AUTO MODE` or *"make it now with defaults"*, skip straight to building.)

### Step A — Choose Type of Topic First (Skip Only If Already Clear)
Ask `បងចង់ធ្វើស្លាយប្រភេទណាថ្ងៃនេះ?`:
- **Coding / IT Beginner Guide** (`មេរៀនកូដ / IT សម្រាប់អ្នកថ្មី` — Dark Tech theme)
- **General / Life / Business Explainer** (`ពន្យល់មេរៀនទូទៅ / អាជីវកម្ម` — Light Neutral theme)
- **Step-by-Step Tutorial / Setup** (`របៀបធ្វើ / ដំឡើងជាជំហាន`)
- **Comparison / Pros & Cons** (`ប្រៀបធៀបជម្រើស / គួរធ្វើ និងមិនគួរធ្វើ`)
- **Summary Deck From Completed Project / Video** (`សង្ខេបពីគម្រោង ឬវីដេអូដែលទើបធ្វើរួច`)

### Step B — One Grouped Card for All Remaining Unclear Details
Ask **only unanswered items** together in one concise Khmer message:
1. **Specific Topic, Viral Ideas & Audience:** If the user hasn't picked a specific topic yet, **auto-recommend 5 viral Khmer social media slide/carousel topics** matching their chosen Topic Type (beginner cheatsheets, `"កុំធ្វើបែបនេះ!"` mistakes, `"Zero to Pro"` roadmaps, or everyday comparisons that get high Saves/Shares on Facebook & Telegram) so they can pick 1 or type their own. Default audience: **អ្នកថ្មី / Complete Beginners** in simple Khmer + light English terms in parentheses.
2. **Format & Size:** **16:9 Interactive HTML Deck + PDF** *(Recommended)*, **Google Slides** (cloud editable), or **4:5 Carousel** (Facebook/Telegram).
3. **Theme:** **Auto-fit by topic** *(Recommended — Dark Tech for coding/IT, Light Neutral for general)*, or let user pick Dark / Light explicitly.
4. **Slide Count:** `8–11 slides` *(Recommended)*, `5–6` (Quick), or `12–15` (Deep Guide).
5. **Creator Footer:** Default `@vannethtak · Full-Stack Developer` — always let the user **keep, edit, or skip** it.

---

## 3. Production Pipeline (Steps 1–4)

### Step 1 — Verify Facts & Plan the Story Arc
- **Zero Fake Info:** Do not invent stats, prices, dates, or benchmarks. Verify live facts via `search_web` when needed, or ground everything in the completed workspace files.
- **Beginner Story Arc (8–11 slides default):**
  1. **Cover:** Big clean Khmer title + 1-line subtitle + clean hero art (or terminal window frame for coding decks).
  2. **Roadmap / Why Care:** Relatable pain point OR clean `#01–#07` overview roadmap.
  3. **Simple Big Picture:** What is it in 1 simple sentence + everyday analogy + overview diagram (e.g. `Input → Process → Output`).
  4. **Compare / Key Parts (2–3 slides):** Side-by-side comparison cards (e.g. 3 options), numbered concepts, or setup guide.
  5. **Actionable Rule / Visual Bar:** Ratio bar (`20/80`), step flow, or mini project cards.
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
- Set `lang="km"` and load Google Font `Kantumruy Pro` (with system Khmer fallback).
- Add keyboard navigation (`←` / `→` / `Space`), clickable dot/counter progress bar, slide overview hint, and clean `@media print` CSS so **Print → Save as PDF** exports exact 16:9 pages with zero overflow.
- Vary slide layouts so consecutive slides do not look repetitive (e.g., Cover → Split Text+Art → Full Diagram → Step Cards → Do/Don't → Checklist).

### Step 4 — Review & Deliver
1. **Content & Clarity Check:**
   - Every slide has one clear takeaway and passes the "can a beginner understand this in 5 seconds?" test.
   - No wall of text, no unexplained jargon, no fake numbers.
   - Khmer text uses natural, friendly phrasing with intact spelling and `line-height ≥ 1.5`.
   - Print/PDF layout rules and image relative paths are valid (`ls` check that all referenced image files exist).
2. **Visual Verification:** Only run browser automation/Playwright/screenshots if the user explicitly asks in that message; otherwise note `not verified in browser` and give the user the direct file link to open in their browser.
3. **Final Reply:** Link to `slides/<topic-slug>/index.html`, summarize the slide outline in 1 short table, include quick tips (Press `←`/`→` to navigate, `Cmd+P` → Save as PDF), and optionally offer: `បងចង់ឱ្យខ្ញុំបង្កើត Khmer 2D/3D Reel ពីស្លាយនេះបន្ថែមអត់?` (routes to `khmer-reel-video-studio`).

---

## 4. Web Chat / Standalone Upload Mode (When Only `SKILL.md` Is Uploaded)

If `references/` or `assets/deck-template.html` are unavailable (e.g., Claude.ai, ChatGPT, or Gemini Web): **do NOT fail or ask for missing files.** Run the exact same 2-Step Khmer Guided Mode and output a complete, self-contained single-file `16:9` HTML slide deck (with Google Font `Kantumruy Pro`, `←`/`→`/`Space` navigation, progress bar, and `@media print` 1280×720 PDF export) using these embedded tokens:

- **Light Neutral (General/Life/Business):** BG `#FAF9F6`, card `#FFFFFF` (`1px solid #E3E1D8`), muted `#F2F1EC`, ink `#1F2421`, muted ink `#5B645F`, accent `#1F6E6C` (soft `#E6F2F1`), ok `#2E7D4F`, warn `#B45309`.
- **Dark Tech Explainer (Coding/IT):** BG `#0D1520` (subtle grid `rgba(148,163,184,0.06)`), card `#151F2E` (`1px solid rgba(148,163,184,0.22)`), ink `#F1F5F9`, muted `#A3B1C2`, accents sky `#38BDF8`, mint `#34D399`, amber `#FBBF24`, coral `#FB7185`.
- **Icons & Visuals:** Always use **colored inline SVG icons** (`stroke="currentColor"`, never dark emoji on dark cards), clean HTML/SVG diagrams (Flow, Roadmap `#01–#07`, `20/80` Bar, Debug Terminal, Quiz `Option A vs B`, Do/Don't), and text-free illustration prompts if images are needed.
- **Khmer Readability & Branding:** `Kantumruy Pro`, body `18–21px`, `line-height: 1.55–1.65`, `>= 30%` whitespace, 1 idea per slide, simple beginner Khmer (`សម្រាប់អ្នកថ្មី`), footer `@vannethtak · Full-Stack Developer` (keep/edit/skip). For Google Slides, output clean slide-by-slide content + layout spec and warn never to trust offline `.pptx` previews for Khmer.
