# Slide Layouts, Diagrams & Image Prompts

Pick varied layouts across consecutive slides so the deck feels thoughtfully designed and easy to scan.

---

## 1. Layout Archetypes (Pick the Best Fit Per Slide)

| Archetype | Best For | Structure |
| --- | --- | --- |
| **A. Hero Cover** | Slide 1 (Title) | Left: badge + bold title + 1-line subtitle. Right: clean `1:1` or `4:3` editorial illustration. |
| **B. Split Concept** | Explaining 1 idea + analogy | Left (55%): 2–3 short points + analogy box. Right (45%): illustration or mini labeled visual. |
| **C. Horizontal Flow Diagram** | Processes, pipelines, "How it works" | Top: slide title. Center: 3–4 connected clean cards with arrows (`→`). Bottom: 1-line takeaway bar. |
| **D. Step-by-Step Grid** | Tutorials, checklists, setup steps | 2×2 or 1×3 numbered cards (`01`, `02`, `03`) with short action titles + 1-line explanation each. |
| **E. Do vs Don't Comparison** | Common mistakes, best practices | 2 equal columns: left muted `--ok` (`គួរធ្វើ`), right muted `--warn` (`ជៀសវាង`). Max 3 paired rows. |
| **F. Annotated Visual / Hub** | Architecture or "key parts" | Center: clean SVG hub/layers diagram. Short labels connected with straight lines. |
| **G. Real-World Mini Example** | Concrete walkthrough | Clean framed input → arrow → output card pair so beginners immediately *see* the result. |
| **H. Recap & Action Checklist** | Final slide | 3 crisp summary takeaways + 1 small "ជំហានបន្ទាប់" (next step) box. |
| **I. Roadmap Overview (`#01–#07`)** | Tech / course intro | Two-column numbered cards with colored inline SVG icon chips + short titles; last dashed card highlights the core lesson. |
| **J. Ratio / Progress Bar** | Mindset, time split, rules | Full-width pill progress bar showing a verified proportion with source and units + 2 clean explanation columns below + 1 warning/tip callout. |
| **K. Debug / Terminal Console** | Coding errors, CLI guides | Framed window with 3 subtle dots (`#FB7185`, `#FBBF24`, `#34D399`), monospace red error line → green `[FIXED]` line, paired with a calm encouragement note below. |
| **L. Quiz (`Option A` vs `Option B`)** | Active recall / engagement | 2 side-by-side choice cards with clear pill badges, visible check/X SVG icons, passive vs active label, and a concise answer takeaway bar underneath. |
| **M. Next-Part Series Teaser** | Multi-part tutorials | Compact numbered recap chips (`01`–`07`) at top, highlighted `NEXT: PART 2` preview card (with mini code snippet if coding), and clean `Save / Comment / Follow` line in footer. |

### Upgrades Over Typical Dark Tech Slides
- **Generous breathing room:** Keep card padding `20px–24px` and avoid dense neon borders on every element — only accent **1 focus card** per slide so the reader's eye lands immediately.
- **No black icons on dark cards:** Always use colored inline SVG stroke icons inside `36×36` bordered chips.
- **Bigger, calmer Khmer body:** Keep Khmer body `18px–21px`, `line-height: 1.6`, and cap each card at 1–2 short lines.
- **Clear header rhythm:** Eyebrow pill (2–4 English or Khmer words) → bold Khmer title → main visual → 1-line takeaway bar → clean footer (`@handle · role` on left, `Part / Page` on right).

---

## 2. Clean Diagram Rules (HTML / Inline SVG)

Prefer **HTML/CSS flexbox/grid cards + minimal inline SVG arrows** over giant complex raw SVGs. That way Khmer text wraps cleanly and renders with `Kantumruy Pro` without clipping.

