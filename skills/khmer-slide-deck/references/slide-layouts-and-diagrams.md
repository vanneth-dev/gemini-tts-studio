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

---

## 2. Clean Diagram Rules (HTML / Inline SVG)

Prefer **HTML/CSS flexbox/grid cards + minimal inline SVG arrows** over giant complex raw SVGs. That way Khmer text wraps cleanly and renders with `Kantumruy Pro` without clipping.

- **Keep diagrams simple:** Max **3–5 nodes** per diagram. If a process has 8 steps, split it into two slides (`Part 1` and `Part 2`).
- **Clear direction:** Flow left → right (or top → bottom) consistently.
- **Label every arrow** when helpful with 1–2 simple Khmer words (e.g., `ផ្ញើ`, `រក្សាទុក`, `ឆ្លើយតប`).
- **Color sparingly:** Use `--accent-soft` fill + `--accent` border on **only 1–2 focus nodes** so the reader's eye lands in the right spot first.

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
