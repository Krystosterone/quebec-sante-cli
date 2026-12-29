---
name: MSSS urgences history API
description: Archival Field Index design system for the static Québec ER history JSON API reference and archive catalog.
colors:
  mineral-ground: "#f2f5f3"
  specimen-sheet: "#fbfcfb"
  spruce-tint: "#e6ece8"
  spruce-wash: "#d9e2dc"
  spruce-masthead: "#163529"
  spruce-ink: "#14221d"
  spruce-secondary: "#3c4f47"
  spruce-muted: "#4f6159"
  spruce-hairline: "#d3ddd7"
  spruce-rule: "#b1c0b7"
  spruce-control-border: "#74857c"
  forest-accent: "#19543b"
  forest-accent-hover: "#113e2b"
  forest-soft: "#dcebe3"
  cerulean-active: "#184e70"
  cerulean-active-bg: "#e0edf6"
  ochre-gap: "#8d4008"
  ochre-gap-bg: "#fdf4e7"
  ochre-gap-border: "#d79e63"
  dark-ground: "#0f1513"
  dark-sheet: "#151d1a"
  dark-subtle: "#1c2622"
  dark-masthead: "#0b110f"
  dark-ink: "#eaefe9"
  dark-secondary: "#b4c2ba"
  dark-muted: "#93a59b"
  sage-accent: "#6ec49c"
  sky-active: "#78bde8"
  amber-gap: "#f0b45a"
typography:
  display:
    fontFamily: "\"Source Serif 4\", Georgia, \"Times New Roman\", serif"
    fontSize: "2.1rem"
    fontWeight: 700
    lineHeight: 1.18
    letterSpacing: "-0.025em"
  headline:
    fontFamily: "\"Source Serif 4\", Georgia, \"Times New Roman\", serif"
    fontSize: "1.45rem"
    fontWeight: 600
    lineHeight: 1.25
    letterSpacing: "-0.015em"
  title:
    fontFamily: "\"Public Sans\", -apple-system, BlinkMacSystemFont, \"Segoe UI\", sans-serif"
    fontSize: "1.08rem"
    fontWeight: 600
    lineHeight: 1.35
  body:
    fontFamily: "\"Public Sans\", -apple-system, BlinkMacSystemFont, \"Segoe UI\", sans-serif"
    fontSize: "1rem"
    fontWeight: 400
    lineHeight: 1.6
  label:
    fontFamily: "\"Public Sans\", -apple-system, BlinkMacSystemFont, \"Segoe UI\", sans-serif"
    fontSize: "0.8125rem"
    fontWeight: 600
    lineHeight: 1.4
  code:
    fontFamily: "\"JetBrains Mono\", ui-monospace, SFMono-Regular, Menlo, Consolas, monospace"
    fontSize: "0.82rem"
    fontWeight: 400
    lineHeight: 1.55
    fontFeature: "\"tnum\""
rounded:
  sm: "4px"
  md: "8px"
  pill: "999px"
spacing:
  xs: "4px"
  sm: "8px"
  md: "16px"
  lg: "24px"
  xl: "36px"
  xxl: "48px"
