/**
 * Static landing page and API reference rendered into `<outDir>/index.html`
 * alongside `api/v1/index.json` and `api/v1/urgences/<YYYY-MM>.json`.
 *
 * Pure and offline-deterministic: every displayed figure, timestamp, monthly
 * download link, and archive gap comes from `HistoryIndex` and build metadata.
 */
import {
  DEFAULT_HISTORY_API_URL,
  GAP_HOURS,
  HISTORY_FIELDS,
  hoursBetween,
  type HistoryField,
  type HistoryGap,
  type HistoryIndex,
  type HistoryMonthEntry,
} from './history';

export interface LandingSampleDocument {
  month: string;
  complete: boolean;
  source: string;
  snapshot: string;
  facility: {
    id: string;
    name: string;
    establishment: string;
    regionCode: string | null;
    region: string;
    values: Array<number | null>;
  };
}

export interface LandingPageOptions {
  /** Facility count in the latest archived month (0 when archive is empty). */
  facilityCount?: number;
  /** Uncompressed byte size of each `YYYY-MM.json` file, keyed by `YYYY-MM`. */
  monthSizes?: Readonly<Record<string, number>>;
  /** Real sample record extracted at build time for the Schema v1 JSON preview. */
  sampleDocument?: LandingSampleDocument | null;
  /** Public base URL shown in copyable examples (defaults to GitHub Pages API URL). */
  apiBaseUrl?: string;
}

const REPO_URL = 'https://github.com/Krystosterone/quebec-sante-cli';
const ARCHIVE_URL = `${REPO_URL}/tree/main/archive`;
const ARCHIVE_DOCS_URL = `${REPO_URL}/blob/main/docs/archive-job.md`;
const DONNEES_QUEBEC_URL = 'https://www.donneesquebec.ca/';
const QUEBEC_URGENCES_URL = 'https://www.quebec.ca/SituationUrgences';

interface FieldSpec {
  type: string;
  description: string;
}

const FIELD_SPECS: Record<HistoryField, FieldSpec> = {
  stretchersFunctional: {
    type: 'integer | null',
    description: 'Functional ER stretchers (civières fonctionnelles).',
  },
  stretchersOccupied: {
    type: 'integer | null',
    description: 'Occupied stretchers (civières occupées); occupancy % is derived (occupied / functional × 100) and routinely exceeds 100%.',
  },
  over24h: {
    type: 'integer | null',
    description: 'Patients on a stretcher for more than 24 hours.',
  },
  over48h: {
    type: 'integer | null',
    description: 'Patients on a stretcher for more than 48 hours.',
  },
  totalPresent: {
    type: 'integer | null',
    description: 'Total patients present in the emergency room.',
  },
  waitingForCare: {
    type: 'integer | null',
    description: 'Patients waiting to see a physician (en attente de PEC).',
  },
  dmsStretcher: {
    type: 'number | null',
    description: 'Previous-day mean length of stay on a stretcher, in decimal hours.',
  },
  dmsAmbulatory: {
    type: 'number | null',
    description: 'Previous-day mean ambulatory length of stay, in decimal hours.',
  },
};

export function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function formatInt(n: number): string {
  return n.toLocaleString('en-CA');
}

function formatBytes(bytes: number | undefined): string {
  if (bytes === undefined || !Number.isFinite(bytes) || bytes < 0) return '—';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 102.4) / 10} KB`;
  if (bytes < 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`;
}

function formatStamp(stamp: string | null): string {
  if (!stamp) return '—';
  return stamp.replace('T', ' ');
}

function formatDateOnly(stamp: string | null): string {
  if (!stamp) return '—';
  return stamp.slice(0, 10);
}

function formatUtcStamp(iso: string): string {
  const m = /^(\d{4}-\d{2}-\d{2})T(\d{2}:\d{2})/.exec(iso);
  return m ? `${m[1]} ${m[2]} UTC` : iso;
}

function formatDurationHours(hours: number): string {
  if (hours >= 72) {
    const days = Math.round((hours / 24) * 10) / 10;
    return `${formatInt(days)} d (${formatInt(hours)} h)`;
  }
  return `${formatInt(hours)} h`;
}

export interface TimelineSegment {
  kind: 'covered' | 'gap';
  from: string;
  to: string;
  hours: number;
  leftPct: number;
  widthPct: number;
}

/**
 * Turn `[first, last]` and recorded `gaps` into horizontal segments at true time
 * scale, the same scale as the year ticks. No segment gets a minimum width: many
 * short gaps would add up and shift every date after them.
 */
export function buildContinuitySegments(
  first: string | null,
  last: string | null,
  gaps: readonly HistoryGap[],
): TimelineSegment[] {
  if (!first || !last) return [];
  const totalHours = hoursBetween(first, last);
  if (!(totalHours > 0)) {
    return [{ kind: 'covered', from: first, to: last, hours: 0, leftPct: 0, widthPct: 100 }];
  }

  const ordered = [...gaps]
    .filter((g) => g.from >= first && g.to <= last && g.to > g.from)
    .sort((a, b) => a.from.localeCompare(b.from));

  const segments: TimelineSegment[] = [];
  const push = (kind: TimelineSegment['kind'], from: string, to: string) => {
    const hours = hoursBetween(from, to);
    segments.push({
      kind,
      from,
      to,
      hours,
      leftPct: (hoursBetween(first, from) / totalHours) * 100,
      widthPct: (hours / totalHours) * 100,
    });
  };
  let cursor = first;
  for (const g of ordered) {
    if (g.from > cursor) push('covered', cursor, g.from);
    push('gap', g.from, g.to);
    if (g.to > cursor) cursor = g.to;
  }
  if (last > cursor) push('covered', cursor, last);
  return segments;
}

function buildYearTicks(first: string | null, last: string | null): Array<{ label: string; leftPct: number }> {
  if (!first || !last) return [];
  const total = hoursBetween(first, last);
  if (!(total > 24 * 60)) {
    return [
      { label: formatDateOnly(first), leftPct: 0 },
      { label: formatDateOnly(last), leftPct: 100 },
    ];
  }
  const yStart = Number(first.slice(0, 4));
  const yEnd = Number(last.slice(0, 4));
  const ticks: Array<{ label: string; leftPct: number }> = [{ label: first.slice(0, 7), leftPct: 0 }];
  let lastPct = 0;
  for (let y = yStart + 1; y <= yEnd; y++) {
    const boundary = `${y}-01-01T00:00`;
    const offset = hoursBetween(first, boundary);
    const pct = (offset / total) * 100;
    if (pct >= 18 && pct <= 82 && pct - lastPct >= 18) {
      const rounded = Math.round(pct * 10) / 10;
      ticks.push({ label: String(y), leftPct: rounded });
      lastPct = rounded;
    }
  }
  ticks.push({ label: last.slice(0, 7), leftPct: 100 });
  return ticks;
}

const SVG_BRAND = `<svg class="brand-mark" width="20" height="20" viewBox="0 0 20 20" fill="none" aria-hidden="true">
  <rect x="2" y="3" width="16" height="3.2" rx="1" fill="currentColor"/>
  <rect x="2" y="8.4" width="9.5" height="3.2" rx="1" fill="currentColor"/>
  <rect x="13.5" y="8.4" width="4.5" height="3.2" rx="1" stroke="currentColor" stroke-width="1.4" stroke-dasharray="2 1.5"/>
  <rect x="2" y="13.8" width="16" height="3.2" rx="1" fill="currentColor" opacity="0.65"/>
</svg>`;

const SVG_ARROW_RIGHT = `<svg class="icon" width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true">
  <path d="M3.5 8h9m0 0L9 4.5M12.5 8 9 11.5" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/>
</svg>`;

const SVG_COPY = `<svg class="icon" width="15" height="15" viewBox="0 0 16 16" fill="none" aria-hidden="true">
  <rect x="5.5" y="5.5" width="8" height="8" rx="1.5" stroke="currentColor" stroke-width="1.5"/>
  <path d="M10.5 5.5V3.5A1.5 1.5 0 0 0 9 2H3.5A1.5 1.5 0 0 0 2 3.5V9a1.5 1.5 0 0 0 1.5 1.5h2" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/>
</svg>`;

const SVG_CHECK = `<svg class="icon" width="15" height="15" viewBox="0 0 16 16" fill="none" aria-hidden="true">
  <path d="M3.25 8.5 6.5 11.75 12.75 4.5" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/>
</svg>`;

const SVG_ALERT = `<svg class="icon" width="18" height="18" viewBox="0 0 20 20" fill="none" aria-hidden="true">
  <circle cx="10" cy="10" r="7.75" stroke="currentColor" stroke-width="1.5"/>
  <path d="M10 6.2v4.6" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/>
  <circle cx="10" cy="13.8" r="0.95" fill="currentColor"/>
</svg>`;

const SVG_THEME_SUN = `<svg class="icon icon-sun" width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true">
  <circle cx="8" cy="8" r="3" stroke="currentColor" stroke-width="1.5"/>
  <path d="M8 1.75v1.5M8 12.75v1.5M1.75 8h1.5M12.75 8h1.5M3.58 3.58l1.06 1.06M11.36 11.36l1.06 1.06M12.42 3.58l-1.06 1.06M4.64 11.36l-1.06 1.06" stroke="currentColor" stroke-width="1.4" stroke-linecap="round"/>
</svg>`;

const SVG_THEME_MOON = `<svg class="icon icon-moon" width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true">
  <path d="M13.2 9.9A5.4 5.4 0 0 1 6.1 2.8a5.5 5.5 0 1 0 7.1 7.1Z" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"/>
</svg>`;

const SVG_EXTERNAL = `<svg class="icon icon-ext" width="13" height="13" viewBox="0 0 16 16" fill="none" aria-hidden="true">
  <path d="M6.5 3.5H3.75A1.25 1.25 0 0 0 2.5 4.75v7.5A1.25 1.25 0 0 0 3.75 13.5h7.5a1.25 1.25 0 0 0 1.25-1.25V9.5M9.5 2.5h4v4M13.25 2.75 7.5 8.5" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/>
</svg>`;

const SVG_CHEVRON = `<svg class="icon icon-chevron" width="14" height="14" viewBox="0 0 16 16" fill="none" aria-hidden="true">
  <path d="M6 3.75 10.25 8 6 12.25" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/>
</svg>`;

const SVG_PIPE_ARROW = `<svg class="icon pipeline-arrow" width="14" height="14" viewBox="0 0 16 16" fill="none" aria-hidden="true">
  <path d="M3 8h10m0 0-3.25-3.25M13 8l-3.25 3.25" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/>
</svg>`;

