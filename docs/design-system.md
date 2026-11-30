# Cook Lab Design System (v2.0 Canonical)

The complete visual, typographic, data-visualization, and publication standard for **Cook Lab** — David P. Cook's gynecologic-disease research lab at the Ottawa Hospital Research Institute (OHRI) and University of Ottawa.

This repository is the **canonical source of truth**. Edit specs, tokens, templates, and plotting libraries here directly.

---

## 1. Brand Identity & Voice

- **Tagline:** **Decode. Design. Deliver.** (Instrument Sans 600–700; uniform weight across all three words).
- **Mission line:** *Decode the biology of gynecologic disease to design new approaches for prevention, detection, and treatment.*
- **Voice:** Confident, ambitious, peer-to-peer. Active verbs, first-person plural ("we map", "we test", "we design"). Lead with concrete numbers rather than adjectives ("575,366 epithelial cells", not "a massive dataset").
- **Bans:** No emoji. No hype words ("revolutionary", "world-class", "cutting-edge"). No hedging ("we hope to / aim to / aspire to"). No decorative uppercase tracked mono eyebrows above headings.
- **Casing:** Sentence case for all headings and claims, stating the finding directly.
- **Conciseness:** Say it once. Never stack a redundant label above a heading that repeats the same words.
- **Mark:** Cluster graph adopted November 2026 — five cell states joined by four tapered edges, with the focal state in rust (`brand/make_brand.py` generates all SVG variants; keep existing outlined `cooklab` wordmark SVGs unchanged so `motion/` videos stay consistent).

---

## 2. Color System & High-Contrast Ink Floor

### Default Palette — Rust + Deep Navy

| Role | Token | Light Mode | Dark Ground (`#0A1120`) | Use |
|---|---|---|---|---|
| **Primary accent** | `--rust-500` / `--rust-400` | `#C2410C` | `#F07143` | Focal word/phrase in a heading, focal biological state in charts, cluster mark, inline links |
| **Primary ink** | `--color-text` | `#0F172A` (`#000000` print) | `#F8FAFC` | Headings, axis ticks, category labels, table values, direct annotations |
| **Secondary ink** | `--color-text-secondary` | `#1E293B` | `#E2E8F0` | Body prose, axis titles, list items |
| **Muted ink** | `--color-text-muted` | `#334155` | `#CBD5E1` | Captions, footnotes, subtitles (minimum readable contrast floor) |
| **Neutral data marks** | `--dv-dark` / `--dv-slate` | `#475569` / `#64748B` | `#94A3B8` | Background bars, reference cohorts, non-focal groups |
| **Rules & gridlines** | `--color-border-strong` / `--dv-grid` | `#CBD5E1` / `#E8EDF3` | `rgba(255,255,255,0.16)` | Thin Tufte table rules, subtle chart hairlines |
| **Canvas** | `--color-bg` / `--ground-dark` | `#FFFFFF` | `#0A1120` | Pure white for content slides, posters, reports, inside web pages; dark navy for title slides, dark poster mastheads, homepage hero |

### Strict Color Discipline

1. **Single-role rust restraint:** Rust is reserved strictly for what the reader should find first — one focal phrase per content heading, the focal cell state/condition in data, and the mark. Never double-use rust on both structural step badges (`01–08`) and focal headline words (use deep navy `#0F172A` or soft slate `#EEF2F6` for navigation anchors).
2. **High-contrast ink floor:** Never use faint `#94A3B8` or `#CBD5E1` for readable body text, chart axis labels, or captions. Readable text must be `#0F172A`, `#1E293B`, or `#334155` (`#000000` / `#0F172A` in journal manuscripts).
3. **Alternate palettes:** `Rust + Teal` (`#0D9488` secondary accent) and `Warm Research` (`#B95A36` + `#527974` on `#F0EEE9` for outreach/patient materials) are defined in `tokens/tokens.jsx`.

---

## 3. Typography (No Serif Alternative)

