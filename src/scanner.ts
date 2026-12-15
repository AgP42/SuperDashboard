/**
 * Device scanner for the Stars and Keywords zones.
 * Walks user-chosen folders via the native listDir (gives mtime), then reads
 * five-stars / keywords through the SDK. Notes only (SDK APIs don't cover PDFs).
 */
import {NativeModules} from 'react-native';
import {PluginCommAPI, PluginFileAPI, PluginNoteAPI} from 'sn-plugin-lib';

import {starLineImages, starLineTexts, LineImg, unwrap} from './starText';
import {LineMode} from './config';
import {cacheDir, LEGACY_CACHE_DIR} from './paths';
import {SD_SYSTEM_DIR, sdRoots} from './storage';
import {plog, SLOW_MS, timedSync} from './perf';
import {invalidateAllListings, invalidateDirs, listDirCached, parentDir} from './dirlist';

const {DashboardNative} = NativeModules;

const MAX_FILES = 800; // safety cap on notes collected in one scan
const MAX_DIRS = 600; // safety cap on directories visited (bounds full-device scans)
const DEVICE_ROOT = '/storage/emulated/0'; // scanned when no folder is selected

interface DirEntry {
  name: string;
  path: string;
  isDir: boolean;
  mtime: number;
}

// The SDK's per-file APIs aren't re-entrant: running the Stars and Keywords
// scans concurrently (both auto-scan on mount) makes one fail silently. Serialize
// all scans so only one runs at a time. `queued` tracks the burst: while >0,
// scans queued together may share one directory walk (see collectNotes).
let scanChain: Promise<unknown> = Promise.resolve();
let queued = 0;
function serialize<T>(fn: () => Promise<T>): Promise<T> {
  queued++;
  const run = scanChain.then(fn, fn);
  scanChain = run.then(
    () => undefined,
    () => undefined,
  ).then(() => {
    if (--queued === 0) walkCache.clear();
  });
  return run;
}

// Dedupe concurrent scans of the same folder set (several zones scanning the
// same folders share one scan instead of each redoing the work).
const inflight = new Map<string, Promise<any>>();
/** Canonical key for a folder set (also used by the session cache). */
export function foldersKey(folders: string[]): string {
  return (folders ?? []).slice().sort().join('|');
}
function dedupe<T>(key: string, fn: () => Promise<T>): Promise<T> {
  const existing = inflight.get(key);
  if (existing) return existing as Promise<T>;
  const p = fn().finally(() => inflight.delete(key));
  inflight.set(key, p);
  return p;
}

export interface NoteFile {
  path: string;
  mtime: number;
}

// Skip the huge Android tree and hidden dirs on a whole-device walk.
const SKIP_DIR = /^(Android|\.)/;
const LIST_CONCURRENCY = 24; // parallel listDir calls per batch

// Scans queued in the same burst (Stars then Keywords on one dashboard entry,
// serialized above) reuse one walk instead of redoing ~600 listDir round-trips.
// Cleared when the burst drains, so a later manual refresh walks fresh.
const walkCache = new Map<string, {files: NoteFile[]; truncated: boolean}>();

async function collectNotes(roots: string[]): Promise<{files: NoteFile[]; truncated: boolean}> {
  const key = foldersKey(roots);
  const hit = walkCache.get(key);
  if (hit) return hit;
  const res = await walkNotes(roots);
  walkCache.set(key, res);
  return res;
}

/** Recursively collect .note files under the given roots, newest first.
 *  BFS level-by-level with parallel listDir: a serial walk of ~600 dirs was
 *  the dominant scan cost (each listDir is a native round-trip). */