- **Keep diagrams simple:** Max **3–5 nodes** per diagram. If a process has 8 steps, split it into two slides (`Part 1` and `Part 2`).
- **Clear direction:** Flow left → right (or top → bottom) consistently.
- **Label every arrow** when helpful with 1–2 simple Khmer words (e.g., `ផ្ញើ`, `រក្សាទុក`, `ឆ្លើយតប`).
- **Color sparingly:** Use `--accent-soft` fill + `--accent` border on **only 1–2 focus nodes** so the reader's eye lands in the right spot first.

### Drop-in slide bodies for the template
Use either inside a slide between its heading and footer. Keep explanatory text outside code. Reserve arrows for actions, keep dependencies in reading order and split branches before lines cross.

Dark Tech
```html
<div class="slide-body split">
  <div><h3>បង្ហាញលទ្ធផល</h3><p>បូកលេខទាំងពីរ រួចបង្ហាញចម្លើយក្នុងកុងសូល។</p></div>
  <div class="terminal">
    <svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 5l7 7-7 7M13 19h7"/></svg>
    <pre lang="en">console.log(2 + 3)</pre>
    <div>លទ្ធផល៖ ៥</div>
  </div>
</div>
```

Light Neutral
```html
<div class="slide-body">
  <div class="grid-2">
    <div class="card-warn"><h3>ជៀសវាង</h3><p>កុំចម្លងកូដទាំងមូលដោយមិនសាកល្បង។</p></div>
    <div class="card-ok"><h3>សាកល្បង</h3><p>ប្ដូរលេខមួយ ហើយទាយចម្លើយមុនពេលដំណើរការកូដ។</p></div>
  </div>
</div>
```

### Mini Flow Pattern (Reusable)
```html
<div class="flow-row">
  <div class="flow-node">
    <span class="step-tag">01</span>
    <h3>អ្នកប្រើ</h3>
    <p>បញ្ចូលសំណើ</p>
  </div>
  <div class="flow-arrow" aria-hidden="true">→</div>
  <div class="flow-node is-focus">
    <span class="step-tag">02</span>
    <h3>ប្រព័ន្ធ</h3>
    <p>ដំណើរការនិងរៀបចំ</p>
  </div>
  <div class="flow-arrow" aria-hidden="true">→</div>
  <div class="flow-node">
    <span class="step-tag">03</span>
    <h3>លទ្ធផល</h3>
    <p>បង្ហាញចម្លើយច្បាស់</p>
  </div>
</div>
```

---

## 3. `image-generator` Prompt Rules

AI image generators often distort Khmer letters. **Always keep images text-free** and add Khmer titles/labels in HTML/CSS next to or below the image.

### Standard Clean Editorial Prompt Template
```text
Clean minimalist modern flat editorial illustration explaining [SIMPLE VISUAL METAPHOR],
soft warm off-white background (#FAF9F6), muted deep teal (#1F6E6C) and soft sage accents
with warm charcoal linework (#1F2421), generous whitespace, calm friendly educational style,
crisp geometric shapes, subtle shading, NO text, NO letters, NO numbers, NO watermarks,
NO logos, 4:3 aspect ratio.
```

### Good Visual Metaphors for Beginners
- **API / Connection:** Two neat workstations connected by a glowing teal bridge cable passing a neat parcel.
- **Database / Storage:** Clean organized filing shelves with softly colored folders and a magnifying glass.
- **Workflow / Automation:** Three tidy stepping stones or gears smoothly moving a paper note from left to right.
- **Security / Safety:** A calm minimal shield or padlock protecting a small house/laptop icon.
- **AI / Assistant:** A friendly geometric robot helper handing a tidy checklist card to a learner.

### Image Consistency Checklist
- Generate all images for one deck using the **same palette and linework style**.
- Keep image aspect ratio matching its container (`4:3` or `1:1`) with `object-fit: contain` or `cover` inside a clean `4px`-radius frame.
- Use descriptive filenames (`hero.png`, `analogy-flow.png`, `example.png`) inside `assets/images/`.
