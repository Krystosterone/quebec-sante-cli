# Design brief: MSSS urgences history API landing page

Written by design-it. The product truth here also feeds PRODUCT.md. Fill
every section but Direction before checkpoint 1; fill Direction at
checkpoint 2. Every claim names its source.

## Scope

- Scope: surface: static history API landing page (`index.html`, built by `src/core/historyBuild.ts` and deployed to GitHub Pages at `https://krystosterone.github.io/quebec-sante-cli/`)
- Depth: redesign

| Surface | Route | Mode | Direction owner |
| --- | --- | --- | --- |
| API landing page | `/` (`site/index.html`) | Read (public-interest static API reference & archive catalog, confirmed in Q1–Q3) | impeccable new-work |

Note on owner selection: this is a public-interest open-data API reference page, not a commercial company website, so under design-it's mode rules `impeccable new-work` owns direction (`impeccable` 4.13.16 matches design-it; `taste-skill` 2.6 drift at `bada7b7` does not affect this surface).

## What must survive

- Routes and URLs:
  - `/` (`index.html`) at `https://krystosterone.github.io/quebec-sante-cli/` (`docs/archive-job.md:97,175`).
  - `api/v1/index.json` relative link (`src/core/historyBuild.ts:76`, `src/core/history.ts:9`).
  - `api/v1/urgences/<YYYY-MM>.json` contract unchanged (`src/core/historyBuild.ts:107`, `src/core/history.ts:10`).
  - `.nojekyll` file in `outDir` (`src/core/historyBuild.ts:111`).
  - External provenance links: `https://github.com/Krystosterone/quebec-sante-cli/tree/main/archive` and `https://www.donneesquebec.ca/` (`src/core/historyBuild.ts:72,82`).
- Forms and data:
  - Pure static build inside `buildApiSite(repo, outDir, opts)` in `src/core/historyBuild.ts` (run on GitHub Actions by `.github/workflows/pages.yml` on every hourly archive push, offline from MSSS).
  - Zero runtime backend, zero server cost, zero external build toolchain added to `package.json` (`AGENTS.md`, `package.json`).
  - All numbers, dates, months, and gaps rendered on `index.html` must come directly from `HistoryIndex` (and `UrgencesHistoryMonth[]`) produced at build time — never hardcoded dates or invented stats (`AGENTS.md`, `test/skills.test.ts`).
  - Existing tests in `test/history.test.ts` (including `existsSync(join(out, 'index.html'))` and offline synthetic-repo builds with small snapshot counts or empty archives) must stay green.
  - Any new source file used to build the landing page must be listed in `.github/workflows/pages.yml` `on.push.paths` so code edits trigger GitHub Pages deploys.
- Behavior:
  - Self-contained static API reference and archive catalog: build-time rendered coverage summary, gaps, monthly file links, schema, and `curl` / CLI examples (confirmed in Q2).
  - Light progressive JavaScript helpers only (copy-to-clipboard, year/month filtering); core reading and all links work cleanly with zero JavaScript, and the page never fetches multi-megabyte monthly JSON files on load (confirmed in Q2).
  - Primary focus on the MSSS `urgences` history JSON API, plus a compact `quebec-sante-cli` pointer section and clear public-health caveat: occupancy is not a wait time, official non-priority estimates live at `quebec.ca/SituationUrgences`, and emergencies call 911 or Info-Santé 811 (confirmed in Q1).
  - Page language is English (`lang="en"`), keeping official French MSSS terms verbatim (`Données Québec`, `Mise_a_jour`, `Gouvernement du Québec`, `urgences`) (confirmed in Q3).
  - Must render truthfully for edge cases: 0 snapshots (`first: null`, `last: null`, empty `months`), 1 snapshot, 0 gaps, 11+ gaps (including multi-month gaps), 35+ monthly files, and future growth (years of months).
  - Supports light and dark themes (`prefers-color-scheme` currently present in `src/core/historyBuild.ts:65`) unless the chosen world narrows the scene.
- Brand assets and pinned values:
  - None pinned yet. Official attribution text must remain accurate: Data © Gouvernement du Québec (MSSS), via Données Québec (`src/core/historyBuild.ts:81-82`, `README.md:118-119`).
  - Public-health accuracy rules from `.agents/skills/quebec-sante/references/answer-standard.md`: never imply occupancy is a wait time; never invent figures; report archive gaps honestly; timestamps are Québec local time (`Mise_a_jour`).
- Accessibility already met:
  - Body text contrast passes WCAG AAA in light (`#1a1a1a` on `#fff`, 17.4:1) and dark (`#eee` on `#111`, 16.4:1) (`before` Playwright audit).
  - Zero horizontal overflow at 390px and at 200% text scaling (`before` Playwright audit).
  - Keyboard Tab reaches every link in document order (`before` Playwright audit).