async function walkNotes(roots: string[]): Promise<{files: NoteFile[]; truncated: boolean}> {
  const out: NoteFile[] = [];
  // No folder selected → scan the whole device (bounded by the caps below).
  const start = [...(roots ?? [])].filter(Boolean);
  let frontier = start.length ? start : [DEVICE_ROOT];
  let truncated = false;
  const seen = new Set<string>();
  const t0 = Date.now();
  let levels = 0;

  while (frontier.length) {
    if (out.length >= MAX_FILES || seen.size >= MAX_DIRS) {
      truncated = true;
      break;
    }
    // Claim this level's unseen dirs (bounded by MAX_DIRS).
    const batch: string[] = [];
    for (const d of frontier) {
      if (seen.has(d)) continue;
      seen.add(d);
      batch.push(d);
      if (seen.size >= MAX_DIRS) break;
    }
    const next: string[] = [];
    for (let i = 0; i < batch.length; i += LIST_CONCURRENCY) {
      const slice = batch.slice(i, i + LIST_CONCURRENCY);
      const lists = await Promise.all(
        slice.map(d => listDirCached(d)),
      );
      for (const entries of lists) {
        for (const e of entries) {
          if (e.isDir) {
            if (!SKIP_DIR.test(e.name)) next.push(e.path);
          } else if (/\.note$/i.test(e.name)) {
            out.push({path: e.path, mtime: e.mtime});
          }
        }
      }
    }
    frontier = next;
    levels++;
  }
  out.sort((a, b) => b.mtime - a.mtime); // most recent first
  if (truncated || Date.now() - t0 >= 1000) plog(`walk ${start.length || 'device'} roots: ${seen.size} dirs listed, ${out.length} notes, ${levels} levels, ${Date.now() - t0}ms${truncated ? ' TRUNCATED' : ''}`);
  return {files: out, truncated};
}

export interface StarPage {
  page: number; // 1-based
  count: number; // stars on that page
  lines?: (LineImg | undefined)[]; // handwriting strip per star ('image', or 'text' fallback for failed OCR)
  texts?: string[]; // OCR text per star's line (lineMode 'text'; '' where OCR failed → image fallback)
}
export interface StarNote {
  file: string;
  mtime: number;
  pages: StarPage[];
}

// ---- Per-file scan cache (persisted) --------------------------------------
// Keyed by file path; invalidated by mtime. Lets a rescan skip every unchanged
// file (the SDK per-file calls are the cost); 2nd+ scans become near-instant.
// Stores ALL keywords (filter applied at assembly) so zones with different
// filters share it. Shared by Stars and Keywords so each file is read once.
interface FileScan {
  mtime: number;
  stars?: StarPage[]; // undefined = not scanned for stars yet
  starsLineMode?: LineMode; // which line preview is cached (recompute if the zone changes it)
  keywords?: {keyword: string; page: number}[]; // 1-based page; undefined = not scanned
}
const CACHE_FILE = 'scancache.json';
/** 2 = SDK refusals are no longer cached as "no stars / no keywords" (a v1 cache
 *  may hold such false negatives, so it is discarded once: one full rescan). */
const CACHE_VERSION = 2;
let fileCache: Map<string, FileScan> | null = null;
let cacheDirty = false;

async function loadCache(): Promise<Map<string, FileScan>> {
  if (fileCache) return fileCache;
  const map = new Map<string, FileScan>();
  const dir = await cacheDir();
  const t0 = Date.now();
  let bytes = 0;
  try {
    // Native reader like every other file read (fetch caches file:// URLs).
    let text: string = await DashboardNative.readTextFile(dir + CACHE_FILE);
    let migrated = false;
    if ((!text || !text.trim()) && dir !== LEGACY_CACHE_DIR) {
      // One-time migration from the old MyStyle location (cloud-synced;
      // caches don't belong there). Deleted after the first private save.
      text = await DashboardNative.readTextFile(LEGACY_CACHE_DIR + CACHE_FILE);
      migrated = true;
    }
    if (text && text.trim()) {
      bytes = text.length;
      const obj = timedSync('scancache:parse', () => JSON.parse(text));
      if (obj.version === CACHE_VERSION) for (const [k, v] of Object.entries(obj.files ?? {})) map.set(k, v as FileScan);
      else plog(`scancache v${obj.version} discarded (now v${CACHE_VERSION}): one full rescan`);
      // Previews from before 2.6.1 hold a whole page per star (capped at 12 on
      // screen): drop them so the next scan cuts one strip per star. Only the
      // previews are redone, not the star reads.
      for (const e of map.values()) {
        if ((e.stars ?? []).some(p => (p.lines ?? []).some(l => l?.png && !l.strip))) {
          for (const p of e.stars ?? []) {
            delete p.lines;
            delete p.texts;
          }
          if (e.starsLineMode) e.starsLineMode = 'off';
          cacheDirty = true;
        }
      }
      if (migrated) {
        // Migrated entries reference line PNGs in the legacy dir, which we
        // purge; drop the previews so the next scan regenerates them in the
        // private dir instead of showing dead file paths.
        for (const e of map.values()) {
          for (const p of e.stars ?? []) {
            delete p.lines;
            delete p.texts;
          }
          if (e.starsLineMode) e.starsLineMode = 'off';
        }
        cacheDirty = true;
      }
    }
  } catch {
    /* no cache yet */
  }
  fileCache = map;
  if (Date.now() - t0 >= SLOW_MS) plog(`scancache load ${Date.now() - t0}ms ${Math.round(bytes / 1024)}KB ${map.size} files`);
  return map;
}