components:
  button-primary:
    backgroundColor: "{colors.forest-accent}"
    textColor: "#ffffff"
    typography: "{typography.label}"
    rounded: "{rounded.md}"
    padding: "0 18px"
    height: "44px"
  button-primary-hover:
    backgroundColor: "{colors.forest-accent-hover}"
    textColor: "#ffffff"
  button-secondary:
    backgroundColor: "{colors.specimen-sheet}"
    textColor: "{colors.spruce-ink}"
    typography: "{typography.label}"
    rounded: "{rounded.md}"
    padding: "0 18px"
    height: "44px"
  filter-chip:
    backgroundColor: "{colors.specimen-sheet}"
    textColor: "{colors.spruce-secondary}"
    typography: "{typography.label}"
    rounded: "{rounded.pill}"
    padding: "0 12px"
    height: "38px"
  filter-chip-active:
    backgroundColor: "{colors.forest-accent}"
    textColor: "#ffffff"
  status-pill-complete:
    backgroundColor: "{colors.forest-soft}"
    textColor: "{colors.forest-accent}"
    typography: "{typography.label}"
    rounded: "{rounded.pill}"
    padding: "2px 9px"
  status-pill-active:
    backgroundColor: "{colors.cerulean-active-bg}"
    textColor: "{colors.cerulean-active}"
    typography: "{typography.label}"
    rounded: "{rounded.pill}"
    padding: "2px 9px"
  status-pill-gap:
    backgroundColor: "{colors.ochre-gap-bg}"
    textColor: "{colors.ochre-gap}"
    typography: "{typography.label}"
    rounded: "{rounded.pill}"
    padding: "2px 9px"
---

# Design System: MSSS urgences history API

## Overview

**Creative North Star: "The Archival Field Index"**

The interface frames Québec's historical emergency-room open data like a calm Canadian archival specimen register rather than a SaaS marketing site or a bare server index. A deep forest-spruce masthead and a sticky contents rail own the frame, while a crisp mineral-tinted reading column carries documentation, live archive counts, and downloadable monthly JSON files at high legibility in both light and dark scenes.

Every visual choice prioritizes provenance and missing-data honesty. Color and geometry carry semantic state only: solid forest-slate for archived continuity and immutable complete months, cerulean hollow rings for live active months, muted dashed borders with half-filled marks for facilities not reporting, and archival ochre strictly for coverage gaps over 6 hours and public-health caveats. We reject dark-console neon glows, warm beige-cream reflex grounds, left-stripe accent callouts, card grids, and decorative entrance motion.

**Key Characteristics:**
- Self-hosted variable WOFF2 typography (`Source Serif 4`, `Public Sans`, `JetBrains Mono`) with full French diacritic coverage and zero third-party requests.
- Calibrated mineral-spruce neutral ramp with automatic `prefers-color-scheme` light/dark parity and an explicit theme switcher.
- Flat, hairline-ruled elevation where only the proportional SVG archive continuity plate carries a heavier specimen frame.
- Non-color geometric status marks paired with color so every archive and missing-data state stays legible in grayscale.
- Progressive enhancement: all reading content, file links, gaps, and schema references work cleanly with zero JavaScript.

## Colors

A disciplined spruce-tinted neutral scale anchored by deep forest-slate framing, with cerulean and archival ochre reserved strictly for semantic states.

### Primary
- **Forest Accent** (`#19543b` light / `#6ec49c` dark): Primary actions, inline links, active filter pills, covered timeline stretches, and `Complete` month stamps.
- **Spruce Masthead** (`#163529` light / `#0b110f` dark): Full-width top archival header band framing the document shell.

### Secondary
- **Cerulean Active** (`#184e70` light / `#78bde8` dark): Exclusively marks the current `Active` monthly file that still receives hourly appends.

### Tertiary
- **Archival Ochre** (`#8d4008` light / `#f0b45a` dark): Strictly reserved for archive gaps (> 6 h), hatched timeline breaks, and the public-health caveat notice.

### Neutral
- **Mineral Ground** (`#f2f5f3` light / `#0f1513` dark): Cool spruce-tinted page field.
- **Specimen Sheet** (`#fbfcfb` light / `#151d1a` dark): Elevated panels, tables, and footer surface.
- **Spruce Tint & Wash** (`#e6ece8` / `#d9e2dc` light; `#1c2622` / `#25332d` dark): Recessed table headers, inline code chips, and code wells.
- **Spruce Ink Scale** (`#14221d`, `#3c4f47`, `#4f6159` light; `#eaefe9`, `#b4c2ba`, `#93a59b` dark): Tinted high-contrast primary, secondary, and metadata inks (all ≥ 4.5:1 WCAG AA; measured minimum 6.3:1 light, 6.6:1 dark).
- **Hairline Rules** (`#d3ddd7`, `#b1c0b7`, `#74857c` light; `#25332d`, `#364941`, `#5b7569` dark): Structural borders and interactive control edges.

