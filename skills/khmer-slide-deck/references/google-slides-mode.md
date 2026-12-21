# Google Slides Mode (Khmer Beginner Deck)

Use this mode when the user wants a **shareable, team-editable Google Slides deck** instead of (or alongside) the default HTML deck.

---

## 1. Choose the Best Delivery Path

| Available Tools | Action |
| --- | --- |
| **Google Slides tool / plugin connected** | Create the presentation directly in Google Slides (16:9), set `Kantumruy Pro` font on all text boxes, place clean text-free images from `assets/images/`, and return the live link. |
| **No Google Slides integration** | Generate a clean 16:9 `.pptx` using the `pptx` skill (same design tokens + `Kantumruy Pro` + embedded `assets/images/`), then give the user 2-step import instructions: **Google Drive → Upload `.pptx` → Open with Google Slides → File → Save as Google Slides**. |

> **Why `.pptx` works well for Google Slides:** Google Slides natively includes **Kantumruy Pro** from Google Fonts, so Khmer stacked consonants (`ជើងអក្សរ`) and vowels render accurately once opened in Google Slides—even if local LibreOffice previews look slightly tight.

---

## 2. Google Slides Layout Rules (`16:9`, 10 × 5.625 in)

Reuse every visual token from [khmer-design-tokens.md](khmer-design-tokens.md):
- **Background:** `#FAF9F6`
- **Card fill:** `#FFFFFF` with `0.75pt` border `#E3E1D8`
- **Accent:** `#1F6E6C` (soft fill `#E6F2F1`)
- **Primary text:** `#1F2421`, secondary text: `#5B645F`
- **Font:** `Kantumruy Pro` everywhere (`Title 24–30pt`, `Body 14–16pt`, `Caption 10–11pt`, line spacing `1.25–1.35` so tall Khmer subscripts never clip)
- **Margins:** Keep at least `0.5 in` open on all four sides

---

## 3. Diagrams & Images for Google Slides

- **Keep images text-free** (same rule as HTML mode) so Khmer text stays sharp and editable inside Google Slides text boxes.
- **Simple flows & steps:** Build them as native Google Slides / `.pptx` rounded-rectangle shapes (`2–4px` corner radius) + clean line arrows so teammates can edit labels later.
- **Complex diagrams:** Insert clean high-res PNG illustrations (`assets/images/*.png`) without embedded Khmer labels.

---

## 4. Handoff Checklist

Before finishing a Google Slides deck:
- Confirm all slides use `Kantumruy Pro` and `lineSpacing >= 1.25`.
- Confirm zero fake stats/numbers and beginner-friendly Khmer phrasing.
- Give the user the file path or live Google Slides URL plus a 1-line note on any unverified visual rendering (`not verified in Google Slides UI`).