async function saveCache(): Promise<void> {
  if (!fileCache || !cacheDirty) return;
  const dir = await cacheDir();
  const t0 = Date.now();
  const json = JSON.stringify({version: CACHE_VERSION, files: Object.fromEntries(fileCache)});
  try {
    await DashboardNative.writeFile(dir + CACHE_FILE, json);
  } catch {
    // The plugin-private dir can be transiently read-only (seen on SmartNote
    // AI); one retry, then give up until the next scan.
    await new Promise(r => setTimeout(r, 300));
    try {
      await DashboardNative.writeFile(dir + CACHE_FILE, json);
    } catch {
      return;
    }
  }
  cacheDirty = false;
  if (Date.now() - t0 >= SLOW_MS) plog(`scancache save ${Date.now() - t0}ms ${Math.round(json.length / 1024)}KB ${fileCache.size} files`);
  purgeLegacyOnce(dir);
}

// After the cache lives privately, remove the old MyStyle copies (cache JSON
// and line PNGs) so nothing machine-only keeps syncing to the cloud.
let legacyPurged = false;
function purgeLegacyOnce(dir: string) {
  if (legacyPurged || dir === LEGACY_CACHE_DIR) return;
  legacyPurged = true;
  DashboardNative.pruneMatching?.(LEGACY_CACHE_DIR, CACHE_FILE, '').catch(() => {});
  DashboardNative.pruneMatching?.(LEGACY_CACHE_DIR, 'line_', '').catch(() => {});
}

/**
 * Garbage-collect line_*.png strips no longer referenced by any cached star;
 * a deleted star, an edited/removed note, or line preview switched off used to
 * leave its PNG behind forever (the only pruning was per-page at regeneration
 * time, which never runs for a page that lost its last star). Runs after every
 * Stars scan: keep what the cache references, delete the rest.
 */
async function sweepLineImages(): Promise<void> {
  if (!fileCache) return;
  const t0 = Date.now();
  let pruned = 0;
  try {
    const dir = await cacheDir();
    const keep = new Set<string>();
    for (const e of fileCache.values()) {
      for (const p of e.stars ?? []) {
        for (const img of p.lines ?? []) {
          if (img?.png) keep.add(img.png.substring(img.png.lastIndexOf('/') + 1));
        }
      }
    }
    const entries: DirEntry[] = (await DashboardNative.listDir(dir)) ?? [];
    for (const en of entries) {
      if (!en.isDir && en.name.startsWith('line_') && !keep.has(en.name)) {
        await DashboardNative.pruneMatching(dir, en.name, '');
        pruned++;
      }
    }
  } catch {
    /* best-effort GC */
  }
  if (pruned || Date.now() - t0 >= 300) plog(`line-image sweep ${Date.now() - t0}ms, ${pruned} pruned`);
}

/** An SDK call that refused (e.g. code 118, "the handwriting app is not open")
 *  must never be read as "nothing found": unwrap() hands back the error object,
 *  which read as "no stars", got cached, and hid starred notes until the note
 *  changed. Throw instead, so the file stays unscanned and is retried next scan. */
function okOrThrow(res: any, what: string): void {
  if (res && typeof res === 'object' && !Array.isArray(res) && res.success === false) {
    throw new Error(`${what}: ${res.error?.message ?? 'refused'}`);
  }
}

/** Per-scan counters for the perf log (reset by ensureScanned). */
const fileStats = {fileRead: 0, fileFail: 0, sdk: 0, refused: 0, verified: 0, mismatch: 0, verifyTries: 0};

/** Compare the native file reader with the SDK on the first few notes of each
 *  scan (beta check of the reader; counts only in the log). */
const VERIFY_PER_SCAN = 8;