## Jobs

| Who | Situation | Job | How often | Device | Source |
| --- | --- | --- | --- | --- | --- |
| Developer or AI-agent builder | Discovers the API URL from `README.md`, `cli-urgences.md`, or `index.json` | Understand endpoints, schema v1 fields, caching rules (`complete`), and grab a working `curl` or `quebec-sante` command | First visit + occasional reference | Desktop (laptop/monitor) | `README.md`, `docs/archive-job.md`, `src/core/history.ts` |
| Data journalist, civic researcher, or health analyst | Looking for historical Québec ER crowding data that MSSS overwrites every hour | Verify what date range and months are archived, inspect coverage gaps before running analysis, and download specific `YYYY-MM.json` files | Periodic (project start or monthly) | Desktop, sometimes mobile | `archive/README.md`, `docs/archive-job.md#gaps`, `[hypothesis]` |
| Maintainer or contributor | Checking after a cron restart, backfill, or GitHub Pages deploy | Confirm latest snapshot timestamp, snapshot count, build timestamp, archive commit, and whether recent gaps closed | Weekly / after incidents | Desktop or phone | `docs/archive-job.md#monitoring` |
| Member of the public | Clicks the GitHub Pages link looking for Québec ER wait times | Understand this is historical open data (not a personal wait-time estimator), and see where official wait estimates (`quebec.ca/SituationUrgences`) or 911/811 live | Occasional | Mobile or desktop | `answer-standard.md`, confirmed in Q1 |

## Unique to this product

1. **Hourly snapshots MSSS itself overwrites:** MSSS publishes one live hourly ER CSV (`Releve_horaire_urgences_7jours_nbpers.csv`, Latin-1, CRLF) and overwrites it every hour; this archive preserves 22,998+ immutable historical snapshots from `2023-02-01` onward (`archive/README.md`, `site/api/v1/index.json`).
2. **Git-backed byte-for-byte provenance:** Every archived snapshot is a git commit in `archive/urgences/` storing MSSS's exact Latin-1 bytes unchanged (`.gitattributes -text`), traceable back to `archiveCommit` (`docs/archive-job.md`, `src/core/historyBuild.ts`).
3. **Self-hosted home cron + zero-MSSS GitHub Pages pipeline:** MSSS blocks GitHub Actions with HTTP 403, so a maintainer's home machine archives hourly to `main` and GitHub Pages compiles static monthly JSON directly from git history (`docs/archive-job.md`).
4. **Honest, first-class gap reporting:** Archive gaps (> 6 h without a snapshot) are computed deterministically and published in `api/v1/index.json` (`datasets.urgences.gaps`), including the 8,830-hour gap (`2025-11-01` to `2026-11-03`) between the imported `jlomako` 2023–2025 history and live archiving (`docs/archive-job.md#gaps`, `site/api/v1/index.json`).
5. **Compact columnar monthly JSON (schema v1):** One static JSON file per month (`api/v1/urgences/YYYY-MM.json`), storing an 8-element positional tuple (`HISTORY_FIELDS`) per facility per snapshot, keyed by stable MSSS permit number (`id`), covering ~120 Québec facilities across RSS regions (`src/core/history.ts`, `site/api/v1/urgences/2026-11.json`).
6. **Immutable vs active month caching contract:** Older months carry `"complete": true` so clients cache them indefinitely unless a backfill changes `snapshots`/`first`/`last` in `index.json`, while the latest month refreshes hourly (`src/core/history.ts`, `src/tools/urgencesHistorique.ts`).
7. **Québec local wall-clock timestamps (`Mise_a_jour`):** Every snapshot stamp (`YYYY-MM-DDTHH:MM`) is Québec local time verbatim from MSSS, not UTC (`src/core/history.ts`, `src/core/historyBuild.ts`).
8. **Facts-only / zero-triage public-health contract:** Powered by and paired with `quebec-sante-cli` (`urgences-historique`), which separates raw MSSS facts from `DERIVED` metrics, never converts stretcher occupancy into a personal wait time, and distinguishes *not archived* vs *not reporting* vs *absent* (`README.md`, `answer-standard.md`).
9. **Bilingual Québec institutional data:** Official facility names, establishments, and the 18 socio-sanitary regions (RSS 01–18, e.g., `Montréal`, `Capitale-Nationale`, `CHU SAINTE-JUSTINE`) preserve Québec French spelling and diacritics decoded from Latin-1 (`src/core/regions.ts`, `test/history.test.ts`).

## Pain points