Cook Lab uses a strict three-typeface system (plus code mono). No serif alternative is used.

| Typeface | Weights | Roles |
|---|---|---|
| **Instrument Sans** | `400`, `500`, `600`, `700` | All display headings, slide/poster/report titles, section titles, KPI callouts, **and ALL numerals** (chart axis ticks, data values, table columns, micro-bars, step badges, page numbers — always set with `font-variant-numeric: tabular-nums`) |
| **IBM Plex Sans** | `400`, `500`, `600` + Italic | All running prose, captions, category labels, legends, author/affiliation lines, metadata |
| **Arial** | `400` (+ `700` on panel letters **only**) | **Journal manuscript figures exclusively** (Nature, Nature Genetics, Nature Medicine, Cell Press) |
| **JetBrains Mono** | `400`, `500` | **Code listings only.** Banned from eyebrows, tags, metadata bars, figure captions, and badges |

### Headline & Text Rules

- **Content headings (slides, posters, reports):** Equal-weight **Instrument Sans 600** with at most one **rust (`#C2410C`)** focal phrase naming the key takeaway (no underlines, no 300→600 weight jumps).
- **Title slides (default T3):** **Instrument Sans 400** base title (`#CBD5E1`) with **Instrument Sans 600 pure white (`#FFFFFF`)** emphasis on the focal phrase over a seamless full-bleed dark graphic (see `docs/slide-style.md`).
- **Italics:** Reserved exclusively for **gene symbols** (*FOXJ1*, *TP53*, *FOLR1*) and **species names** (*Homo sapiens*). Never italicize headings, quotes, or research questions.
- **Offline fonts:** Local `.ttf` files for Instrument Sans and IBM Plex Sans are bundled in `fonts/` (`fonts/fonts.css`) and auto-registered by `tokens/figures.R`.

---

## 4. Data Visualization Grammar (Principles-First)

Rather than picking mechanically from isolated chart cards, design every figure from five core principles:

1. **Integrated, coupled multi-track panels:** Whenever two or three readouts describe the same genes, samples, or states, link them on a shared axis instead of separating them into disconnected plots (e.g., 1:1 square histotype mean heatmap + within-group spread strip + RNA–protein ρ pill bars; or Hallmark heatmap + flush-aligned Δz lollipop; or whole-atlas UMAP + zoomed state UMAP).
2. **1:1 square matrices by default:** Heatmaps and aligned cohort metadata tracks default to **perfect 1:1 square cells** (`coord_fixed(1)` / `enforce_square_cells()`), never stretched rectangles. When numeric values sit inside heatmap cells, size cells generously so numbers breathe cleanly and pair them with proportional contrast tracks.
3. **Complex multi-lineage UMAPs without rainbow soup:** Replace default Python/Scanpy `tab20` / `Set3` rainbows with coherent, muted lineage families (`lab_atlas_lineages` in `tokens/palettes.R` & `cooklab_style.py`): warm ochre epithelium + glowing rust (`#C2410C`) focal state, slate-blue lymphoid family, sage-teal myeloid family, and warm plum-taupe stromal/vascular family.
   - **UMAP label rule:** Always use **pure black (`#000000`) direct text with a crisp white `shadowtext` halo** (`geom_umap_label()` in R, `umap_shadow_label()` in Python) — **never place light-shaded rectangular boxes behind UMAP labels**, and avoid bulky external legends by pairing direct labels with compact docked composition bars.