async function scanFileStars(path: string, mode: LineMode, mtime: number): Promise<StarPage[]> {
  // Read the stars straight from the .note file: one native call, works with the
  // Notes app closed. The SDK is the fallback when the file can't be parsed.
  let pages: StarPage[] | null = null;
  try {
    const list: {page: number; count: number}[] = await DashboardNative.fileStars(path);
    pages = list.map(e => ({page: e.page, count: e.count})).sort((a, b) => a.page - b.page);
    fileStats.fileRead++;
  } catch (e: any) {
    // Reason code only, once per scan: the native message can carry the note's
    // path, which must never reach the log (the count is in the scan summary).
    if (++fileStats.fileFail === 1) plog(`stars: file read failed (${String(e?.code ?? 'error')}), using the SDK`);
  }
  if (pages && fileStats.verifyTries < VERIFY_PER_SCAN) {
    fileStats.verifyTries++;
    try {
      const sdk = await sdkStarPages(path);
      fileStats.verified++;
      const sig = (ps: StarPage[]) => ps.map(p => `${p.page}x${p.count}`).join(',');
      if (sig(pages) !== sig(sdk)) {
        fileStats.mismatch++;
        const n = (ps: StarPage[]) => `${ps.length} pages/${ps.reduce((s, p) => s + p.count, 0)} stars`;
        plog(`stars VERIFY MISMATCH: file=${n(pages)} [${sig(pages)}] sdk=${n(sdk)} [${sig(sdk)}]`);
      }
    } catch {
      // SDK refused (Notes app closed): it will refuse every note, so stop
      // asking for the rest of this scan.
      fileStats.verifyTries = VERIFY_PER_SCAN;
    }
  }
  if (!pages) {
    fileStats.sdk++;
    try {
      pages = await sdkStarPages(path);
    } catch (e) {
      fileStats.refused++;
      throw e;
    }
  }
  await addLinePreview(path, pages, mode, mtime);
  return pages;
}

/** Stars through the SDK (needs the Notes app; a refusal throws). 1-based pages. */
async function sdkStarPages(path: string): Promise<StarPage[]> {
  const raw = await PluginFileAPI.searchFiveStars(path);
  okOrThrow(raw, 'searchFiveStars');
  const pageIdx = unwrap<number[]>(raw) ?? [];
  if (!Array.isArray(pageIdx) || !pageIdx.length) return [];
  const counts = new Map<number, number>();
  // ⚠️ CHAUVET 1-INDEX: DEVICE-TEST. `p` is searchFiveStars' page index; we treat
  // it as 0-based and store StarPage.page 1-based for display/open. The round-trip
  // BACK to element APIs cancels (starLineImages/deleteStarByIndex pass page-1 = p,
  // and getElements/deleteElements use that same base), so star reads/deletes stay
  // correct even if the base shifted. What does NOT auto-cancel is this 1-based value
  // reaching the human "p.N" label and openFile/openNote: if Chauvet's searchFiveStars
  // is now 1-based, `p + 1` over-counts → the shown page and the opened page are one
  // too high. Verify on device; if so, drop the +1 here (and mirror in getKeyWords below).
  for (const p of pageIdx) counts.set(p + 1, (counts.get(p + 1) ?? 0) + 1); // 0→1-based
  return [...counts.entries()].map(([page, count]) => ({page, count})).sort((a, b) => a.page - b.page);
}

/** Populate pages[].lines (image) or .texts (OCR) per the mode ('off' = nothing).
 *  'text' falls back to a handwriting image for any line the (unreliable) OCR
 *  can't read. Clears the other mode's stale data so a switch doesn't show it. */
async function addLinePreview(path: string, pages: StarPage[], mode: LineMode, mtime: number): Promise<void> {
  for (const pg of pages) {
    pg.lines = undefined;
    pg.texts = undefined;
    if (mode === 'image') {
      pg.lines = await starLineImages(path, pg.page - 1, mtime);
    } else if (mode === 'text') {
      pg.texts = await starLineTexts(path, pg.page - 1);
      if (pg.texts.some(t => !t)) {
        // OCR failed on some lines → render the page once and keep the strip
        // only for those lines.
        const imgs = await starLineImages(path, pg.page - 1, mtime);
        pg.lines = pg.texts.map((t, k) => (t ? undefined : imgs[k]));
      }
    }
  }
}

async function scanFileKeywords(path: string): Promise<{keyword: string; page: number}[]> {
  const rawTotal = await PluginFileAPI.getNoteTotalPageNum(path);
  okOrThrow(rawTotal, 'getNoteTotalPageNum');
  const total = unwrap<number>(rawTotal) ?? 0;
  // ⚠️ CHAUVET 1-INDEX: DEVICE-TEST. This builds a 0-based page list [0..total-1]
  // for getKeyWords and treats the returned k.page as 0-based (→ +1 for display/open).
  // If Chauvet's getKeyWords is now 1-indexed, two things break together: page 0 in
  // the input list is invalid and the last page (index === total) is never queried
  // (missed keywords), and `k.page + 1` shows/opens one page too high. If device
  // testing confirms 1-indexing, use [1..total] here and drop the +1 below.
  const pageList = Array.from({length: total}, (_, k) => k);
  const rawKw = await PluginFileAPI.getKeyWords(path, pageList);
  okOrThrow(rawKw, 'getKeyWords');
  const kws = unwrap<any[]>(rawKw) ?? [];
  if (!Array.isArray(kws)) return [];
  return kws.map((k: any) => ({keyword: k?.keyword ?? '', page: (k?.page ?? 0) + 1}));
}

