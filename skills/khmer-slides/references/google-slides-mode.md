# Google Slides Mode (Khmer Beginner Deck)

Use this mode when the user wants a **shareable, team-editable Google Slides deck** instead of (or alongside) the default HTML deck.

---

## 1. Choose the Best Delivery Path

| Available Tools | Action |
| --- | --- |
| **Google Slides tool / plugin connected** | Create the presentation directly in Google Slides (16:9), set `Kantumruy Pro` font on all text boxes, use supplied or hosted text-free images, and return the live link. |
| **No Google Slides integration** | Choose the PPTX exporter that best preserves editable Khmer and layout. If neither route can export, return editable slide copy and layout notes. For an exported 16:9 deck, embed the images, retain `Kantumruy Pro` and explain how to import it: **Google Drive → Upload `.pptx` → Open with Google Slides → File → Save as Google Slides**. |

> **Critical `.pptx` Warning:** Offline/headless `.pptx` viewers drop Khmer glyphs completely if the Khmer font is missing (leaving only English words and punctuation). **Google Slides** natively includes **Kantumruy Pro** from Google Fonts, so always verify Khmer rendering **inside Google Slides itself**—or export PNG slides from HTML for guaranteed pixel-perfect sharing.

---

## 2. Google Slides Layout Rules (`16:9`, 10 × 5.625 in)

Reuse either **Light Neutral** (default) or **Dark Tech Explainer** tokens from [khmer-design-tokens.md](khmer-design-tokens.md):
- **Light Neutral:** BG `#FAF9F6`, card `#FFFFFF` (`0.75pt` `#E3E1D8`), accent `#1F6E6C`, text `#1F2421` / `#5B645F`.
- **Dark Tech Explainer:** BG `#0D1520`, card `#151F2E` (`0.75pt` `#334155`), accents `#38BDF8` / `#34D399` / `#FBBF24` / `#FB7185`, text `#F1F5F9` / `#A3B1C2`.
- **Icons:** Always use **colored SVG/PNG icons** with high contrast — resolve currentColor to the actual theme hex before export.
- **Font:** `Kantumruy Pro` everywhere (`Title 24–30pt`, `Body 14–16pt`, `Caption 10–11pt`, line spacing `1.6–1.65` and check stacked marks after import)
- **Margins:** Keep at least `0.5 in` open on all four sides

---

## 3. Diagrams & Images for Google Slides

- **Keep images text-free** (same rule as HTML mode) so Khmer text stays sharp and editable inside Google Slides text boxes.
- **Simple flows & steps:** Build them as native Google Slides / `.pptx` rounded-rectangle shapes (`2–4px` corner radius) + clean line arrows so teammates can edit labels later.
- **Complex diagrams:** Insert clean high-res PNG illustrations (`assets/images/*.png`) without embedded Khmer labels.

---

## 4. Handoff Checklist

Before finishing a Google Slides deck:
- Confirm all slides use `Kantumruy Pro` and `line spacing ≥ 160%`.
- Confirm zero fake stats/numbers and beginner-friendly Khmer phrasing.
- Give the user the file path or live Google Slides URL plus a 1-line note on any unverified visual rendering (`not verified in Google Slides UI`).