export const LANDING_CSS = `
@font-face {
  font-family: "Source Serif 4";
  font-style: normal;
  font-weight: 600 700;
  font-display: swap;
  src: url("assets/fonts/source-serif-4-latin-ext.woff2") format("woff2");
  unicode-range: U+0100-02BA, U+02BD-02C5, U+02C7-02CC, U+02CE-02D7, U+02DD-02FF, U+0304, U+0308, U+0329, U+1D00-1DBF, U+1E00-1E9F, U+1EF2-1EFF, U+2020, U+20A0-20AB, U+20AD-20C4, U+2113, U+2C60-2C7F, U+A720-A7FF;
}
@font-face {
  font-family: "Source Serif 4";
  font-style: normal;
  font-weight: 600 700;
  font-display: swap;
  src: url("assets/fonts/source-serif-4-latin.woff2") format("woff2");
  unicode-range: U+0000-00FF, U+0131, U+0152-0153, U+02BB-02BC, U+02C6, U+02DA, U+02DC, U+0304, U+0308, U+0329, U+2000-206F, U+20AC, U+2122, U+2191, U+2193, U+2212, U+2215, U+FEFF, U+FFFD;
}
@font-face {
  font-family: "Public Sans";
  font-style: normal;
  font-weight: 400 700;
  font-display: swap;
  src: url("assets/fonts/public-sans-latin-ext.woff2") format("woff2");
  unicode-range: U+0100-02BA, U+02BD-02C5, U+02C7-02CC, U+02CE-02D7, U+02DD-02FF, U+0304, U+0308, U+0329, U+1D00-1DBF, U+1E00-1E9F, U+1EF2-1EFF, U+2020, U+20A0-20AB, U+20AD-20C4, U+2113, U+2C60-2C7F, U+A720-A7FF;
}
@font-face {
  font-family: "Public Sans";
  font-style: normal;
  font-weight: 400 700;
  font-display: swap;
  src: url("assets/fonts/public-sans-latin.woff2") format("woff2");
  unicode-range: U+0000-00FF, U+0131, U+0152-0153, U+02BB-02BC, U+02C6, U+02DA, U+02DC, U+0304, U+0308, U+0329, U+2000-206F, U+20AC, U+2122, U+2191, U+2193, U+2212, U+2215, U+FEFF, U+FFFD;
}
@font-face {
  font-family: "JetBrains Mono";
  font-style: normal;
  font-weight: 400 500;
  font-display: swap;
  src: url("assets/fonts/jetbrains-mono-latin-ext.woff2") format("woff2");
  unicode-range: U+0100-02BA, U+02BD-02C5, U+02C7-02CC, U+02CE-02D7, U+02DD-02FF, U+0304, U+0308, U+0329, U+1D00-1DBF, U+1E00-1E9F, U+1EF2-1EFF, U+2020, U+20A0-20AB, U+20AD-20C4, U+2113, U+2C60-2C7F, U+A720-A7FF;
}
@font-face {
  font-family: "JetBrains Mono";
  font-style: normal;
  font-weight: 400 500;
  font-display: swap;
  src: url("assets/fonts/jetbrains-mono-latin.woff2") format("woff2");
  unicode-range: U+0000-00FF, U+0131, U+0152-0153, U+02BB-02BC, U+02C6, U+02DA, U+02DC, U+0304, U+0308, U+0329, U+2000-206F, U+20AC, U+2122, U+2191, U+2193, U+2212, U+2215, U+FEFF, U+FFFD;
}

:root {
  color-scheme: light dark;
  --surface-ground: #f2f5f3;
  --surface-panel: #fbfcfb;
  --surface-subtle: #e6ece8;
  --surface-strong: #d9e2dc;
  --surface-masthead: #163529;
  --surface-code: #eaf0ec;

  --ink-primary: #14221d;
  --ink-secondary: #3c4f47;
  --ink-muted: #4f6159;
  --ink-on-masthead: #f4f7f5;
  --ink-on-masthead-muted: #c2d6cb;

  --border-subtle: #d3ddd7;
  --border-strong: #b1c0b7;
  --border-control: #74857c;
  --border-masthead: #254d3e;

  --accent: #19543b;
  --accent-hover: #113e2b;
  --accent-soft: #dcebe3;
  --accent-soft-ink: #113e2b;
  --accent-ink: #ffffff;

  --status-complete: #19543b;
  --status-complete-bg: #dfede5;
  --status-active: #184e70;
  --status-active-bg: #e0edf6;
  --status-gap: #8d4008;
  --status-gap-bg: #fdf4e7;
  --status-gap-border: #d79e63;
  --status-gap-hatch: rgba(141, 64, 8, 0.34);

  --focus-ring: #19543b;
  --selection-bg: #cde2d6;
  --selection-ink: #10241b;

  --font-display: "Source Serif 4", Georgia, "Times New Roman", serif;
  --font-sans: "Public Sans", -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
  --font-mono: "JetBrains Mono", ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;

  --text-xs: 0.8125rem;
  --text-sm: 0.875rem;
  --text-base: 1rem;
  --text-lg: 1.1rem;
  --text-h3: 1.08rem;
  --text-h2: 1.45rem;
  --text-h1: 2.1rem;

  --radius-sm: 4px;
  --radius-md: 8px;
  --radius-pill: 999px;

  --ease-out: cubic-bezier(0.23, 1, 0.32, 1);
  --ease-in-out: cubic-bezier(0.77, 0, 0.175, 1);
}

@media (prefers-color-scheme: dark) {
  :root:not([data-theme="light"]) {
    --surface-ground: #0f1513;
    --surface-panel: #151d1a;
    --surface-subtle: #1c2622;
    --surface-strong: #25332d;
    --surface-masthead: #0b110f;
    --surface-code: #121917;

    --ink-primary: #eaefe9;
    --ink-secondary: #b4c2ba;
    --ink-muted: #93a59b;
    --ink-on-masthead: #eaefe9;
    --ink-on-masthead-muted: #9eb3a7;

    --border-subtle: #25332d;
    --border-strong: #364941;
    --border-control: #5b7569;
    --border-masthead: #23332c;

    --accent: #6ec49c;
    --accent-hover: #8bd4b2;
    --accent-soft: #1a3529;
    --accent-soft-ink: #9be0be;
    --accent-ink: #0a1912;

    --status-complete: #6ec49c;
    --status-complete-bg: #173025;
    --status-active: #78bde8;
    --status-active-bg: #162b38;
    --status-gap: #f0b45a;
    --status-gap-bg: #24190c;
    --status-gap-border: #6f491c;
    --status-gap-hatch: rgba(240, 180, 90, 0.36);

    --focus-ring: #8bd4b2;
    --selection-bg: #26503d;
    --selection-ink: #f2f7f4;
  }
}

:root[data-theme="dark"] {
  color-scheme: dark;
  --surface-ground: #0f1513;
  --surface-panel: #151d1a;
  --surface-subtle: #1c2622;
  --surface-strong: #25332d;
  --surface-masthead: #0b110f;
  --surface-code: #121917;

  --ink-primary: #eaefe9;
  --ink-secondary: #b4c2ba;
  --ink-muted: #93a59b;
  --ink-on-masthead: #eaefe9;
  --ink-on-masthead-muted: #9eb3a7;

  --border-subtle: #25332d;
  --border-strong: #364941;
  --border-control: #5b7569;
  --border-masthead: #23332c;

  --accent: #6ec49c;
  --accent-hover: #8bd4b2;
  --accent-soft: #1a3529;
  --accent-soft-ink: #9be0be;
  --accent-ink: #0a1912;

  --status-complete: #6ec49c;
  --status-complete-bg: #173025;
  --status-active: #78bde8;
  --status-active-bg: #162b38;
  --status-gap: #f0b45a;
  --status-gap-bg: #24190c;
  --status-gap-border: #6f491c;
  --status-gap-hatch: rgba(240, 180, 90, 0.36);

  --focus-ring: #8bd4b2;
  --selection-bg: #26503d;
  --selection-ink: #f2f7f4;
}

:root[data-theme="light"] {
  color-scheme: light;
}

*, *::before, *::after {
  box-sizing: border-box;
}

html {
  background: var(--surface-ground);
  color: var(--ink-primary);
  font-family: var(--font-sans);
  font-size: 16px;
  line-height: 1.6;
  scroll-behavior: smooth;
  scrollbar-color: var(--border-strong) var(--surface-ground);
  -webkit-text-size-adjust: 100%;
}

body {
  margin: 0;
  min-height: 100vh;
  background: var(--surface-ground);
  color: var(--ink-primary);
  caret-color: var(--accent);
}

::selection {
  background: var(--selection-bg);
  color: var(--selection-ink);
}

a {
  color: var(--accent);
  text-decoration-thickness: 1px;
  text-underline-offset: 0.18em;
  transition: color 140ms var(--ease-out), border-color 140ms var(--ease-out);
}

@media (hover: hover) and (pointer: fine) {
  a:not(.btn):not(.skip-link):not(.masthead-link):not(.masthead-title):not(.rail-link):hover {
    color: var(--accent-hover);
  }

  .skip-link:hover {
    background: var(--accent-hover);
    color: var(--accent-ink);
  }
}

:focus-visible {
  outline: 2px solid var(--focus-ring);
  outline-offset: 2px;
  border-radius: 3px;
}

code, pre, .mono {
  font-family: var(--font-mono);
  font-variant-numeric: tabular-nums;
}

.num {
  font-variant-numeric: tabular-nums;
}

.nowrap {
  white-space: nowrap;
}

.skip-link {
  position: absolute;
  left: -9999px;
  top: 0;
  z-index: 50;
  padding: 10px 16px;
  background: var(--accent);
  color: var(--accent-ink);
  font-weight: 600;
  text-decoration: none;
}

.skip-link:focus-visible {
  left: 12px;
  top: 12px;
  outline: 2px solid var(--surface-panel);
  outline-offset: 2px;
}

.sr-only {
  position: absolute;
  width: 1px;
  height: 1px;
  padding: 0;
  margin: -1px;
  overflow: hidden;
  clip: rect(0, 0, 0, 0);
  white-space: nowrap;
  border: 0;
}

/* ---------- Masthead ---------- */

.masthead {
  background: var(--surface-masthead);
  color: var(--ink-on-masthead);
  border-bottom: 1px solid var(--border-masthead);
}

.masthead-inner {
  max-width: 74rem;
  margin: 0 auto;
  padding: 0 20px;
  min-height: 58px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  flex-wrap: wrap;
}

.masthead-brand {
  display: flex;
  align-items: center;
  gap: 10px;
  min-width: 0;
  padding: 8px 0;
}

.brand-mark {
  flex-shrink: 0;
  color: #8bd4b2;
}

.masthead-title {
  font-weight: 600;
  font-size: 0.95rem;
  letter-spacing: -0.01em;
  color: var(--ink-on-masthead);
  text-decoration: none;
  white-space: nowrap;
}

.masthead-tag {
  font-family: var(--font-mono);
  font-size: 0.78rem;
  font-weight: 500;
  color: var(--ink-on-masthead-muted);
  border: 1px solid rgba(255, 255, 255, 0.22);
  border-radius: var(--radius-sm);
  padding: 2px 7px;
  white-space: nowrap;
}

.masthead-actions {
  display: flex;
  align-items: center;
  gap: 6px;
}

.masthead-link {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  min-height: 44px;
  padding: 0 10px;
  font-size: var(--text-sm);
  color: var(--ink-on-masthead-muted);
  text-decoration: none;
  border-radius: var(--radius-sm);
  transition: color 140ms var(--ease-out), background-color 140ms var(--ease-out);
}

@media (hover: hover) and (pointer: fine) {
  .masthead-link:hover {
    color: var(--ink-on-masthead);
    background: rgba(255, 255, 255, 0.08);
  }
}

.masthead-link:focus-visible,
.theme-toggle:focus-visible {
  outline-color: #9be0be;
}

.theme-toggle {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  min-width: 44px;
  min-height: 44px;
  padding: 0 10px;
  background: transparent;
  color: var(--ink-on-masthead-muted);
  border: 1px solid rgba(255, 255, 255, 0.2);
  border-radius: var(--radius-md);
  font-family: var(--font-sans);
  font-size: var(--text-xs);
  font-weight: 500;
  cursor: pointer;
  transition: color 140ms var(--ease-out), background-color 140ms var(--ease-out), border-color 140ms var(--ease-out), transform 140ms var(--ease-out);
}

.theme-toggle:active {
  transform: scale(0.97);
}

@media (hover: hover) and (pointer: fine) {
  .theme-toggle:hover {
    color: var(--ink-on-masthead);
    background: rgba(255, 255, 255, 0.09);
    border-color: rgba(255, 255, 255, 0.35);
  }
}

.theme-toggle .icon-sun { display: none; }
.theme-toggle .icon-moon { display: block; }
:root[data-theme="dark"] .theme-toggle .icon-sun { display: block; }
:root[data-theme="dark"] .theme-toggle .icon-moon { display: none; }
@media (prefers-color-scheme: dark) {
  :root:not([data-theme="light"]) .theme-toggle .icon-sun { display: block; }
  :root:not([data-theme="light"]) .theme-toggle .icon-moon { display: none; }
}

/* ---------- Document Shell (Read Mode) ---------- */

.doc-shell {
  max-width: 74rem;
  margin: 0 auto;
  padding: 0 20px;
  display: grid;
  grid-template-columns: 13.5rem minmax(0, 1fr);
  gap: 44px;
  align-items: start;
}

.doc-rail {
  position: sticky;
  top: 24px;
  padding: 28px 0 32px;
  min-width: 0;
}

.rail-heading {
  font-size: var(--text-xs);
  font-weight: 600;
  letter-spacing: 0.04em;
  text-transform: uppercase;
  color: var(--ink-muted);
  margin: 0 0 10px 10px;
}

.rail-list {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.rail-link {
  display: flex;
  align-items: center;
  min-height: 38px;
  padding: 6px 10px;
  font-size: var(--text-sm);
  font-weight: 500;
  color: var(--ink-secondary);
  text-decoration: none;
  border-radius: var(--radius-sm);
  transition: color 140ms var(--ease-out), background-color 140ms var(--ease-out);
}

@media (hover: hover) and (pointer: fine) {
  .rail-link:hover {
    color: var(--ink-primary);
    background: var(--surface-subtle);
  }
}

.rail-link[aria-current="true"] {
  color: var(--accent-soft-ink);
  background: var(--accent-soft);
  font-weight: 600;
}

.rail-meta {
  margin-top: 24px;
  padding: 14px 10px 0;
  border-top: 1px solid var(--border-subtle);
  font-size: var(--text-xs);
  color: var(--ink-muted);
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.rail-meta-row {
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.rail-meta-label {
  font-size: 0.78rem;
  color: var(--ink-muted);
}

.rail-meta code {
  font-size: 0.78rem;
  color: var(--ink-secondary);
}

.doc-main {
  min-width: 0;
  padding: 32px 0 64px;
  max-width: 54rem;
}

/* ---------- Typography & Reading Column ---------- */

.doc-section {
  scroll-margin-top: 24px;
}

.doc-section + .doc-section {
  margin-top: 48px;
  padding-top: 36px;
  border-top: 1px solid var(--border-subtle);
}

h1 {
  font-family: var(--font-display);
  font-size: var(--text-h1);
  font-weight: 700;
  line-height: 1.18;
  letter-spacing: -0.025em;
  text-wrap: balance;
  margin: 0 0 12px;
  color: var(--ink-primary);
}

h2 {
  font-family: var(--font-display);
  font-size: var(--text-h2);
  font-weight: 600;
  line-height: 1.25;
  letter-spacing: -0.015em;
  text-wrap: balance;
  margin: 0 0 12px;
  color: var(--ink-primary);
}

h3 {
  font-family: var(--font-sans);
  font-size: var(--text-h3);
  font-weight: 600;
  line-height: 1.35;
  margin: 28px 0 10px;
  color: var(--ink-primary);
}

p {
  margin: 0 0 14px;
  max-width: 66ch;
  color: var(--ink-secondary);
}

.lead {
  font-size: var(--text-lg);
  line-height: 1.55;
  color: var(--ink-secondary);
  max-width: 64ch;
  margin-bottom: 20px;
}

p code, li code, td code {
  font-size: 0.86em;
  background: var(--surface-subtle);
  color: var(--ink-primary);
  padding: 0.1em 0.35em;
  border-radius: var(--radius-sm);
  overflow-wrap: anywhere;
}

a code {
  color: inherit;
}

.btn code {
  background: transparent;
  padding: 0;
  color: inherit;
  font-size: 0.92em;
  font-weight: 500;
}

/* ---------- Controls & Primitives ---------- */

.action-row {
  display: flex;
  flex-wrap: wrap;
  align-items: stretch;
  gap: 12px;
  margin: 20px 0 24px;
}

.btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  min-height: 44px;
  padding: 0 18px;
  font-family: var(--font-sans);
  font-size: var(--text-sm);
  font-weight: 600;
  line-height: 1.2;
  text-decoration: none;
  border-radius: var(--radius-md);
  border: 1px solid transparent;
  cursor: pointer;
  white-space: nowrap;
  transition: background-color 140ms var(--ease-out), border-color 140ms var(--ease-out), color 140ms var(--ease-out), transform 140ms var(--ease-out);
}

.btn:active {
  transform: scale(0.97);
}

.btn:disabled {
  opacity: 0.5;
  cursor: not-allowed;
  transform: none;
}

.btn-primary {
  background: var(--accent);
  color: var(--accent-ink);
  border-color: var(--accent);
}

@media (hover: hover) and (pointer: fine) {
  .btn-primary:hover:not(:disabled) {
    background: var(--accent-hover);
    border-color: var(--accent-hover);
    color: var(--accent-ink);
  }
}

.btn-secondary {
  background: var(--surface-panel);
  color: var(--ink-primary);
  border-color: var(--border-control);
}

@media (hover: hover) and (pointer: fine) {
  .btn-secondary:hover:not(:disabled) {
    background: var(--surface-subtle);
    border-color: var(--ink-secondary);
    color: var(--ink-primary);
  }
}

.btn-compact {
  min-height: 36px;
  padding: 0 12px;
  font-size: var(--text-xs);
}

.endpoint-copy-bar {
  display: flex;
  align-items: center;
  min-height: 44px;
  max-width: 100%;
  background: var(--surface-panel);
  border: 1px solid var(--border-strong);
  border-radius: var(--radius-md);
  overflow: hidden;
  flex: 1 1 20rem;
}

.endpoint-copy-url {
  flex: 1 1 auto;
  min-width: 0;
  padding: 8px 12px;
  font-family: var(--font-mono);
  font-size: 0.82rem;
  color: var(--ink-primary);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.endpoint-copy-btn {
  flex-shrink: 0;
  min-height: 44px;
  padding: 0 14px;
  border: 0;
  border-left: 1px solid var(--border-subtle);
  border-radius: 0;
  background: var(--surface-subtle);
  color: var(--ink-primary);
  font-family: var(--font-sans);
  font-size: var(--text-xs);
  font-weight: 600;
  display: inline-flex;
  align-items: center;
  gap: 6px;
  cursor: pointer;
  transition: background-color 140ms var(--ease-out), color 140ms var(--ease-out), transform 140ms var(--ease-out);
}

.endpoint-copy-btn:active {
  transform: scale(0.97);
}

@media (hover: hover) and (pointer: fine) {
  .endpoint-copy-btn:hover {
    background: var(--surface-strong);
  }
}

.endpoint-copy-btn[data-copied="true"],
.copy-code-btn[data-copied="true"] {
  background: var(--accent-soft);
  color: var(--accent-soft-ink);
}

/* ---------- Provenance Pipeline Strip ---------- */

.pipeline {
  list-style: none;
  margin: 0 0 22px;
  padding: 0;
  background: transparent;
  border-top: 1px solid var(--border-strong);
  border-bottom: 1px solid var(--border-strong);
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
}

.pipeline-step {
  position: relative;
  padding: 10px 14px 10px 12px;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 2px;
  border-right: 1px solid var(--border-subtle);
}

.pipeline-step:first-child {
  padding-left: 0;
}

.pipeline-step:last-child {
  border-right: 0;
  padding-right: 0;
}

.pipeline-name {
  font-size: var(--text-xs);
  font-weight: 600;
  color: var(--ink-primary);
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
}

.pipeline-arrow {
  color: var(--ink-muted);
  flex-shrink: 0;
}

.pipeline-detail {
  font-size: 0.78rem;
  color: var(--ink-muted);
  font-weight: 400;
}

.provenance-inline {
  display: none;
  flex-wrap: wrap;
  align-items: center;
  gap: 4px 14px;
  margin: 0 0 18px;
  font-size: var(--text-xs);
  color: var(--ink-muted);
  font-variant-numeric: tabular-nums;
}

.provenance-inline code {
  font-size: 0.78rem;
  color: var(--ink-secondary);
}

/* ---------- Archive Ledger Strip ---------- */

.ledger {
  margin: 0 0 22px;
  padding: 0;
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  background: var(--surface-panel);
  border: 1px solid var(--border-subtle);
  border-radius: var(--radius-md);
  overflow: hidden;
}

.ledger-cell {
  padding: 14px 16px;
  min-width: 0;
  border-right: 1px solid var(--border-subtle);
  border-bottom: 1px solid var(--border-subtle);
}

.ledger-cell:nth-child(3n) {
  border-right: 0;
}

.ledger-cell:nth-last-child(-n+3) {
  border-bottom: 0;
}

.ledger-term {
  font-size: var(--text-xs);
  font-weight: 500;
  color: var(--ink-muted);
  margin: 0 0 4px;
}

.ledger-val {
  margin: 0;
  font-size: 1.02rem;
  font-weight: 600;
  color: var(--ink-primary);
  font-variant-numeric: tabular-nums;
  overflow-wrap: anywhere;
}

.ledger-val-span {
  font-size: 0.94rem;
  white-space: nowrap;
}

.ledger-sub {
  margin: 3px 0 0;
  font-size: var(--text-xs);
  color: var(--ink-muted);
  font-variant-numeric: tabular-nums;
}

/* ---------- Continuity Bar Plate (Signature Move) ---------- */

.continuity-plate {
  margin: 0;
  padding: 16px 18px;
  background: var(--surface-panel);
  border: 1px solid var(--border-strong);
  border-radius: var(--radius-md);
}

.plate-head {
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  align-items: baseline;
  gap: 8px 16px;
  margin-bottom: 12px;
}

.plate-title {
  font-size: var(--text-sm);
  font-weight: 600;
  color: var(--ink-primary);
}

.plate-range {
  font-family: var(--font-mono);
  font-size: var(--text-xs);
  color: var(--ink-muted);
  font-variant-numeric: tabular-nums;
}

.continuity-svg {
  display: block;
  width: 100%;
  height: 24px;
  border-radius: var(--radius-sm);
  overflow: hidden;
}

.continuity-ticks {
  position: relative;
  height: 20px;
  margin-top: 6px;
  font-family: var(--font-mono);
  font-size: 0.78rem;
  color: var(--ink-muted);
  font-variant-numeric: tabular-nums;
}

.continuity-tick {
  position: absolute;
  top: 0;
  transform: translateX(-50%);
  white-space: nowrap;
}

.continuity-tick[data-edge="start"] {
  transform: none;
}

.continuity-tick[data-edge="end"] {
  transform: translateX(-100%);
}

.continuity-legend {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 10px 20px;
  margin-top: 10px;
  padding-top: 10px;
  border-top: 1px solid var(--border-subtle);
  font-size: var(--text-xs);
  color: var(--ink-secondary);
}

.legend-item {
  display: inline-flex;
  align-items: center;
  gap: 7px;
}

.swatch-svg {
  display: inline-block;
  width: 16px;
  height: 11px;
  border-radius: 2px;
  flex-shrink: 0;
}

.plate-caption {
  margin: 8px 0 0;
  font-size: var(--text-xs);
  color: var(--ink-muted);
  max-width: 68ch;
}

/* ---------- Status Marks (Geometric + Color) ---------- */

.status-pill {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 2px 9px;
  border-radius: var(--radius-pill);
  font-size: var(--text-xs);
  font-weight: 600;
  white-space: nowrap;
  flex-shrink: 0;
}

.status-complete {
  background: var(--status-complete-bg);
  color: var(--status-complete);
}

.status-active {
  background: var(--status-active-bg);
  color: var(--status-active);
}

.status-gap {
  background: var(--status-gap-bg);
  color: var(--status-gap);
  border: 1px solid var(--status-gap-border);
}

.status-neutral {
  background: var(--surface-subtle);
  color: var(--ink-secondary);
  border: 1px solid var(--border-strong);
}

.status-unreported {
  background: var(--surface-subtle);
  color: var(--ink-primary);
  border: 1px dashed var(--border-control);
}

.mark {
  display: inline-block;
  width: 7px;
  height: 7px;
  border-radius: 50%;
  flex-shrink: 0;
}

.mark-solid {
  background: currentColor;
}

.mark-ring {
  border: 1.75px solid currentColor;
  background: transparent;
}

.mark-dash {
  width: 10px;
  height: 0;
  border-radius: 0;
  border-top: 2px dashed currentColor;
}

.mark-square {
  border-radius: 1px;
  border: 1.5px solid currentColor;
  background: transparent;
}

.mark-half {
  width: 8px;
  height: 8px;
  border-radius: 50%;
  border: 1.5px solid currentColor;
  background: linear-gradient(90deg, currentColor 50%, transparent 50%);
}

/* ---------- Tables ---------- */

.table-wrap {
  width: 100%;
  overflow-x: auto;
  margin: 14px 0 18px;
}

table {
  width: 100%;
  border-collapse: collapse;
  background: var(--surface-panel);
  border-top: 1.5px solid var(--border-strong);
  border-bottom: 1.5px solid var(--border-strong);
  font-size: var(--text-sm);
  text-align: left;
}

thead th {
  background: var(--surface-subtle);
  color: var(--ink-secondary);
  font-size: var(--text-xs);
  font-weight: 600;
  letter-spacing: 0.02em;
  padding: 10px 14px;
  border-bottom: 1px solid var(--border-strong);
  white-space: nowrap;
}

tbody td {
  padding: 11px 14px;
  border-bottom: 1px solid var(--border-subtle);
  color: var(--ink-primary);
  vertical-align: top;
}

tbody tr:last-child td {
  border-bottom: 0;
}

@media (hover: hover) and (pointer: fine) {
  tbody tr:hover td {
    background: var(--surface-subtle);
  }
}

.col-num {
  text-align: right;
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
}

.cell-muted {
  color: var(--ink-muted);
}

.cell-mono {
  font-family: var(--font-mono);
  font-size: 0.82rem;
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
}

.month-link {
  font-family: var(--font-mono);
  font-size: 0.86rem;
  font-weight: 500;
  text-decoration: none;
  display: inline-flex;
  align-items: center;
  gap: 5px;
  min-height: 28px;
  white-space: nowrap;
}

.table-compact {
  min-width: 31rem;
}

@media (hover: hover) and (pointer: fine) {
  .month-link:hover {
    text-decoration: underline;
  }
}

/* ---------- Code Blocks ---------- */

.code-block {
  margin: 14px 0 18px;
  background: var(--surface-panel);
  border: 1px solid var(--border-subtle);
  border-radius: var(--radius-md);
  overflow: hidden;
}

.code-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 6px 12px 6px 14px;
  background: var(--surface-subtle);
  border-bottom: 1px solid var(--border-subtle);
}

.code-label {
  font-family: var(--font-mono);
  font-size: var(--text-xs);
  font-weight: 500;
  color: var(--ink-secondary);
}

.copy-code-btn {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  min-height: 36px;
  padding: 0 10px;
  background: var(--surface-panel);
  color: var(--ink-primary);
  border: 1px solid var(--border-control);
  border-radius: var(--radius-sm);
  font-family: var(--font-sans);
  font-size: var(--text-xs);
  font-weight: 600;
  cursor: pointer;
  transition: background-color 140ms var(--ease-out), border-color 140ms var(--ease-out), color 140ms var(--ease-out), transform 140ms var(--ease-out);
}

.copy-code-btn:active {
  transform: scale(0.97);
}

@media (hover: hover) and (pointer: fine) {
  .copy-code-btn:hover {
    background: var(--surface-strong);
  }
}

.code-block pre {
  margin: 0;
  padding: 14px 16px;
  background: var(--surface-code);
  color: var(--ink-primary);
  font-size: 0.82rem;
  line-height: 1.55;
  overflow-x: auto;
}

.code-block pre code {
  background: none;
  padding: 0;
  font-size: inherit;
}

/* ---------- Filter Bar & Disclosures ---------- */

.filter-bar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 10px 14px;
  margin: 14px 0 12px;
}

.filter-controls {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px 14px;
}

.filter-group {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px;
}

.filter-divider {
  width: 1px;
  height: 22px;
  background: var(--border-strong);
}

.filter-empty {
  padding: 16px 14px;
  font-size: var(--text-sm);
  color: var(--ink-muted);
  text-align: center;
}

.filter-chip {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  min-height: 38px;
  padding: 0 12px;
  background: var(--surface-panel);
  color: var(--ink-secondary);
  border: 1px solid var(--border-strong);
  border-radius: var(--radius-pill);
  font-family: var(--font-sans);
  font-size: var(--text-xs);
  font-weight: 600;
  font-variant-numeric: tabular-nums;
  cursor: pointer;
  transition: background-color 140ms var(--ease-out), border-color 140ms var(--ease-out), color 140ms var(--ease-out), transform 140ms var(--ease-out);
}

.filter-chip:active {
  transform: scale(0.97);
}

@media (hover: hover) and (pointer: fine) {
  .filter-chip:hover {
    background: var(--surface-subtle);
    color: var(--ink-primary);
  }
}

.filter-chip[aria-pressed="true"] {
  background: var(--accent);
  border-color: var(--accent);
  color: var(--accent-ink);
}

.filter-summary {
  font-size: var(--text-xs);
  color: var(--ink-muted);
  font-variant-numeric: tabular-nums;
}

.archive-expand-row {
  margin-top: 10px;
}

details.disclosure {
  margin-top: 12px;
}

details.disclosure summary {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  min-height: 44px;
  padding: 0 14px;
  background: var(--surface-panel);
  border: 1px solid var(--border-control);
  border-radius: var(--radius-md);
  color: var(--ink-primary);
  font-size: var(--text-sm);
  font-weight: 600;
  cursor: pointer;
  list-style: none;
  transition: background-color 140ms var(--ease-out), transform 140ms var(--ease-out);
}

details.disclosure summary:active {
  transform: scale(0.97);
}

details.disclosure .icon-chevron {
  flex-shrink: 0;
  color: var(--ink-secondary);
  transition: transform 160ms var(--ease-out);
}

details.disclosure[open] .icon-chevron {
  transform: rotate(90deg);
}

details.disclosure summary::-webkit-details-marker {
  display: none;
}

@media (hover: hover) and (pointer: fine) {
  details.disclosure summary:hover {
    background: var(--surface-subtle);
  }
}

/* ---------- Callout & Empty States ---------- */

.notice {
  padding: 16px 18px;
  border-radius: var(--radius-md);
  border: 1px solid var(--border-subtle);
  background: var(--surface-panel);
  margin: 18px 0;
}

.notice-caveat {
  background: var(--status-gap-bg);
  border-color: var(--status-gap-border);
}

.notice-head {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: var(--text-sm);
  font-weight: 700;
  color: var(--status-gap);
  margin-bottom: 8px;
}

.notice-caveat p {
  color: var(--ink-primary);
  font-size: var(--text-sm);
  margin-bottom: 10px;
}

.notice-caveat p:last-child {
  margin-bottom: 0;
}

.notice-caveat a {
  color: var(--status-gap);
  font-weight: 600;
}

.empty-state {
  padding: 20px 18px;
  background: var(--surface-panel);
  border: 1px dashed var(--border-strong);
  border-radius: var(--radius-md);
  color: var(--ink-secondary);
  font-size: var(--text-sm);
}

.cli-panel {
  padding: 18px 20px;
  background: var(--surface-panel);
  border: 1px solid var(--border-subtle);
  border-radius: var(--radius-md);
  margin: 14px 0 20px;
}

.cli-panel p {
  font-size: var(--text-sm);
  margin-bottom: 12px;
}

.cli-links {
  display: flex;
  flex-wrap: wrap;
  gap: 10px 18px;
  font-size: var(--text-sm);
  font-weight: 600;
}

.cli-links a {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  min-height: 44px;
}

/* ---------- Footer Colophon ---------- */

.doc-footer {
  border-top: 1px solid var(--border-strong);
  background: var(--surface-panel);
  padding: 28px 20px 36px;
  font-size: var(--text-xs);
  color: var(--ink-muted);
}

.footer-inner {
  max-width: 74rem;
  margin: 0 auto;
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  gap: 14px 32px;
  align-items: start;
}

.footer-inner p {
  margin: 0 0 6px;
  font-size: var(--text-xs);
  color: var(--ink-muted);
  max-width: 60ch;
}

.footer-links {
  display: flex;
  flex-wrap: wrap;
  gap: 8px 18px;
}

.footer-links a {
  display: inline-flex;
  align-items: center;
  min-height: 36px;
  color: var(--ink-secondary);
}

/* ---------- Responsive Breakpoints ---------- */

@media (max-width: 1023px) {
  .doc-shell {
    grid-template-columns: minmax(0, 1fr);
    gap: 0;
  }

  .doc-rail {
    position: static;
    padding: 12px 0;
    border-bottom: 1px solid var(--border-subtle);
  }

  .rail-heading,
  .rail-meta {
    display: none;
  }

  .provenance-inline {
    display: flex;
  }

  .rail-list {
    flex-direction: row;
    overflow-x: auto;
    gap: 4px;
    padding-bottom: 4px;
    scrollbar-width: thin;
  }

  .rail-link {
    white-space: nowrap;
    min-height: 44px;
    padding: 0 12px;
  }

  .doc-main {
    padding: 24px 0 48px;
  }
}

@media (max-width: 767px) {
  .masthead-inner {
    padding: 0 16px;
    flex-wrap: nowrap;
  }

  .masthead-link {
    display: none;
  }

  .masthead-title {
    overflow: hidden;
    text-overflow: ellipsis;
  }

  .doc-shell {
    padding: 0 16px;
  }

  h1 {
    font-size: 1.75rem;
  }

  h2 {
    font-size: 1.3rem;
  }

  .pipeline {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }

  .pipeline-step {
    padding: 10px 12px;
    border-bottom: 1px solid var(--border-subtle);
  }

  .pipeline-step:first-child {
    padding-left: 12px;
  }

  .pipeline-step:last-child {
    padding-right: 12px;
  }

  .pipeline-step:nth-child(2n) {
    border-right: 0;
  }

  .pipeline-step:nth-last-child(-n+2) {
    border-bottom: 0;
  }

  .filter-divider {
    display: none;
  }

  .table-stack,
  .table-stack tbody,
  .table-stack tr,
  .table-stack td {
    display: block;
    width: 100%;
  }

  .table-stack thead {
    position: absolute;
    width: 1px;
    height: 1px;
    overflow: hidden;
    clip: rect(0, 0, 0, 0);
  }

  .table-stack tr {
    padding: 12px 14px;
    border-bottom: 1px solid var(--border-subtle);
  }

  .table-stack tr:last-child {
    border-bottom: 0;
  }

  .table-stack td {
    padding: 4px 0;
    border-bottom: 0;
    text-align: left;
    white-space: normal;
  }

  .table-stack td::before {
    content: attr(data-label);
    display: block;
    font-family: var(--font-sans);
    font-size: 0.78rem;
    font-weight: 600;
    color: var(--ink-muted);
    margin-bottom: 2px;
  }

  .ledger {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }

  .ledger-cell:nth-child(3n) {
    border-right: 1px solid var(--border-subtle);
  }

  .ledger-cell:nth-child(2n) {
    border-right: 0;
  }

  .ledger-cell:nth-last-child(-n+3) {
    border-bottom: 1px solid var(--border-subtle);
  }

  .ledger-cell:nth-last-child(-n+2) {
    border-bottom: 0;
  }

  .action-row .btn-primary {
    width: 100%;
  }

  .endpoint-copy-bar {
    flex: 1 1 100%;
  }
}

@media (max-width: 560px) {
  .continuity-tick-mid {
    display: none;
  }
}

@media (max-width: 479px) {
  .masthead-tag {
    display: none;
  }

  .pipeline {
    grid-template-columns: minmax(0, 1fr);
  }

  .pipeline-step {
    border-right: 0 !important;
    border-bottom: 1px solid var(--border-subtle) !important;
  }

  .pipeline-step:last-child {
    border-bottom: 0 !important;
  }

  .pipeline-arrow {
    display: inline-block;
    transform: rotate(90deg);
  }

  .ledger-val-span {
    white-space: normal;
  }

  .ledger {
    grid-template-columns: minmax(0, 1fr);
  }

  .ledger-cell {
    border-right: 0 !important;
    border-bottom: 1px solid var(--border-subtle) !important;
  }

  .ledger-cell:last-child {
    border-bottom: 0 !important;
  }
}

@media (prefers-reduced-motion: reduce) {
  html {
    scroll-behavior: auto;
  }

  .btn,
  .theme-toggle,
  .endpoint-copy-btn,
  .copy-code-btn,
  .filter-chip,
  details.disclosure summary {
    transition: background-color 140ms ease, border-color 140ms ease, color 140ms ease;
  }

  details.disclosure .icon-chevron {
    transition: none;
  }

  .btn:active,
  .theme-toggle:active,
  .endpoint-copy-btn:active,
  .copy-code-btn:active,
  .filter-chip:active,
  details.disclosure summary:active {
    transform: none;
  }
}
`;