/** Bring each file's cache entry up to date for the requested dimensions. */
async function ensureScanned(
  files: NoteFile[],
  need: {stars?: boolean; lineMode?: LineMode; keywords?: boolean},
  onProgress?: (done: number, total: number, phase?: 'scan' | 'ocr') => void,
): Promise<Map<string, FileScan>> {
  const cache = await loadCache();
  const mode: LineMode = need.lineMode ?? 'off';
  let lastEmit = Date.now();
  const t0 = Date.now();
  Object.assign(fileStats, {fileRead: 0, fileFail: 0, sdk: 0, refused: 0, verified: 0, mismatch: 0, verifyTries: 0});
  let cached = 0;
  let starScans = 0;
  let starMs = 0;
  let previews = 0;
  let previewMs = 0;
  let kwScans = 0;
  let kwMs = 0;
  let failed = 0;
  let slowest = 0;
  for (let i = 0; i < files.length; i++) {
    const f = files[i];
    let e = cache.get(f.path);
    if (!e || e.mtime !== f.mtime) {
      e = {mtime: f.mtime}; // new or edited → discard stale results
      cache.set(f.path, e);
      cacheDirty = true;
    }
    let ocr = false;
    const tf = Date.now();
    let touched = false;
    try {
      if (need.stars) {
        if (e.stars === undefined) {
          const ts = Date.now();
          touched = true;
          e.stars = await scanFileStars(f.path, mode, f.mtime);
          starScans++;
          starMs += Date.now() - ts;
          e.starsLineMode = mode;
          cacheDirty = true;
          ocr = mode !== 'off' && e.stars.length > 0;
        } else if (mode !== 'off' && e.starsLineMode !== mode) {
          const ts = Date.now();
          touched = true;
          await addLinePreview(f.path, e.stars, mode, f.mtime);
          previews++;
          previewMs += Date.now() - ts;
          e.starsLineMode = mode;
          cacheDirty = true;
          ocr = e.stars.length > 0;
        }
      }
      if (need.keywords && e.keywords === undefined) {
        const tk = Date.now();
        touched = true;
        e.keywords = await scanFileKeywords(f.path);
        kwScans++;
        kwMs += Date.now() - tk;
        cacheDirty = true;
      }
    } catch {
      failed++; // unreadable file or SDK refusal: left unscanned, retried next scan
    }
    if (touched) slowest = Math.max(slowest, Date.now() - tf);
    else cached++;
    // Time-throttle progress (~3/s): a state update per file caused an e-ink
    // re-render storm (~80ms each). Throttling keeps the count moving smoothly on
    // a cold scan while a warm (all-cached) rescan stays one render.
    const now = Date.now();
    if (now - lastEmit >= 300) {
      onProgress?.(i + 1, files.length, ocr ? 'ocr' : 'scan');
      lastEmit = now;
    }
  }
  onProgress?.(files.length, files.length, 'scan'); // final
  const fs = fileStats;
  // An all-cached rescan (the usual open) has nothing to report.
  if (starScans || previews || kwScans || failed || fs.refused || fs.mismatch) plog(
    `scan files: ${files.length} notes (${need.stars ? `stars/${mode}` : ''}${need.keywords ? ' +keywords' : ''}), ${cached} cached, ` +
      `${starScans} star reads ${starMs}ms [file ${fs.fileRead}, file-fail ${fs.fileFail}, sdk ${fs.sdk}, refused ${fs.refused}, verified ${fs.verified}, mismatch ${fs.mismatch}], ` +
      `${previews} previews ${previewMs}ms, ${kwScans} keyword reads ${kwMs}ms, ${failed} failed, slowest ${slowest}ms, total ${Date.now() - t0}ms`,
  );
  await saveCache();
  return cache;
}