### Named Rules
**The Ochre-for-Absence Rule.** Never use archival ochre for decoration, links outside caveats, or routine emphasis; readers must recognize ochre immediately as a gap in the record or a public-health warning.

**The Geometric-Redundancy Rule.** Pair every semantic color pill with its own distinct geometric mark (solid dot for Complete, hollow ring for Active, dashed bar for Not archived, half-filled circle for Not reporting, hollow square for Absent) so meaning survives without color.

## Typography

**Display / Body / Code Fonts:** `Source Serif 4` (display headings), `Public Sans` (UI and prose), and `JetBrains Mono` (code, paths, timestamps, and numeric tuples), all self-hosted in `assets/fonts/` with Latin and Latin-Ext subsets.

### Hierarchy
- **Display (`h1`)** (`Source Serif 4`, 700, 2.1rem desktop / 1.75rem mobile, line-height 1.18, tracking `-0.025em`, `text-wrap: balance`): Page title only.
- **Headline (`h2`)** (`Source Serif 4`, 600, 1.45rem desktop / 1.3rem mobile, line-height 1.25, tracking `-0.015em`): Major reference sections separated by top hairline dividers.
- **Title (`h3`)** (`Public Sans`, 600, 1.08rem, line-height 1.35): Subsections such as quickstart and monthly JSON shape.
- **Body (`p`, `.lead`)** (`Public Sans`, 400, 1rem body / 1.1rem lead, line-height 1.6, max measure `66ch`): Calm documentation prose.
- **Label & Metadata** (`Public Sans`, 500–600, 0.8125rem–0.875rem, minimum floor ≥ 12.5px): Navigation links, table headers, ledger labels, and status pills.
- **Code & Tabular Data** (`JetBrains Mono`, 400–500, 0.82rem–0.86rem, `font-variant-numeric: tabular-nums`): Endpoints, timestamps, commit hashes, file sizes, and JSON blocks. Avoid `font-weight: 600` on monospace so browsers never synthesize faux bold.

## Layout

A two-column Read shell centered within `74rem` (`20px` side gutters desktop, `16px` mobile): a `13.5rem` sticky left contents rail (`gap: 44px`) beside a `54rem` max-width reading column whose prose stays capped at `66ch`. Section rhythm uses generous top separation (`48px` margin + `36px` padding above a 1px divider) with tighter internal grouping (`12px–22px`).

Breakpoints adapt structurally rather than shrinking text:
- **`< 1024px`:** Sticky left rail converts into a horizontal scrollable jump strip; hidden rail build metadata shifts into an inline provenance line above the pipeline.
- **`< 768px`:** External masthead links hide (kept in prose and footer); multi-column prose tables (`Endpoints`, `Missing-data state`, `Schema v1`) stack cleanly via `.table-stack` with `data-label` headings; 4-step pipeline and 6-cell ledger move to 2 columns.
- **`< 560px`:** Intermediate year ticks hide on the continuity bar so start/end anchors never collide.
- **`< 480px`:** Pipeline and ledger stack to 1 column with downward-rotated SVG arrows; masthead schema badge hides to keep the top bar single-row.

## Elevation & Depth

**Flat with hairline tonal layering — no drop shadows.** Elevation comes strictly from stepping between Mineral Ground (`#f2f5f3`), Specimen Sheet (`#fbfcfb`), and Spruce Tint (`#e6ece8`) bounded by 1px hairline rules (`--border-subtle` for routine containers, `--border-strong` for framed plates and table bounds).

**The Single-Plate Framing Rule.** Keep structural strips (`.pipeline`) and data tables open-ruled with top and bottom hairlines so the Continuity Plate stands out as the primary bordered specimen figure in the first viewport.