function renderContinuityPlate(
  first: string | null,
  last: string | null,
  snapshots: number,
  gaps: readonly HistoryGap[],
): string {
  if (!first || !last || snapshots === 0) {
    return `<div class="empty-state">No hourly snapshots have been archived yet. Once the archive job publishes its first commit, coverage spans and gaps over ${GAP_HOURS} hours appear here.</div>`;
  }

  const segments = buildContinuitySegments(first, last, gaps);
  const ticks = buildYearTicks(first, last);
  const longestGap = gaps.reduce<HistoryGap | null>((best, g) => (!best || g.hours > best.hours ? g : best), null);
  const rangeLabel = `${formatDateOnly(first)} → ${formatDateOnly(last)}`;

  // A gap too narrow to see at true scale also gets a fixed-width mark on the top
  // edge. The mark is short, so a run of nightly gaps doesn't hide the data
  // archived between them.
  const minHatchedPct = 0.4;
  const isShortGap = (seg: TimelineSegment) => seg.kind === 'gap' && seg.widthPct < minHatchedPct;
  const rects = segments
    .map((seg) => {
      const box = `x="${(seg.leftPct * 10).toFixed(2)}" y="0" width="${(seg.widthPct * 10).toFixed(2)}" height="24"`;
      if (seg.kind === 'covered') {
        const title = `Archived snapshots: ${formatStamp(seg.from)} to ${formatStamp(seg.to)}`;
        return `<rect ${box} fill="var(--accent)"><title>${escapeHtml(title)}</title></rect>`;
      }
      const title = `<title>${escapeHtml(`Gap: ${formatStamp(seg.from)} to ${formatStamp(seg.to)} (${formatDurationHours(seg.hours)})`)}</title>`;
      if (isShortGap(seg)) {
        const mid = ((seg.leftPct + seg.widthPct / 2) * 10).toFixed(2);
        return `<g class="gap-short">${title}<rect ${box} fill="var(--status-gap-bg)"/><line x1="${mid}" y1="0" x2="${mid}" y2="8" stroke="var(--status-gap-bg)" stroke-width="2" vector-effect="non-scaling-stroke"/></g>`;
      }
      return `<g class="gap-long">${title}<rect ${box} fill="var(--status-gap-bg)"/><rect ${box} fill="url(#gap-hatch)" stroke="var(--status-gap-border)" stroke-width="1"/></g>`;
    })
    .join('');
  const shortGapLegend = segments.some(isShortGap)
    ? `
    <span class="legend-item"><svg class="swatch-svg" viewBox="0 0 16 11" aria-hidden="true"><rect width="16" height="11" rx="2" fill="var(--accent)"/><line x1="8" y1="0" x2="8" y2="5" stroke="var(--status-gap-bg)" stroke-width="2"/></svg>Short gap (mark not to scale)</span>`
    : '';

  const tickHtml = ticks
    .map((t, i) => {
      const isEdge = i === 0 || i === ticks.length - 1;
      const edge = i === 0 ? ' data-edge="start"' : i === ticks.length - 1 ? ' data-edge="end"' : '';
      const cls = isEdge ? 'continuity-tick' : 'continuity-tick continuity-tick-mid';
      return `<span class="${cls}"${edge} style="left:${t.leftPct}%">${escapeHtml(t.label)}</span>`;
    })
    .join('');

  const gapNote =
    gaps.length === 0
      ? `No gaps over ${GAP_HOURS} hours between the first and latest snapshot.`
      : `${formatInt(gaps.length)} ${gaps.length === 1 ? 'gap' : 'gaps'} over ${GAP_HOURS} hours recorded${
          longestGap ? `; longest: ${formatDurationHours(longestGap.hours)} (${formatDateOnly(longestGap.from)} → ${formatDateOnly(longestGap.to)})` : ''
        }.`;

  const svgLabel = `${formatInt(snapshots)} archived snapshots across ${rangeLabel}. ${gapNote}`;

  const tickNotches = ticks
    .slice(1, -1)
    .map((t) => {
      const x = (t.leftPct * 10).toFixed(1);
      return `<line x1="${x}" y1="18" x2="${x}" y2="24" stroke="var(--surface-panel)" stroke-width="1.5" vector-effect="non-scaling-stroke"/>`;
    })
    .join('');

  return `<figure class="continuity-plate" aria-label="Archive continuity timeline from ${escapeHtml(formatDateOnly(first))} to ${escapeHtml(formatDateOnly(last))}">
  <div class="plate-head">
    <span class="plate-title">Archive continuity &amp; gaps</span>
    <span class="plate-range"><span class="nowrap">${escapeHtml(rangeLabel)}</span> · <span class="nowrap">Québec local time</span></span>
  </div>
  <svg class="continuity-svg" viewBox="0 0 1000 24" preserveAspectRatio="none" role="img" aria-label="${escapeHtml(svgLabel)}">
    <defs>
      <pattern id="gap-hatch" width="8" height="8" patternUnits="userSpaceOnUse" patternTransform="rotate(-45)">
        <line x1="0" y1="0" x2="0" y2="8" stroke="var(--status-gap-hatch)" stroke-width="3"/>
      </pattern>
    </defs>
    <rect x="0" y="0" width="1000" height="24" fill="var(--accent)"/>
    ${rects}
    ${tickNotches}
    <rect x="0.5" y="0.5" width="999" height="23" fill="none" stroke="var(--border-strong)" stroke-width="1" vector-effect="non-scaling-stroke"/>
  </svg>
  <div class="continuity-ticks" aria-hidden="true">${tickHtml}</div>
  <div class="continuity-legend">
    <span class="legend-item"><svg class="swatch-svg" viewBox="0 0 16 11" aria-hidden="true"><rect width="16" height="11" rx="2" fill="var(--accent)"/></svg>Archived hourly snapshots</span>
    <span class="legend-item"><svg class="swatch-svg" viewBox="0 0 16 11" aria-hidden="true"><rect x="0.5" y="0.5" width="15" height="10" rx="1.5" fill="var(--status-gap-bg)" stroke="var(--status-gap-border)"/><rect x="1" y="1" width="14" height="9" rx="1" fill="url(#gap-hatch)"/></svg>Gap over ${GAP_HOURS} h (nothing archived)</span>${shortGapLegend}
  </div>
  <figcaption class="plate-caption">${escapeHtml(gapNote)} A gap means nothing was archived during that span; the archive cannot distinguish a missed fetch from a skipped MSSS publication.</figcaption>
</figure>`;
}