/**
 * Flush the note currently open in the editor (if it's a .note inside `roots`)
 * so a scan picks up stars/keywords on the page shown underneath, without the
 * user turning the page. saveCurrentNote() is the SDK's sanctioned way to
 * persist unsaved edits (the editor otherwise only auto-saves on page-turn).
 * Only call from a MANUAL refresh: flushing on every open foregrounded the
 * editor and made the dashboard flicker (the reverted v0.20.2 regression).
 * Best-effort; returns the flushed path or null.
 */
export async function flushCurrentNote(roots: string[]): Promise<string | null> {
  try {
    const path = unwrap<string>(await PluginCommAPI.getCurrentFilePath());
    if (!path || !/\.note$/i.test(path)) return null;
    const inScope =
      !roots.length ||
      roots.some(r => path === r || path.startsWith(r.endsWith('/') ? r : r + '/'));
    if (!inScope) return null;
    await PluginNoteAPI.saveCurrentNote();
    // Force a re-scan of this note even if its mtime didn't visibly change, and
    // drop the shared walk so the fresh mtime is picked up.
    fileCache?.delete(path);
    walkCache.clear();
    invalidateDirs([parentDir(path)]);
    return path;
  } catch {
    return null;
  }
}

/** Stars grouped by note (recent notes first). page is 1-based; count = stars on that page.
 *  lineMode 'image'/'text' adds a per-star line preview (slower scan). */
export function scanStars(
  roots: string[],
  lineMode: LineMode = 'off',
  alsoKeywords = false, // one pass also caches keywords → the Keywords zone is then instant
  onProgress?: (done: number, total: number, phase?: 'scan' | 'ocr') => void,
): Promise<{notes: StarNote[]; truncated: boolean; total: number}> {
  return dedupe('S#' + lineMode[0] + (alsoKeywords ? 'K' : '') + foldersKey(roots), () =>
    serialize(() => scanStarsImpl(roots, lineMode, alsoKeywords, onProgress)),
  );
}

async function scanStarsImpl(
  roots: string[],
  lineMode: LineMode,
  alsoKeywords: boolean,
  onProgress?: (done: number, total: number, phase?: 'scan' | 'ocr') => void,
): Promise<{notes: StarNote[]; truncated: boolean; total: number}> {
  const {files, truncated} = await collectNotes(roots);
  const cache = await ensureScanned(files, {stars: true, lineMode, keywords: alsoKeywords}, onProgress);
  await sweepLineImages(); // drop strips whose star/note is gone
  const notes: StarNote[] = [];
  for (const f of files) {
    const e = cache.get(f.path);
    if (!e?.stars || e.stars.length === 0) continue;
    // Return COPIES: addLinePreview mutates the per-file cache's StarPage objects
    // on a later mode switch, which would otherwise corrupt this returned snapshot.
    const pages =
      lineMode === 'off' ? e.stars.map(p => ({page: p.page, count: p.count})) : e.stars.map(p => ({...p}));
    notes.push({file: f.path, mtime: f.mtime, pages});
  }
  return {notes, truncated, total: files.length};
}

export interface KeywordHit {
  keyword: string;
  file: string;
  mtime: number;
  page: number; // 1-based
}

/** Flat keyword occurrences across the chosen roots (notes recent first). */
export function scanKeywords(
  roots: string[],
  alsoStars = false, // one pass also caches star detection → the Stars zone is then instant (no images)
  onProgress?: (done: number, total: number, phase?: 'scan' | 'ocr') => void,
): Promise<{hits: KeywordHit[]; truncated: boolean; total: number}> {
  // Dedupe by folders only (all keywords are scanned; per-zone keyword
  // selection is applied at render), so multiple keyword zones over the same
  // folders share one scan.
  return dedupe('K#' + (alsoStars ? 'S' : '') + '|' + foldersKey(roots), () =>
    serialize(() => scanKeywordsImpl(roots, alsoStars, onProgress)),
  );
}

async function scanKeywordsImpl(
  roots: string[],
  alsoStars: boolean,
  onProgress?: (done: number, total: number, phase?: 'scan' | 'ocr') => void,
): Promise<{hits: KeywordHit[]; truncated: boolean; total: number}> {
  const {files, truncated} = await collectNotes(roots);
  const cache = await ensureScanned(files, {keywords: true, stars: alsoStars}, onProgress);
  const hits: KeywordHit[] = [];
  for (const f of files) {
    const e = cache.get(f.path);
    if (!e?.keywords) continue;
    for (const k of e.keywords) {
      hits.push({keyword: k.keyword, file: f.path, mtime: f.mtime, page: k.page});
    }
  }
  return {hits, truncated, total: files.length};
}