## Shapes

Restrained rectangular geometry on a 4px spacing grid: `4px` corners for inline code tags, copy buttons, and the continuity SVG; `8px` corners for buttons, panels, and notices; `999px` pill radii strictly for status badges and filter chips. Interactive icons are authored inline SVGs (`13px–20px`, consistent `1.5px` stroke, round caps/joins).

## Components

### Primary & Secondary Buttons (`.btn-primary`, `.btn-secondary`)
Crisp 44px-tall rectangular controls (`8px` radius, `0 18px` padding) built for reliable touch and keyboard use. Hover styles are gated behind `@media (hover: hover) and (pointer: fine)`; `:active` applies `transform: scale(0.97)` over `140ms var(--ease-out)` (removed under `prefers-reduced-motion`); `:focus-visible` draws a 2px offset `--focus-ring`; `:disabled` reduces opacity to `0.5`.

### Endpoint Copy Bar (`.endpoint-copy-bar`)
Split inline field holding the API base URL (truncated cleanly with `text-overflow: ellipsis` on narrow widths) beside a 44px `Copy URL` action that swaps to a check SVG and `Copied` soft-accent state with polite `aria-live` announcement.

### Archive Continuity Plate (`.continuity-plate` — Signature Component)
A bordered specimen `<figure>` containing a proportional `<svg viewBox="0 0 1000 24">` timeline. Solid `--accent` rectangles represent archived stretches; diagonal SVG `<pattern>` hatched rectangles over `--status-gap-bg` with `--status-gap-border` mark every gap over 6 hours. Every segment is drawn at true time scale, so dates line up with the year ticks; never widen a segment to make it visible. A gap too narrow to see gets a short fixed-width mark on the top edge instead, with its own legend entry. Bottom-edge hairline notches align to spaced year ticks; `<title>` elements expose exact span tooltips.

### Completeness-Stamped Monthly Catalog (`#archive`)
Progressive year and completeness (`Any status` / `Complete` / `Active`) filter chips (`38px` pills, `aria-pressed`) above a hairline-ruled `.table-compact` listing newest-first `YYYY-MM.json` downloads, geometric status pills, tabular snapshot counts, spans, and uncompressed byte sizes, with an expand button beyond 12 rows and an explicit empty-filter state.

### Public-Health Caveat Notice (`.notice-caveat`)
Full 1px ochre-bordered notice (`#d79e63` light / `#6f491c` dark) over a soft ochre wash (`#fdf4e7` / `#24190c`) with an authored circle-info SVG leading icon — never a one-sided accent stripe — presenting 911, Info-Santé 811, non-wait-time guidance, and the canonical `quebec.ca/SituationUrgences` link.

## Do's and Don'ts

### Do:
- **Do** derive every rendered count, timestamp, monthly link, gap span, and sample JSON excerpt directly from build-time archive data (`HistoryIndex` and `UrgencesHistoryMonth`).
- **Do** keep `font-variant-numeric: tabular-nums` on every count, timestamp, duration, commit hash, and numeric table column.
- **Do** keep core reading, links, gaps, and monthly downloads working with zero JavaScript, adding interactive helpers progressively.
- **Do** preserve `≥ 4.5:1` contrast across both light and dark themes, gating hover feedback behind `@media (hover: hover) and (pointer: fine)`.

### Don't:
- **Don't** add eyebrows/kickers above headings, decorative section numbers (`01 / 02`), one-sided left border stripes on rounded boxes, drop shadows on cards, or page-load entrance animations.
- **Don't** hardcode archive dates, gap spans, or fabricated hospital measurements in the landing page template.
- **Don't** reuse the cerulean `Active` status token or hollow ring for `Not reporting`, or use ochre outside gaps and public-health warnings.
- **Don't** introduce third-party CDN fonts or runtime JavaScript frameworks into the static `site/` output.