function renderGapsTable(gaps: readonly HistoryGap[]): string {
  if (gaps.length === 0) {
    return `<div class="empty-state">No gaps over ${GAP_HOURS} hours recorded between the earliest and latest archived snapshot.</div>`;
  }

  const ordered = [...gaps].reverse(); // newest first for operational scanning
  const renderRow = (g: HistoryGap) => `<tr>
    <td class="cell-mono">${escapeHtml(formatStamp(g.from))}</td>
    <td class="cell-mono">${escapeHtml(formatStamp(g.to))}</td>
    <td class="col-num">${escapeHtml(formatDurationHours(g.hours))}</td>
  </tr>`;

  const visibleCount = 6;
  const headRows = ordered.slice(0, visibleCount).map(renderRow).join('\n');
  const tailRows = ordered.slice(visibleCount).map(renderRow).join('\n');

  const mainTable = `<div class="table-wrap">
  <table class="table-compact">
    <thead>
      <tr>
        <th scope="col">Last snapshot before gap</th>
        <th scope="col">First snapshot after gap</th>
        <th scope="col" class="col-num">Duration</th>
      </tr>
    </thead>
    <tbody>
${headRows}
    </tbody>
  </table>
</div>`;

  if (!tailRows) return mainTable;

  return `${mainTable}
<details class="disclosure">
  <summary>${SVG_CHEVRON}<span>Show all ${formatInt(gaps.length)} recorded gaps (${formatInt(ordered.length - visibleCount)} earlier)</span></summary>
  <div class="table-wrap">
    <table class="table-compact">
      <thead>
        <tr>
          <th scope="col">Last snapshot before gap</th>
          <th scope="col">First snapshot after gap</th>
          <th scope="col" class="col-num">Duration</th>
        </tr>
      </thead>
      <tbody>
${tailRows}
      </tbody>
    </table>
  </div>
</details>`;
}