// ---- Recent-modified fallback (Chauvet blocks /Recent from FILE:READ) --------
const RECENT_ROOTS = ['/storage/emulated/0/Note', '/storage/emulated/0/Document'];
const RECENT_EXT = /\.(note|pdf|epub|docx)$/i;
let recentCache: {at: number; files: string[]} | null = null;
const RECENT_TTL = 5_000; // only dedupes the simultaneous reads at dashboard open: notes are saved ~30 s after
// closing, so a longer cache hid the file just opened (Recent looked frozen in quick tests).
let sdRecentCache: {at: number; key: string; files: {path: string; mtime: number}[]} | null = null;
const SD_RECENT_TTL = 60_000;
// Recent re-lists /Note and /Document at most this often (shared listing cache,
// see dirlist.ts): rapid re-opens are free, a note saved a minute ago still shows.
const RECENT_LIST_TTL = 90_000;
function recentLog(m: string): void {
  DashboardNative?.appendLog?.('[recent] ' + m).catch(() => {});
}

/** Most-recently-MODIFIED notes/documents under the in-scope folders, newest first.
 *  A safe stand-in for /Recent/Recent.txt (recently OPENED), which the Chauvet
 *  firmware blocks even with FILE:READ granted. Uses the same bounded listDir walk
 *  as the scanner (listDir works on the in-scope /Note and /Document trees). */
export async function recentModifiedFiles(limit: number): Promise<string[]> {
  if (recentCache && Date.now() - recentCache.at < RECENT_TTL) return recentCache.files.slice(0, limit);
  // Two Recent blocks (notes + documents) ask at the same time: one walk serves both.
  if (!recentInflight) recentInflight = rankRecentFiles().finally(() => (recentInflight = null));
  return (await recentInflight).slice(0, limit);
}
let recentInflight: Promise<string[]> | null = null;

async function rankRecentFiles(): Promise<string[]> {
  const now = Date.now();
  const out: {path: string; mtime: number}[] = [];
  await walkRecent(RECENT_ROOTS, SKIP_DIR, 400, out);
  // Mounted SD cards too (whole card, minus its system folders), on their own
  // budget so a big card can't crowd out internal storage.
  // The card walk is slow, so it keeps its own longer cache: a file just opened
  // from the card still shows at once via the open-history below.
  const cards = await sdRoots();
  if (!cards.length) {
    sdRecentCache = null;
  } else {
    const key = cards.join('|');
    if (!sdRecentCache || sdRecentCache.key !== key || now - sdRecentCache.at >= SD_RECENT_TTL) {
      const sd: {path: string; mtime: number}[] = [];
      await walkRecent(cards, SD_SYSTEM_DIR, 200, sd);
      sdRecentCache = {at: now, key, files: sd};
    }
    out.push(...sdRecentCache.files);
  }
  // The file open behind the dashboard is the most recent one by definition, but
  // the firmware only saves (= bumps its mtime) ~30 s after it is closed, and
  // never for a file only read. Pin it, AND remember it: the firmware's own
  // open history (/Recent) is off-limits, so this is our own. Without it a file
  // only viewed fell straight back out of Recent as soon as another was opened.
  const opened = await loadOpened();
  try {
    const cur = unwrap<string>(await PluginCommAPI.getCurrentFilePath());
    if (cur && RECENT_EXT.test(cur)) {
      out.push({path: cur, mtime: now + 1});
      await rememberOpened(opened, cur, now);
    }
  } catch {
    /* no file open (launcher) */
  }
  // Rank every file by its latest activity: modified OR seen open.
  // (a remembered file that was since deleted or renamed must not come back)
  const alive = await Promise.all(opened.map(o => DashboardNative.fileExists(o.path).catch(() => false)));
  opened.forEach((o, i) => alive[i] && out.push({path: o.path, mtime: o.at}));
  out.sort((a, b) => b.mtime - a.mtime);
  // A pinned current file also appears with its real mtime: keep the first only.
  const seenPath = new Set<string>();
  for (let i = 0; i < out.length; ) {
    if (seenPath.has(out[i].path)) out.splice(i, 1);
    else seenPath.add(out[i++].path);
  }
  recentLog('top: ' + out.slice(0, 5).map(f => `${basename(f.path)} ${Math.round((now - f.mtime) / 60000)}min`).join(' | '));
  const files = out.map(f => f.path);
  recentCache = {at: now, files};
  return files;
}