| Finding or hypothesis | Evidence | Sources | Surface |
| --- | --- | --- | --- |
| **Finding (P1):** Dark-mode links fail WCAG AA contrast severely (~2.0:1) | Browser-default `#0000ee` (`rgb(0, 0, 238)`) links sit on `#111111` (`rgb(17, 17, 17)`) background, nearly illegible | `before-dark-1440.png`, Playwright computed-style check, `src/core/historyBuild.ts:64-68` | `/` |
| **Finding (P1):** Wrong HTML language attribute (`lang="fr"` on English text) | `<html lang="fr">` declared while all rendered text is English (WCAG 3.1.1) | `src/core/historyBuild.ts:58`, Playwright DOM check | `/` |
| **Finding (P2):** Live archive catalog and coverage gaps are hidden | `index.json` holds 35 monthly files and 11 documented gaps (including an 8,830 h gap), yet `index.html` prints only an unformatted `22998 snapshots` line and an unlinked `YYYY-MM.json` placeholder | `src/core/historyBuild.ts:75-80`, `site/api/v1/index.json` | `/` |
| **Finding (P2):** No usable API reference or quickstart | Visitors cannot see the 8 `HISTORY_FIELDS`, JSON response shape, `complete` caching rule, or copyable `curl` / `quebec-sante urgences-historique` commands without opening raw JSON or leaving the site | `src/core/historyBuild.ts`, `docs/archive-job.md`, `cli-urgences.md` | `/` |
| **Finding (P2):** Missing semantic landmarks and cramped inline links | Zero `<header>`, `<nav>`, `<main>`, or `<footer>` landmarks; all 3 links are 19px tall inline text | Playwright DOM audit, `src/core/historyBuild.ts:70-84` | `/` |
| **Finding (P3):** Bare placeholder visual craft with zero hierarchy or identity | 30-line unstyled `system-ui` page (`before-light-1440.png`); fails specificity and polish expectations (user request: "refine the API landing page to something a bit more prettier but still very professional and polished") | `before-light-1440.png`, `before-dark-1440.png`, user request | `/` |

## Accessibility baseline

| Check | Before | Source |
| --- | --- | --- |
| Body-text contrast | Pass — `#1a1a1a`/`#fff` (17.4:1), `#eee`/`#111` (16.4:1), muted `#5c5c5c`/`#fff` (6.7:1), `#aaa`/`#111` (8.2:1). **FAIL on dark links:** `#0000ee` on `#111` (~2.0:1) | Playwright computed styles + `before-dark-1440.png` |
| Keyboard path through each main job | Partial — Tab reaches all 3 links in reading order, but there is no skip link, no section landmarks (`main`/`nav`/`footer`), and no direct access to monthly endpoints | Playwright keyboard Tab audit |
| Focus visibility | Browser default `1px auto` outline only; no custom high-contrast `:focus-visible` ring | Playwright keyboard audit |
| 44px targets | Fail for touch — all 3 links are 19px high inline text | Playwright bounding-box audit |
| 200% zoom | Pass — 0px horizontal overflow at 390px with root font doubled to 32px | Playwright zoom check |
| Reduced motion | N/A before (no animations, no `@media (prefers-reduced-motion)` rule) | CSS rules inspection |

## Success measures

- A developer or researcher understands what the API serves, its live coverage window (`first` to `last`, snapshot count, and gaps), and can open `api/v1/index.json` or any monthly file within 1 click from the first viewport or catalog.
- Every number, month link, gap span, build timestamp, and commit hash renders dynamically from `HistoryIndex` / `UrgencesHistoryMonth[]` with zero hardcoded dates and graceful handling of 0 snapshots, 0 gaps, and 35+ months (`npm test` + `break-ui` worst-case verification).
- 0 WCAG AA contrast failures across light and dark (if both ship) at 1440, 1024, 768, and 390px, including links, muted labels, code blocks, and badges; valid `lang` attribute; semantic landmarks (`header`, `nav`, `main`, `footer`); visible `:focus-visible` rings; ≥ 44px touch targets on primary interactive controls; 0px horizontal overflow at 390px and 200% zoom.
- `impeccable detect --json` reports 0 unresolved mechanical issues on generated HTML, and independent finish-reviewer disposition is `ship`.
- Static output stays lean, self-contained, and zero-cost on GitHub Pages (`buildApiSite` remains offline-deterministic and `.github/workflows/pages.yml` triggers on landing-page edits).

## Decisions settled at checkpoint 1

- **Scope & framing (Q1, confirmed):** Primary focus on the MSSS `urgences` history JSON API (endpoints, coverage, gaps, schema, monthly downloads), plus a compact `quebec-sante-cli` section and public-health caveat (occupancy is not a wait time; `quebec.ca/SituationUrgences` for official non-priority estimates; 911 / Info-Santé 811 for care).
- **Interactivity (Q2, confirmed):** Self-contained static API reference and archive catalog in Read mode. Build-time rendered data, light progressive JS helpers only (copy buttons, year/month filter), zero JS required for core reading, no multi-megabyte month JSON fetches on page load.
- **Language (Q3, confirmed):** English (`lang="en"`), keeping official French MSSS names verbatim (`Données Québec`, `Mise_a_jour`, `Gouvernement du Québec`, `urgences`).