function renderMonthsCatalog(
  months: readonly HistoryMonthEntry[],
  monthSizes: Readonly<Record<string, number>>,
): string {
  if (months.length === 0) {
    return `<div class="empty-state">No monthly JSON documents have been published yet. Once snapshots are archived, each <code>YYYY-MM.json</code> document appears here.</div>`;
  }

  const newestFirst = [...months].reverse();
  const years = [...new Set(newestFirst.map((m) => m.month.slice(0, 4)))];
  const completeCount = newestFirst.filter((m) => m.complete).length;
  const activeCount = newestFirst.length - completeCount;
  const initialLimit = 12;

  const yearButtons = years
    .map((year) => {
      const count = newestFirst.filter((m) => m.month.startsWith(year)).length;
      return `<button type="button" class="filter-chip" data-filter-year="${escapeHtml(year)}" aria-pressed="false">${escapeHtml(year)} (${count})</button>`;
    })
    .join('');

  const rows = newestFirst
    .map((m, idx) => {
      const year = m.month.slice(0, 4);
      const statusKey = m.complete ? 'complete' : 'active';
      const statusHtml = m.complete
        ? `<span class="status-pill status-complete"><span class="mark mark-solid" aria-hidden="true"></span>Complete</span>`
        : `<span class="status-pill status-active"><span class="mark mark-ring" aria-hidden="true"></span>Active</span>`;
      const href = `api/v1/${m.path}`;
      const size = formatBytes(monthSizes[m.month]);
      const extraAttr = idx >= initialLimit ? ' data-overflow="true"' : '';
      return `<tr data-month-row data-year="${escapeHtml(year)}" data-status="${statusKey}"${extraAttr}>
        <td><a class="month-link" href="${escapeHtml(href)}">${escapeHtml(m.month)}.json</a></td>
        <td>${statusHtml}</td>
        <td class="col-num">${escapeHtml(formatInt(m.snapshots))}</td>
        <td class="cell-mono">${escapeHtml(formatDateOnly(m.first))} → ${escapeHtml(formatDateOnly(m.last))}</td>
        <td class="col-num cell-muted">${escapeHtml(size)}</td>
      </tr>`;
    })
    .join('\n');

  const expandButton =
    newestFirst.length > initialLimit
      ? `<div class="archive-expand-row" hidden data-expand-wrap>
  <button type="button" class="btn btn-secondary btn-compact" data-expand-months>Show all ${formatInt(newestFirst.length)} months</button>
</div>`
      : '';

  return `<div class="filter-bar" data-month-controls hidden>
  <div class="filter-controls">
    <div class="filter-group" role="group" aria-label="Filter monthly files by year">
      <button type="button" class="filter-chip" data-filter-year="all" aria-pressed="true">All (${formatInt(newestFirst.length)})</button>
      ${yearButtons}
    </div>
    <span class="filter-divider" aria-hidden="true"></span>
    <div class="filter-group" role="group" aria-label="Filter monthly files by completeness">
      <button type="button" class="filter-chip" data-filter-status="all" aria-pressed="true">Any status</button>
      <button type="button" class="filter-chip" data-filter-status="complete" aria-pressed="false">Complete (${formatInt(completeCount)})</button>
      <button type="button" class="filter-chip" data-filter-status="active" aria-pressed="false">Active (${formatInt(activeCount)})</button>
    </div>
  </div>
  <span class="filter-summary" data-filter-summary aria-live="polite">Showing ${formatInt(Math.min(initialLimit, newestFirst.length))} of ${formatInt(newestFirst.length)} months</span>
</div>
<div class="table-wrap">
  <table class="table-compact">
    <thead>
      <tr>
        <th scope="col">Month file</th>
        <th scope="col">Status</th>
        <th scope="col" class="col-num">Snapshots</th>
        <th scope="col">Span (Québec time)</th>
        <th scope="col" class="col-num">Size</th>
      </tr>
    </thead>
    <tbody data-months-body>
${rows}
      <tr data-filter-empty hidden><td colspan="5" class="filter-empty">No monthly files match this year and status filter.</td></tr>
    </tbody>
  </table>
</div>
${expandButton}`;
}