4. **Spatial tissue polygons without `viridis`:** Show intact tissue architecture in muted warm-neutral epithelial/stromal tones with crisp rust outlines/fills for the focal cell population, and replace Python-default `viridis` expression maps with the Cook Lab **warm-ivory-to-rust ramp** (`lab_spatial_rust`: `#FDECE0 → #F6B48E → #E3743D → #C2410C → #7A2204`, zero counts in `#EEF2F6`).
5. **Context-matched bar ends & visual weight:**
   - **Slides, posters, and HTML reports:** Stylized **pill-rounded horizontal bars** (`border-radius: 999px`) and Instrument Sans numeric callouts are welcome.
   - **Journal manuscripts:** Crisp square bar ends only, zero rounded bars, zero drop shadows, zero heavy panel frames.
   - **Technical/nuisance variables** (batch, TMT plex, contributing centre): Always encode in low-chroma warm neutrals (`#4A443C`, `#9A9082`, `#D6CFC4`) so they never visually compete with locked biological categories (`lab_histotypes`, `lab_muted8`, `lab_muted12`).

---

## 5. Journal Manuscript Figures (Nature & Cell Press)

Model composite structure on high-density *Nature* / *Nature Methods* multi-panel layouts (jigsaw asymmetric tiling across exact physical print width) paired with Cook Lab's restrained palettes and crisp ink.

### Non-Negotiable Print Rules (`theme_cooklab_pub()` / `apply_pub_style()`)

- **Physical widths (export 1:1 at final size, 450 dpi PNG or vector PDF):**
  - Single-column: **`85 mm`** (use spine-anchored direct labels on diverging bar charts to eliminate dead whitespace canyons).
  - 1.5-column: **`114 mm`**.
  - Full double-column: **`174 mm`** (max height `~170–180 mm`).
- **Strict *Nature* typography policy:**
  - **Arial only** (`5.5–7 pt` body/ticks/titles; never below `5 pt`).
  - **Bold weight is reserved STRICTLY for panel letters (`a`, `b`, `c`, ..., `i` at `8.5–8.8 pt` bold for *Nature*; `A`–`I` for *Cell Press*).**
  - **ZERO bold text anywhere else inside a *Nature* figure** — panel titles, axis titles, strip labels, legend titles, UMAP labels, and numeric annotations must all be regular (`plain` / `normal`) weight (italics for gene symbols only).
- **Ink & lines:** Pure `#000000` or `#0F172A` ink throughout (zero faint slate axis labels), crisp L-shaped classic axes (`0.25 pt` in R / `0.6 pt` in matplotlib), and one shared compact key whenever multiple panels encode the same biological groups.

---

## 6. Glass Mosaic, Imagery & Motion

- **Real lab data only:** Use real Xenium/Visium tissue maps, UMAPs, multiplex IF, H&E crops, and the **glass mosaic** (a real Xenium section rendered as glass tiles, one per cell, colored by cell type). Never use stock medical photography, glowing DNA helices, or AI sci-fi tropes.
- **Seamless integration:** On dark title slides and dark poster mastheads, let the mosaic or dark spatial image bleed edge-to-edge under a smooth directional scrim so text, speaker names, and affiliations sit organically on the canvas (never cut a mosaic mid-slide with a hard horizontal seam).
- **Motion:** Viewer-triggered by default; at most one subtle ambient shimmer loop on a web hero. Respect `prefers-reduced-motion`. Animated logo files live in `motion/`.
- **Iconography:** Lucide outline icons (`1.5` stroke, `currentColor`). No filled glyphs, no emoji.

---

## 7. Surface Guides & Code Libraries

- **Slides:** `docs/slide-style.md` + `templates/slides/`
- **Posters:** `docs/poster-style.md` + `templates/poster/`
- **Reports:** `docs/report-style.md` + `templates/report/report-template.html`
- **Letterhead:** `templates/letterhead/letterhead-template.html`
- **Website:** `docs/website-brief.md` + `web/index.html`
- **CSS / JS tokens:** `tokens/colors_and_type.css`, `tokens/tokens.jsx`, `tokens/primitives.jsx`
- **R plotting:** `tokens/palettes.R`, `tokens/figures.R`
- **Python plotting:** `tokens/cooklab_style.py`, `tokens/dataviz.json`
- **Master visual spec:** `spec/Cook Lab Design Spec.html` & `spec/Cook Lab - Design Spec.pdf`