## Open questions

| Question | What would answer it | Who can answer |
| --- | --- | --- |
| **Q4 — Self-hosted / system font vs bundled web font:** Resolved in Direction/System phase; keep zero third-party runtime dependencies or self-host any display/reading font directly inside the generated static `site/` directory. | Direction / System phase | Agent (within static-site constraints) |

## Validation plan

Not applicable unless the operator wants usability sessions after GitHub Pages deploys; if desired later, run 3 think-aloud tasks (find latest snapshot & major gap, download a specific month JSON, copy a working `urgences-historique` or `curl` call) with 5 developers/researchers.

## Direction

Filled at checkpoint 2 (operator selected Direction 1: **Archival Field Index**).
This file is a design document: keep it out of every file the site serves.

- Owner: impeccable new-work (Read mode, code-led)
- Re-deals and their reasons: none (accepted on first hand)
- Alternatives shown: Statistical Yearbook (Impeccable's Pick), Lexicon Margin & Plate (`rw-lexicon-shoulder-and-plate`, competitive), Graphite Spec Console (`digital-design-canon-dark-first-developer-console`, competitive), The usual (standing exit); declined challengers disclosed with kept raises (Exposure Zone Sheets, Cutting Bench Rail, Tensegrity Strut Diagram, Daylight Time Section).

### Direction contract

- **THESIS:** The MSSS `urgences` history API landing page reads like an authoritative Canadian archival specimen register — pairing a crisp rag-paper and deep forest-slate editorial frame with an honest, continuous 2023–present coverage timeline and completeness-stamped monthly file catalog — refusing both generic dark developer-docs templates and bare server index listings.
- **OWN-WORLD:** Cool mineral-spruce archival paper light ground (`#F2F5F3`) and deep spruce-charcoal dark ground (`#0F1513`) derived from one calibrated neutral ramp; forest-slate structural frame and primary links (`#19543B` light / `#6EC49C` dark); archival ochre (`#8D4008` light / `#F0B45A` dark) reserved strictly for archive gaps (> 6 h) and public-health caveats; explicit non-color geometric status marks (solid dot = Complete, hollow ring = Active, dashed/hatched bar = Gap > 6 h, hollow square = Absent); `Source Serif 4` archival display headings paired with `Public Sans` calm reading prose and `JetBrains Mono` tabular data/code.
- **STORY:** A developer, researcher, or maintainer arrives, verifies archive health, span, and major gaps in the first viewport, opens `api/v1/index.json` or copies the base URL / `curl` / `quebec-sante` command in one click, browses and filters monthly `YYYY-MM.json` downloads by completeness and year, inspects schema v1 fields and caching rules, and understands clearly that occupancy is not a wait time (with 911 / Info-Santé 811 / Québec.ca pointers).
- **FIRST VIEWPORT:** Archival masthead bar above a two-column Read shell: sticky left contents rail (`Overview`, `Endpoints`, `Coverage & gaps`, `Monthly archive`, `Schema v1`, `CLI & caveats`) beside a calm 65ch reading column opening with the title, direct one-paragraph explanation, primary `Open api/v1/index.json` button + copyable API base URL, a compact four-step provenance strip (`MSSS CSV → git archive → static JSON → CLI`), a live Archive Ledger strip (snapshots, span, months, gaps, latest capture, commit), and the continuous horizontal archive continuity/gap bar visible above or at the fold.
- **FORM:** Grounded candidate 6 (Print Field Guide / Archival Specimen Index), ordered-list position 6 of 7, `seed:7adaca861082a648`, raised with four named disciplines: calibrated neutral tonal ramp & hatched gap pattern (*Exposure Zone Sheets*), non-color geometric status marks (*Cutting Bench Rail*), four-step architectural provenance flow (*Tensegrity Strut Diagram*), and continuous horizontal time-section continuity bar (*Daylight Time Section*).
- **FINISH:** "unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance"
- **Signature move:** Completeness-stamped monthly archive catalog (`Complete` immutable vs `Active` live-updating, with geometric status marks) anchored by a proportional horizontal archive continuity bar that renders archived stretches solid and missing spans (> 6 h) visibly withdrawn/hatched across the entire archive timeline.
- **Honest risk:** Forest-slate archival restraint can feel too quiet if typographic scale, hairline structure, tabular figures, and the continuity bar do not carry clear visual weight.