function renderSchemaTable(): string {
  const rows = HISTORY_FIELDS.map((field, index) => {
    const spec = FIELD_SPECS[field];
    return `<tr>
      <td class="col-num cell-mono" data-label="Index">${index}</td>
      <td class="cell-mono" data-label="Field"><code>${escapeHtml(field)}</code></td>
      <td class="cell-mono cell-muted" data-label="Type">${escapeHtml(spec.type)}</td>
      <td data-label="Meaning">${escapeHtml(spec.description)}</td>
    </tr>`;
  }).join('\n');

  return `<div class="table-wrap">
  <table class="table-stack">
    <thead>
      <tr>
        <th scope="col" class="col-num">Index</th>
        <th scope="col">Field</th>
        <th scope="col">Type</th>
        <th scope="col">Meaning</th>
      </tr>
    </thead>
    <tbody>
${rows}
    </tbody>
  </table>
</div>`;
}

function renderCodeBlock(label: string, code: string): string {
  return `<div class="code-block">
  <div class="code-head">
    <span class="code-label">${escapeHtml(label)}</span>
    <button type="button" class="copy-code-btn" data-copy-text="${escapeHtml(code)}" aria-label="Copy ${escapeHtml(label)} snippet">${SVG_COPY}<span data-copy-label>Copy</span></button>
  </div>
  <pre><code>${escapeHtml(code)}</code></pre>
</div>`;
}

const PROGRESSIVE_SCRIPT = `(() => {
  const root = document.documentElement;
  const themeBtn = document.querySelector('[data-theme-toggle]');
  if (themeBtn) {
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const currentTheme = () => root.getAttribute('data-theme') || (mq.matches ? 'dark' : 'light');
    const syncThemeBtn = () => {
      const dark = currentTheme() === 'dark';
      themeBtn.setAttribute('aria-label', dark ? 'Switch to light theme' : 'Switch to dark theme');
      themeBtn.setAttribute('aria-pressed', String(dark));
      const label = themeBtn.querySelector('[data-theme-label]');
      if (label) label.textContent = dark ? 'Light' : 'Dark';
    };
    try {
      const saved = localStorage.getItem('msss-api-theme');
      if (saved === 'light' || saved === 'dark') root.setAttribute('data-theme', saved);
    } catch {}
    syncThemeBtn();
    themeBtn.addEventListener('click', () => {
      const next = currentTheme() === 'dark' ? 'light' : 'dark';
      root.setAttribute('data-theme', next);
      try { localStorage.setItem('msss-api-theme', next); } catch {}
      syncThemeBtn();
    });
    mq.addEventListener?.('change', syncThemeBtn);
  }

  // Copy buttons with polite live feedback
  const live = document.querySelector('[data-live-status]');
  const checkIcon = ${JSON.stringify(SVG_CHECK)};
  const copyIcon = ${JSON.stringify(SVG_COPY)};
  document.querySelectorAll('[data-copy-text]').forEach((btn) => {
    let timer;
    btn.addEventListener('click', async () => {
      const text = btn.getAttribute('data-copy-text') || '';
      try {
        await navigator.clipboard.writeText(text);
      } catch {
        const ta = document.createElement('textarea');
        ta.value = text;
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.select();
        try { document.execCommand('copy'); } catch {}
        ta.remove();
      }
      clearTimeout(timer);
      btn.setAttribute('data-copied', 'true');
      const labelEl = btn.querySelector('[data-copy-label]');
      const prev = labelEl ? labelEl.textContent : '';
      const iconEl = btn.querySelector('svg');
      if (iconEl) iconEl.outerHTML = checkIcon;
      if (labelEl) labelEl.textContent = 'Copied';
      if (live) live.textContent = 'Copied to clipboard.';
      timer = setTimeout(() => {
        btn.removeAttribute('data-copied');
        const curIcon = btn.querySelector('svg');
        if (curIcon) curIcon.outerHTML = copyIcon;
        if (labelEl) labelEl.textContent = prev || 'Copy';
      }, 1800);
    });
  });

  // Progressive month year + completeness filter + collapse
  const controls = document.querySelector('[data-month-controls]');
  const rows = [...document.querySelectorAll('[data-month-row]')];
  if (controls && rows.length) {
    controls.hidden = false;
    const yearButtons = [...controls.querySelectorAll('[data-filter-year]')];
    const statusButtons = [...controls.querySelectorAll('[data-filter-status]')];
    const summary = controls.querySelector('[data-filter-summary]');
    const emptyRow = document.querySelector('[data-filter-empty]');
    const expandWrap = document.querySelector('[data-expand-wrap]');
    const expandBtn = document.querySelector('[data-expand-months]');
    let activeYear = 'all';
    let activeStatus = 'all';
    let expanded = false;

    const renderFilter = () => {
      let shown = 0;
      let matched = 0;
      const isDefault = activeYear === 'all' && activeStatus === 'all';
      rows.forEach((tr) => {
        const matchesYear = activeYear === 'all' || tr.getAttribute('data-year') === activeYear;
        const matchesStatus = activeStatus === 'all' || tr.getAttribute('data-status') === activeStatus;
        if (!matchesYear || !matchesStatus) {
          tr.hidden = true;
          return;
        }
        matched++;
        const overflow = isDefault && !expanded && tr.hasAttribute('data-overflow');
        tr.hidden = overflow;
        if (!overflow) shown++;
      });
      if (emptyRow) emptyRow.hidden = matched > 0;
      if (expandWrap) {
        expandWrap.hidden = !(isDefault && !expanded && matched > shown);
      }
      if (summary) {
        const noun = shown === 1 ? 'month' : 'months';
        if (isDefault) {
          summary.textContent = 'Showing ' + shown + ' of ' + rows.length + ' months';
        } else {
          const scope = [activeStatus !== 'all' ? activeStatus : '', activeYear !== 'all' ? 'in ' + activeYear : ''].filter(Boolean).join(' ');
          summary.textContent = 'Showing ' + shown + ' ' + noun + (scope ? ' (' + scope + ')' : '');
        }
      }
    };

    yearButtons.forEach((b) => {
      b.addEventListener('click', () => {
        activeYear = b.getAttribute('data-filter-year') || 'all';
        yearButtons.forEach((other) => other.setAttribute('aria-pressed', String(other === b)));
        renderFilter();
      });
    });

    statusButtons.forEach((b) => {
      b.addEventListener('click', () => {
        activeStatus = b.getAttribute('data-filter-status') || 'all';
        statusButtons.forEach((other) => other.setAttribute('aria-pressed', String(other === b)));
        renderFilter();
      });
    });

    if (expandBtn) {
      expandBtn.addEventListener('click', () => {
        expanded = true;
        renderFilter();
      });
    }

    renderFilter();
  }

  // Active section tracking in the left contents rail
  const navLinks = [...document.querySelectorAll('.rail-link[href^="#"]')];
  const sections = navLinks
    .map((a) => document.querySelector(a.getAttribute('href')))
    .filter(Boolean);
  if ('IntersectionObserver' in window && sections.length) {
    const setActive = (id) => {
      navLinks.forEach((a) => {
        const isCurrent = a.getAttribute('href') === '#' + id;
        if (isCurrent) a.setAttribute('aria-current', 'true');
        else a.removeAttribute('aria-current');
      });
    };
    setActive(sections[0].id);
    const io = new IntersectionObserver(
      (entries) => {
        const visible = entries.filter((e) => e.isIntersecting).sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top);
        if (visible.length) setActive(visible[0].target.id);
      },
      { rootMargin: '-12% 0px -70% 0px', threshold: 0 },
    );
    sections.forEach((sec) => io.observe(sec));
  }
})();`;

