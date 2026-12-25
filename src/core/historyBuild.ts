/**
 * I/O side of the static history API: read every archived version of the
 * hourly ER CSV from git history, and write the site (api/v1 + a landing page)
 * that GitHub Pages serves. Run via scripts/build-api.ts.
 */
import { spawnSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { buildHistory, DEFAULT_HISTORY_API_URL, type ArchivedVersion, type HistoryIndex, type UrgencesHistoryMonth } from './history';
import { renderLandingPage, type LandingSampleDocument } from './landingPage';

/** Path of the hourly ER CSV inside the archive (see scripts/archive-sources.sh). */
export const URGENCES_ARCHIVE_PATH = 'archive/urgences/Releve_horaire_urgences_7jours_nbpers.csv';

const BATCH = 400;

function git(repo: string, args: string[], input?: string): Buffer {
  const r = spawnSync('git', args, { cwd: repo, input, maxBuffer: 1 << 30 });
  if (r.status !== 0) {
    throw new Error(`git ${args.join(' ')} failed: ${r.stderr?.toString().trim()}`);
  }
  return r.stdout;
}

/**
 * Every committed version of `path`, oldest first, decoded from Latin-1 (the
 * archive holds MSSS's bytes verbatim). Streams blobs through
 * `git cat-file --batch` in chunks so memory stays bounded.
 *
 * `--full-history` because versions can reach main through a merge (the
 * imported history in docs/archive-job.md): by default `git log -- path`
 * follows only the parent the merge result matches, and drops the merged
 * branch's versions. Merges are skipped since their content is a parent's.
 */
export function* archivedVersions(repo: string, path = URGENCES_ARCHIVE_PATH): Generator<ArchivedVersion> {
  const commits = git(repo, ['log', '--full-history', '--no-merges', '--reverse', '--format=%H', '--', path])
    .toString('utf8')
    .split('\n')
    .filter(Boolean);
  for (let i = 0; i < commits.length; i += BATCH) {
    const chunk = commits.slice(i, i + BATCH);
    const out = git(repo, ['cat-file', '--batch'], chunk.map((c) => `${c}:${path}\n`).join(''));
    let pos = 0;
    for (const commit of chunk) {
      const nl = out.indexOf(0x0a, pos);
      const header = out.subarray(pos, nl).toString('utf8');
      pos = nl + 1;
      const m = /^\S+ blob (\d+)$/.exec(header);
      if (!m) continue; // "missing": the file was deleted in this commit
      const size = Number(m[1]);
      const csv = out.subarray(pos, pos + size).toString('latin1');
      pos += size + 1; // content + trailing newline
      yield { ref: commit.slice(0, 12), csv };
    }
  }
}

const FONTS_SOURCE_DIR = resolve(__dirname, '..', '..', 'assets', 'fonts');

function copyStaticFonts(outDir: string): void {
  if (!existsSync(FONTS_SOURCE_DIR)) return;
  const dest = join(outDir, 'assets', 'fonts');
  mkdirSync(dest, { recursive: true });
  for (const file of readdirSync(FONTS_SOURCE_DIR)) {
    if (file.endsWith('.woff2')) {
      copyFileSync(join(FONTS_SOURCE_DIR, file), join(dest, file));
    }
  }
}

/** Pick one real reporting facility from the latest archived snapshot for the schema excerpt. */
export function extractSampleDocument(month: UrgencesHistoryMonth | undefined): LandingSampleDocument | null {
  if (!month || month.snapshots.length === 0) return null;
  const lastIdx = month.snapshots.length - 1;
  const snapshot = month.snapshots[lastIdx]!;
  const reporting =
    month.facilities.find((f) => f.id === '51222800' && f.values[lastIdx]?.some((v) => v !== null)) ??
    month.facilities.find((f) => f.values[lastIdx]?.some((v) => v !== null)) ??
    month.facilities.find((f) => f.values[lastIdx] !== null);
  if (!reporting) return null;
  const vals = reporting.values[lastIdx];
  if (!vals) return null;
  return {
    month: month.month,
    complete: month.complete,
    source: month.source,
    snapshot,
    facility: {
      id: reporting.id,
      name: reporting.name,
      establishment: reporting.establishment,
      regionCode: reporting.regionCode,
      region: reporting.region,
      values: vals,
    },
  };
}

/**
 * Build the site into `outDir` (wiped first): `index.html`, `assets/fonts/*`,
 * `api/v1/index.json` and one `api/v1/urgences/<YYYY-MM>.json` per month.
 */
export function buildApiSite(
  repo: string,
  outDir: string,
  opts: { generatedAt?: string; warn?: (msg: string) => void } = {},
): HistoryIndex {
  const head = git(repo, ['rev-parse', 'HEAD']).toString('utf8').trim();
  const { index, months } = buildHistory(archivedVersions(repo), {
    generatedAt: opts.generatedAt ?? new Date().toISOString(),
    archiveCommit: head,
    warn: opts.warn,
  });
  rmSync(outDir, { recursive: true, force: true });
  const api = join(outDir, 'api', 'v1');
  mkdirSync(join(api, 'urgences'), { recursive: true });
  const monthSizes: Record<string, number> = {};
  for (const m of months) {
    const json = JSON.stringify(m);
    monthSizes[m.month] = Buffer.byteLength(json, 'utf8');
    writeFileSync(join(api, 'urgences', `${m.month}.json`), json);
  }
  const latestMonth = months.length ? months[months.length - 1] : undefined;
  const facilityCount = latestMonth ? latestMonth.facilities.length : 0;
  const sampleDocument = extractSampleDocument(latestMonth);
  writeFileSync(join(api, 'index.json'), JSON.stringify(index, null, 2));
  copyStaticFonts(outDir);
  writeFileSync(join(outDir, 'index.html'), renderLandingPage(index, { facilityCount, monthSizes, sampleDocument }));
  writeFileSync(join(outDir, '.nojekyll'), '');
  return index;
}

export { DEFAULT_HISTORY_API_URL };