/** On each dashboard open: drop the cached listings of the folders whose notes most
 *  likely changed since the last walk (the file open underneath, and the files
 *  recently seen open), so the shared listing cache never hides those edits. */
export async function invalidateHotDirs(): Promise<void> {
  const dirs = new Set<string>();
  try {
    const cur = unwrap<string>(await PluginCommAPI.getCurrentFilePath());
    if (cur) dirs.add(parentDir(cur));
  } catch {
    /* launcher: no file open */
  }
  try {
    for (const o of (await loadOpened()).slice(0, 8)) dirs.add(parentDir(o.path));
  } catch {}
  invalidateDirs([...dirs]);
}

/** Manual refresh ("Refresh all", ↻): every walk lists the device fresh. */
export function forgetListings(): void {
  invalidateAllListings();
  walkCache.clear();
}

// ---- Our own "seen open" history (files open behind the dashboard) ----------
const OPENED_FILE = 'opened.json';
const OPENED_MAX = 30;
let openedMem: {path: string; at: number}[] | null = null;

async function loadOpened(): Promise<{path: string; at: number}[]> {
  if (openedMem) return openedMem;
  openedMem = [];
  try {
    const dir = await cacheDir();
    const text: string = await DashboardNative.readTextFile(dir + OPENED_FILE);
    const arr = text && text.trim() ? JSON.parse(text) : [];
    if (Array.isArray(arr)) openedMem = arr.filter((o: any) => o && typeof o.path === 'string' && typeof o.at === 'number');
  } catch {
    /* none yet */
  }
  return openedMem;
}

/** Move `path` to the front of the history (newest first), capped, and persist. */
async function rememberOpened(list: {path: string; at: number}[], path: string, at: number): Promise<void> {
  if (list[0]?.path === path) {
    list[0].at = at; // still the same file: just refresh its time
  } else {
    const i = list.findIndex(o => o.path === path);
    if (i >= 0) list.splice(i, 1);
    list.unshift({path, at});
    if (list.length > OPENED_MAX) list.length = OPENED_MAX;
  }
  try {
    const dir = await cacheDir();
    await DashboardNative.writeFile(dir + OPENED_FILE, JSON.stringify(list));
  } catch {
    /* best-effort */
  }
}

async function walkRecent(roots: string[], skip: RegExp, maxDirs: number, out: {path: string; mtime: number}[]): Promise<void> {
  let frontier = roots.slice();
  const seen = new Set<string>();
  let dirs = 0;
  while (frontier.length && dirs < maxDirs) {
    const batch = frontier.filter(d => !seen.has(d));
    batch.forEach(d => seen.add(d));
    const next: string[] = [];
    for (let i = 0; i < batch.length; i += LIST_CONCURRENCY) {
      const slice = batch.slice(i, i + LIST_CONCURRENCY);
      dirs += slice.length;
      const lists = await Promise.all(
        slice.map(d => listDirCached(d, RECENT_LIST_TTL)),
      );
      for (const entries of lists) {
        for (const e of entries) {
          if (e.isDir) {
            if (!skip.test(e.name)) next.push(e.path);
          } else if (RECENT_EXT.test(e.name)) {
            out.push({path: e.path, mtime: e.mtime});
          }
        }
      }
    }
    frontier = next;
  }
}

/** Note files (path + mtime) modified strictly after `since`, OLDEST-first, over
 *  the whole device. Reuses the shared walk cache (free when Stars/Keywords have
 *  already walked the same scope). Drives the title index's auto-refresh: the
 *  caller re-reads only these notes and advances its watermark through them. */
export async function notesModifiedSince(since: number, extraRoots: string[] = []): Promise<NoteFile[]> {
  const {files} = await collectNotes([]);
  // Extra roots (SD cards, when the Search block opts in) are walked separately
  // so a card gets its own walk budget instead of eating the device's.
  const extra = extraRoots.length ? (await collectNotes(extraRoots)).files : [];
  return [...files, ...extra].filter(f => f.mtime > since).sort((a, b) => a.mtime - b.mtime);
}

export function basename(path: string): string {
  return path.substring(path.lastIndexOf('/') + 1);
}

export function noteTitle(path: string): string {
  return basename(path).replace(/\.(note|pdf|epub|docx)$/i, '');
}

export function parentFolder(path: string): string {
  const dir = path.substring(0, path.lastIndexOf('/'));
  return dir.substring(dir.lastIndexOf('/') + 1) || dir;
}