export function renderLandingPage(index: HistoryIndex, opts: LandingPageOptions = {}): string {
  const u = index.datasets.urgences;
  const apiBase = (opts.apiBaseUrl ?? DEFAULT_HISTORY_API_URL).replace(/\/+$/, '');
  const gaps = u.gaps ?? [];
  const months = u.months;
  const completeCount = months.filter((m) => m.complete).length;
  const activeCount = months.length - completeCount;
  const latestMonth = months.length ? months[months.length - 1]! : null;
  const sampleMonthSlug = latestMonth ? latestMonth.month : 'YYYY-MM';
  const shortCommit = index.archiveCommit ? index.archiveCommit.slice(0, 7) : null;
  const commitHref = index.archiveCommit ? `${REPO_URL}/commit/${encodeURIComponent(index.archiveCommit)}` : null;

  const facilityDisplay =
    opts.facilityCount && opts.facilityCount > 0 ? formatInt(opts.facilityCount) : u.snapshots > 0 ? 'Reported per month' : '0';

  const spanMarkup =
    u.first && u.last
      ? `<span class="nowrap">${escapeHtml(formatDateOnly(u.first))}</span> → <span class="nowrap">${escapeHtml(formatDateOnly(u.last))}</span>`
      : 'No snapshots yet';

  const monthsSub =
    months.length > 0
      ? `${formatInt(completeCount)} complete · ${formatInt(activeCount)} active`
      : 'None published';

  const longestGap = gaps.reduce<HistoryGap | null>((best, g) => (!best || g.hours > best.hours ? g : best), null);
  const gapsSub =
    gaps.length === 0
      ? `None over ${GAP_HOURS} h`
      : longestGap
        ? `Longest: ${formatDurationHours(longestGap.hours)}`
        : `${formatInt(gaps.length)} recorded`;

  const curlSnippet = `# Inspect archive coverage, span, and gaps
curl -s ${apiBase}/index.json \\
  | jq '.datasets.urgences | {snapshots, first, last, gaps: (.gaps | length)}'

# Fetch one monthly snapshot bundle (${sampleMonthSlug})
curl -s ${apiBase}/urgences/${sampleMonthSlug}.json \\
  | jq '{month, complete, snapshots: (.snapshots | length), sample: .facilities[0].name}'`;

  const cliSnippet = `# Typical hourly crowding by weekday and hour across Montréal
quebec-sante urgences-historique --region montreal --by weekday-hour --json

# Compare CHU Sainte-Justine's latest archived snapshot against its 28-day profile
quebec-sante urgences-historique --id 51222800 --days 28 --table`;

  const sample = opts.sampleDocument ?? null;
  const schemaLabel = sample
    ? `api/v1/urgences/${sample.month}.json (1-snapshot excerpt from build)`
    : 'Schema v1 structure (illustrative — no snapshots archived yet)';
  const schemaExample = sample
    ? `{
  "schema": ${index.schema},
  "dataset": "urgences",
  "source": ${JSON.stringify(sample.source)},
  "month": ${JSON.stringify(sample.month)},
  "complete": ${String(sample.complete)},
  "fields": [
    "stretchersFunctional", "stretchersOccupied", "over24h", "over48h",
    "totalPresent", "waitingForCare", "dmsStretcher", "dmsAmbulatory"
  ],
  "snapshots": [${JSON.stringify(sample.snapshot)}],
  "facilities": [
    {
      "id": ${JSON.stringify(sample.facility.id)},
      "name": ${JSON.stringify(sample.facility.name)},
      "establishment": ${JSON.stringify(sample.facility.establishment)},
      "regionCode": ${JSON.stringify(sample.facility.regionCode)},
      "region": ${JSON.stringify(sample.facility.region)},
      "values": [${JSON.stringify(sample.facility.values)}]
    }
  ]
}`
    : `{
  "schema": ${index.schema},
  "dataset": "urgences",
  "source": ${JSON.stringify(u.source)},
  "month": "<YYYY-MM>",
  "complete": true,
  "fields": [
    "stretchersFunctional", "stretchersOccupied", "over24h", "over48h",
    "totalPresent", "waitingForCare", "dmsStretcher", "dmsAmbulatory"
  ],
  "snapshots": ["<YYYY-MM-DDTHH:MM>"],
  "facilities": [
    {
      "id": "<MSSS permit ID>",
      "name": "<Facility name>",
      "establishment": "<Establishment name>",
      "regionCode": "<RSS code>",
      "region": "<Region name>",
      "values": [[null, null, null, null, null, null, null, null]]
    }
  ]
}`;

  const latestMonthLink = latestMonth
    ? `Latest: <a href="api/v1/${escapeHtml(latestMonth.path)}"><code>api/v1/${escapeHtml(latestMonth.path)}</code></a>.`
    : '';

  const commitMarkup =
    shortCommit && commitHref
      ? `<a href="${escapeHtml(commitHref)}"><code>${escapeHtml(shortCommit)}</code></a>`
      : `<code>—</code>`;

  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>MSSS urgences history API — Québec ER snapshot archive</title>
<meta name="description" content="Static JSON archive of Québec MSSS hourly emergency-room occupancy snapshots, with documented coverage gaps and monthly downloads.">
<style>${LANDING_CSS}</style>
</head>
<body>
<a class="skip-link" href="#main">Skip to main content</a>
<div class="sr-only" aria-live="polite" data-live-status></div>

<header class="masthead">
  <div class="masthead-inner">
    <div class="masthead-brand">
      ${SVG_BRAND}
      <a class="masthead-title" href="#overview">MSSS urgences history API</a>
      <span class="masthead-tag">schema v${index.schema}</span>
    </div>
    <div class="masthead-actions">
      <a class="masthead-link" href="${escapeHtml(ARCHIVE_URL)}"><span>GitHub archive</span>${SVG_EXTERNAL}</a>
      <a class="masthead-link" href="${escapeHtml(DONNEES_QUEBEC_URL)}"><span>Données Québec</span>${SVG_EXTERNAL}</a>
      <button type="button" class="theme-toggle" data-theme-toggle aria-label="Switch theme" aria-pressed="false">
        ${SVG_THEME_SUN}${SVG_THEME_MOON}<span data-theme-label>Dark</span>
      </button>
    </div>
  </div>
</header>

<div class="doc-shell">
  <nav class="doc-rail" aria-label="On this page">
    <p class="rail-heading">Reference</p>
    <ul class="rail-list">
      <li><a class="rail-link" href="#overview">Overview</a></li>
      <li><a class="rail-link" href="#endpoints">Endpoints</a></li>
      <li><a class="rail-link" href="#coverage">Coverage &amp; gaps</a></li>
      <li><a class="rail-link" href="#archive">Monthly archive</a></li>
      <li><a class="rail-link" href="#schema">Schema v${index.schema}</a></li>
      <li><a class="rail-link" href="#cli">CLI &amp; caveats</a></li>
    </ul>
    <div class="rail-meta">
      <div class="rail-meta-row"><span class="rail-meta-label">Built</span><code>${escapeHtml(formatUtcStamp(index.generatedAt))}</code></div>
      <div class="rail-meta-row"><span class="rail-meta-label">Commit</span>${commitMarkup}</div>
      <div class="rail-meta-row"><span class="rail-meta-label">Snapshots</span><code class="num">${escapeHtml(formatInt(u.snapshots))}</code></div>
    </div>
  </nav>

  <main id="main" class="doc-main">
    <section id="overview" class="doc-section">
      <h1>MSSS urgences history API</h1>
      <p class="lead">Static JSON built from the hourly snapshots of Québec’s emergency-room occupancy file, archived byte for byte in <a href="${escapeHtml(ARCHIVE_URL)}">quebec-sante-cli/archive</a> and served for <code>quebec-sante urgences-historique</code> and direct HTTP clients.</p>

      <div class="action-row">
        <a class="btn btn-primary" href="api/v1/index.json">Open <code>api/v1/index.json</code>${SVG_ARROW_RIGHT}</a>
        <div class="endpoint-copy-bar">
          <span class="endpoint-copy-url" title="${escapeHtml(apiBase)}">${escapeHtml(apiBase)}</span>
          <button type="button" class="endpoint-copy-btn" data-copy-text="${escapeHtml(apiBase)}" aria-label="Copy API base URL">${SVG_COPY}<span data-copy-label>Copy URL</span></button>
        </div>
      </div>

      <div class="provenance-inline" aria-label="Build metadata">
        <span>Built <time datetime="${escapeHtml(index.generatedAt)}" class="mono">${escapeHtml(formatUtcStamp(index.generatedAt))}</time></span>
        <span>Commit ${commitMarkup}</span>
      </div>

      <ol class="pipeline" aria-label="Archive build pipeline">
        <li class="pipeline-step"><span class="pipeline-name"><span>MSSS hourly CSV</span>${SVG_PIPE_ARROW}</span><span class="pipeline-detail">Overwritten hourly</span></li>
        <li class="pipeline-step"><span class="pipeline-name"><span>Git archive/</span>${SVG_PIPE_ARROW}</span><span class="pipeline-detail">Verbatim Latin-1 bytes</span></li>
        <li class="pipeline-step"><span class="pipeline-name"><span>Static JSON API</span>${SVG_PIPE_ARROW}</span><span class="pipeline-detail">GitHub Pages build</span></li>
        <li class="pipeline-step"><span class="pipeline-name"><span>CLI &amp; HTTP clients</span></span><span class="pipeline-detail">quebec-sante or curl</span></li>
      </ol>

      <dl class="ledger" aria-label="Archive summary">
        <div class="ledger-cell">
          <dt class="ledger-term">Archived snapshots</dt>
          <dd class="ledger-val">${escapeHtml(formatInt(u.snapshots))}</dd>
          <dd class="ledger-sub">${escapeHtml(u.skippedVersions === 0 ? '0 parse failures' : `${formatInt(u.skippedVersions)} skipped`)}</dd>
        </div>
        <div class="ledger-cell">
          <dt class="ledger-term">Coverage span</dt>
          <dd class="ledger-val ledger-val-span">${spanMarkup}</dd>
          <dd class="ledger-sub">Québec local time</dd>
        </div>
        <div class="ledger-cell">
          <dt class="ledger-term">Monthly bundles</dt>
          <dd class="ledger-val">${escapeHtml(formatInt(months.length))}</dd>
          <dd class="ledger-sub">${escapeHtml(monthsSub)}</dd>
        </div>
        <div class="ledger-cell">
          <dt class="ledger-term">Latest snapshot</dt>
          <dd class="ledger-val">${escapeHtml(formatStamp(u.last))}</dd>
          <dd class="ledger-sub">Source <code>Mise_a_jour</code></dd>
        </div>
        <div class="ledger-cell">
          <dt class="ledger-term">Archive gaps (&gt; ${GAP_HOURS} h)</dt>
          <dd class="ledger-val">${escapeHtml(formatInt(gaps.length))}</dd>
          <dd class="ledger-sub">${escapeHtml(gapsSub)}</dd>
        </div>
        <div class="ledger-cell">
          <dt class="ledger-term">Facilities (latest month)</dt>
          <dd class="ledger-val">${escapeHtml(facilityDisplay)}</dd>
          <dd class="ledger-sub">Keyed by MSSS permit ID</dd>
        </div>
      </dl>

      ${renderContinuityPlate(u.first, u.last, u.snapshots, gaps)}
    </section>

    <section id="endpoints" class="doc-section">
      <h2>Endpoints &amp; quickstart</h2>
      <p>The API is plain static JSON with no API key, no rate limit, and no server runtime. Start with <code>index.json</code> to discover available months and verify whether a cached month changed after a backfill.</p>

      <div class="table-wrap">
        <table class="table-stack">
          <thead>
            <tr>
              <th scope="col">Path</th>
              <th scope="col">Caching rule</th>
              <th scope="col">Contents</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td class="cell-mono" data-label="Path"><a href="api/v1/index.json"><code>api/v1/index.json</code></a></td>
              <td data-label="Caching rule">Refresh ~30 min</td>
              <td data-label="Contents">Dataset metadata, snapshot count, earliest and latest timestamps, every gap over ${GAP_HOURS} h, and the full month catalog.</td>
            </tr>
            <tr>
              <td class="cell-mono" data-label="Path"><code>api/v1/urgences/YYYY-MM.json</code></td>
              <td data-label="Caching rule">Immutable while <code>complete: true</code> matches index; ~30 min for active month</td>
              <td data-label="Contents">Every hourly snapshot in that calendar month, stored column-wise per facility. ${latestMonthLink}</td>
            </tr>
          </tbody>
        </table>
      </div>

      <h3>Query with curl</h3>
      ${renderCodeBlock('curl + jq', curlSnippet)}

      <h3>Query with quebec-sante</h3>
      ${renderCodeBlock('quebec-sante CLI', cliSnippet)}
    </section>

    <section id="coverage" class="doc-section">
      <h2>Coverage &amp; gaps</h2>
      <p>Gaps are a normal, permanent property of this archive. MSSS overwrites its hourly CSV in place and blocks GitHub’s cloud runners with HTTP 403, so snapshots are collected from a self-hosted cron job and historical imports. Any silence longer than ${GAP_HOURS} hours between two snapshots is recorded in <code>index.json</code> under <code>datasets.urgences.gaps</code>.</p>

      <div class="table-wrap">
        <table class="table-stack">
          <thead>
            <tr>
              <th scope="col">Missing-data state</th>
              <th scope="col">Where it appears</th>
              <th scope="col">Meaning</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td data-label="Missing-data state"><span class="status-pill status-gap"><span class="mark mark-dash" aria-hidden="true"></span>Not archived</span></td>
              <td class="cell-mono" data-label="Where it appears"><code>datasets.urgences.gaps</code></td>
              <td data-label="Meaning">No snapshot archived for over ${GAP_HOURS} hours. Either the collector missed those hours or MSSS skipped a publication; the archive cannot tell which.</td>
            </tr>
            <tr>
              <td data-label="Missing-data state"><span class="status-pill status-unreported"><span class="mark mark-half" aria-hidden="true"></span>Not reporting</span></td>
              <td class="cell-mono" data-label="Where it appears"><code>values[i]</code> tuple</td>
              <td data-label="Meaning">The snapshot lists the facility, but MSSS published blank stretcher figures (<code>null</code> entries in the 8-value tuple).</td>
            </tr>
            <tr>
              <td data-label="Missing-data state"><span class="status-pill status-neutral"><span class="mark mark-square" aria-hidden="true"></span>Absent</span></td>
              <td class="cell-mono" data-label="Where it appears"><code>values[i] === null</code></td>
              <td data-label="Meaning">The facility did not appear in that snapshot’s CSV at all.</td>
            </tr>
          </tbody>
        </table>
      </div>

      ${renderGapsTable(gaps)}
    </section>

    <section id="archive" class="doc-section">
      <h2>Monthly archive</h2>
      <p>Months are keyed by MSSS’s own <code>Mise_a_jour</code> timestamp (Québec local time). A month marked <strong>Complete</strong> no longer receives live hourly appends; keep a local cache while its <code>snapshots</code>, <code>first</code>, and <code>last</code> match <code>index.json</code>.</p>
      ${renderMonthsCatalog(months, opts.monthSizes ?? {})}
    </section>

    <section id="schema" class="doc-section">
      <h2>Schema v${index.schema}</h2>
      <p>Each monthly file pairs an ascending <code>snapshots[]</code> timestamp array with a <code>facilities[]</code> array sorted by stable MSSS permit number (<code>id</code>). Each <code>values[i]</code> entry corresponds to <code>snapshots[i]</code> as an 8-element positional tuple in the order declared by <code>fields</code>.</p>

      ${renderSchemaTable()}

      <h3>Monthly document shape</h3>
      ${renderCodeBlock(schemaLabel, schemaExample)}
    </section>

    <section id="cli" class="doc-section">
      <h2>CLI &amp; public-health caveats</h2>

      <div class="cli-panel">
        <p>This static API is built for <a href="${escapeHtml(REPO_URL)}"><strong>quebec-sante-cli</strong></a>, a deterministic CLI and AI-agent skill covering Québec’s MSSS open-data feeds: live ER occupancy (<code>urgences</code>), archived ER history (<code>urgences-historique</code>), fiscal-year ER indicators (<code>urgences-cumulatif</code>), weekly clinic appointment offers (<code>cliniques</code>), and surgical waitlists (<code>chirurgies</code>).</p>
        <div class="cli-links">
          <a href="${escapeHtml(REPO_URL)}">Repository &amp; CLI install${SVG_EXTERNAL}</a>
          <a href="${escapeHtml(ARCHIVE_URL)}">Raw byte-for-byte CSV archive${SVG_EXTERNAL}</a>
          <a href="${escapeHtml(ARCHIVE_DOCS_URL)}">Archive job &amp; backfill notes${SVG_EXTERNAL}</a>
        </div>
      </div>

      <aside class="notice notice-caveat" aria-label="Public-health caveat">
        <div class="notice-head">${SVG_ALERT}<span>What this data does not say</span></div>
        <p><strong>Possible emergency:</strong> If you or someone with you may have a serious medical issue, call <strong>911</strong> or go to the nearest emergency room now. When unsure how serious a problem is, call <strong>Info-Santé 811</strong> (a nurse, 24/7).</p>
        <p><strong>Occupancy is not a wait time:</strong> Stretcher occupancy, waiting counts, and past profiles never predict how long an individual patient will wait. Emergency rooms see patients by triage priority, and crowding changes quickly. For MSSS’s official non-priority wait estimate per hospital, visit <a href="${escapeHtml(QUEBEC_URGENCES_URL)}">Québec.ca — Situation dans les urgences</a>.</p>
        <p><strong>Nulls and timestamps:</strong> Every snapshot stamp is Québec local wall-clock time (<code>Mise_a_jour</code>). A <code>null</code> value means MSSS did not report that figure — never zero and never calm.</p>
      </aside>
    </section>
  </main>
</div>

<footer class="doc-footer">
  <div class="footer-inner">
    <div>
      <p>Data © Gouvernement du Québec (MSSS), published on <a href="${escapeHtml(DONNEES_QUEBEC_URL)}">Données Québec</a>. Code is MIT-licensed.</p>
      <p>Schema v${index.schema} · Built <time datetime="${escapeHtml(index.generatedAt)}" class="mono">${escapeHtml(formatUtcStamp(index.generatedAt))}</time> · Archive commit ${commitMarkup}</p>
    </div>
    <div class="footer-links">
      <a href="api/v1/index.json">index.json</a>
      <a href="${escapeHtml(u.source)}">Canonical MSSS CSV</a>
      <a href="${escapeHtml(ARCHIVE_URL)}">Git archive</a>
      <a href="${escapeHtml(REPO_URL)}">quebec-sante-cli</a>
    </div>
  </div>
</footer>

<script>${PROGRESSIVE_SCRIPT}</script>
</body>
</html>
`;
}
