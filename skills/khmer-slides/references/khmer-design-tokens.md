# Khmer Slide Design Tokens & Writing Guide

Clean, calm, minimal design tokens tailored for **Khmer readability** and **beginner-friendly education**.

---

## 1. Color Palette (Soft Neutral Default)

Use soft, comfortable surfaces so readers stay happy reading 10+ slides without eye fatigue.

| Role | Light Neutral (Default) | Dark Tech Explainer (Coding / IT) |
| --- | --- | --- |
| Slide background | `--bg: #FAF9F6` | `--bg: #0D1520` (soft grid lines `rgba(148,163,184,0.06)`) |
| Card / Diagram box | `--surface: #FFFFFF` | `--surface: #151F2E` |
| Subtle tint panel | `--surface-muted: #F2F1EC` | `--surface-muted: #1B283A` |
| Primary text | `--ink: #1F2421` | `--ink: #F1F5F9` |
| Secondary text | `--ink-muted: #5B645F` | `--ink-muted: #A3B1C2` |
| Hairline border | `--line: #E3E1D8` | `--line: rgba(148,163,184,0.22)` |
| Primary accent | `--accent: #1F6E6C` (soft `#E6F2F1`) | `--accent: #38BDF8` (sky) |
| Positive (Do / Fix) | `--ok: #286F46` (soft `#EAF5EE`) | `--ok: #34D399` (mint) |
| Highlight / Tip | `--warn: #A44808` (soft `#FDF3E7`) | `--warn: #FBBF24` (amber) |
| Danger / Error | `--bad: #B91C1C` (soft `#FEE2E2`) | `--bad: #FB7185` (coral) |

> **Theme rule:** Use **Light Neutral** for general/business/beginner education. Use **Dark Tech Explainer** for coding, IT, AI, or developer tutorials (optional `@vannethtak · Full-Stack Developer` footer). Never mix more than 1 primary accent + semantic ok/warn/bad colors per slide. Keep contrast `>= 4.5:1` for body text.

### Icon Visibility Rule (Prevents Dark-on-Dark Bugs)
- Never use raw emoji or black font glyphs on dark cards.
- Always use **inline SVG icons** (`width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"`) inside a subtle bordered icon chip whose text color matches the card accent (`--accent`, `--ok`, `--warn`, or `--bad`).

---

Set `data-theme="light"` or `data-theme="dark"` on the template’s `<html>`. Keep both token blocks. For offline delivery embed licensed Khmer and Latin font subsets for all used weights. Check that the Khmer subset actually loads before printing.

## 2. Typography (`Kantumruy Pro`)

Khmer script has tall stacked subscripts (`ជើងអក្សរ`) and diacritics above/below the baseline. Tight line-height clips them.

```css
font-family: "Kantumruy Pro", "Khmer OS Battambang", "Noto Sans Khmer", system-ui, sans-serif;
```

| Element | Size (`16:9` 1280×720 canvas) | Weight | Line Height |
| --- | --- | --- | --- |
| Cover title | `48px–54px` | `700` | `1.6` |
| Slide title | `30px–34px` | `700` | `1.6` |
| Section eyebrow / badge | `13px–14px` | `600` | `1.6` |
| Body / Bullet text | `18px–21px` | `400–500` | `1.65` |
| Diagram label | `14px–16px` | `600` | `1.6` |
| Caption / Slide number | `12px–13px` | `400` | `1.6` |

**Typography Safety Rules:**
- **Minimum body size:** Never drop below `17px` on a `1280×720` slide.
- **Keep Khmer lines unbroken mid-word:** Let text wrap naturally at spaces/zero-width spaces; avoid narrow forced widths on single Khmer phrases.
- **English terms:** Put key English terms cleanly in parentheses right after the Khmer phrase — e.g. `ឃ្លាំងផ្ទុកទិន្នន័យ (Database)`.

---

## 3. Spacing, Radius & Shadows

- **Radius:** `4px` on cards, boxes, images; `2px` on subtle bars/accents; pill (`999px`) only for small step/category tags.
- **Shadows:** Keep nearly flat — `0 1px 2px rgba(31, 36, 33, 0.04)` max. Rely on clean `1px solid var(--line)` borders and whitespace instead.
- **Safe padding:** `48px 56px` around every `1280×720` slide.
- **Whitespace target:** Leave `>= 30%` of each slide open so it breathes and looks calm.

---

## 4. Beginner Khmer Copywriting Style (`សម្រាប់អ្នកថ្មី`)

| Avoid (Hard to Read) | Prefer (Clean & Friendly) |
| --- | --- |
| Long formal textbook paragraphs | Short natural Khmer sentences (1 idea per line) |
| Technical jargon alone (`Idempotency`, `ORM`) | Simple Khmer + everyday example (`មិនបារម្ភថាផ្ញើស្ទួន (Idempotency)`) |
| 6–8 dense bullet points per slide | 3–4 crisp bullets, `<= 12 words` each |
| Abstract definitions only | 1 simple analogy (`ប្រៀបដូចជា...`) |
| Passive filler intros | Direct action titles (`តើវាដំណើរការយ៉ាងម៉េច?`) |

### Helpful Beginner Framing Phrases
- `សរុបខ្លីៗ៖` (In short:)
- `ប្រៀបដូចជា...` (Think of it like...)
- `ហេតុអ្វីសំខាន់?` (Why does it matter?)
- `កំហុសដែលអ្នកថ្មីជួបញឹកញាប់` (Common beginner mistake)
- `អនុវត្តភ្លាមៗ៖` (Try this right now:)
