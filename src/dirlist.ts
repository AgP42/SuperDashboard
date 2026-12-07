/**
 * One shared, short-lived cache of directory listings for EVERY device walk
 * (Stars/Keywords scan, search index, title auto-refresh, Recent).
 *
 * Why (battery): each dashboard open used to run 3–4 independent whole-device
 * walks — 550 to 1 100 native listDir round-trips, 8 s of CPU+flash at the
 * median, up to 2 min, and the work outlived the view. Every walker now asks
 * this module, so a directory is listed at most once per LIST_TTL whoever needs
 * it, and concurrent requests for the same directory share one native call.
 *
 * Freshness:
 *  - LIST_TTL bounds how stale an automatic open can be (Recent asks for a
 *    shorter max age: it is the block where a just-saved note must show up);
 *  - on every open, the folders most likely to have changed (the open file's,
 *    and those of recently opened files) are dropped first (invalidateDirs);
 *  - a manual "Refresh all" / ↻ calls invalidateAllListings(): everything is
 *    listed fresh.
 */
import {NativeModules} from 'react-native';

const {DashboardNative} = NativeModules;

export interface DirEntry {
  name: string;
  path: string;
  isDir: boolean;
  mtime: number;
}

/** How long a listing is reused by automatic (on-open) walks. */
export const LIST_TTL = 5 * 60_000;
const MAX_CACHED_DIRS = 6000; // memory bound (a listing is a few entries)

const cache = new Map<string, {at: number; entries: DirEntry[]}>();
const inflight = new Map<string, {at: number; p: Promise<DirEntry[]>}>();
let freshAfter = 0; // listings taken before this instant are never reused

/** List one directory, served from the shared cache when recent enough. A failed
 *  listing (permission, gone) resolves to [] and is cached too, so an unreadable
 *  folder isn't retried on every open. Never rejects. */
export function listDirCached(path: string, maxAge = LIST_TTL): Promise<DirEntry[]> {
  const hit = cache.get(path);
  const now = Date.now();
  if (hit && hit.at >= freshAfter && now - hit.at < maxAge) return Promise.resolve(hit.entries);
  const running = inflight.get(path);
  if (running && running.at >= freshAfter) return running.p;
  // Stamped with the START time: a listing begun before a manual refresh must
  // not be reused after it.
  const at = now;
  const p = (DashboardNative.listDir(path) as Promise<DirEntry[] | null>)
    .then(x => x ?? [])
    .catch(() => [] as DirEntry[])
    .then(entries => {
      if (cache.size >= MAX_CACHED_DIRS) prune();
      const cur = cache.get(path);
      if (!cur || cur.at <= at) cache.set(path, {at, entries});
      return entries;
    })
    .finally(() => {
      if (inflight.get(path)?.p === p) inflight.delete(path);
    });
  inflight.set(path, {at, p});
  return p;
}

function prune(): void {
  const now = Date.now();
  for (const [k, v] of cache) if (v.at < freshAfter || now - v.at >= LIST_TTL) cache.delete(k);
  if (cache.size >= MAX_CACHED_DIRS) cache.clear();
}

/** Forget the listings of these directories (next walk re-lists them). */
export function invalidateDirs(dirs: string[]): void {
  for (const d of dirs) if (d) cache.delete(d);
}

/** Parent directory of a file path ('' for none). */
export function parentDir(path: string): string {
  const i = path ? path.lastIndexOf('/') : -1;
  return i > 0 ? path.substring(0, i) : '';
}

/** Manual refresh: every listing taken so far is stale. */
export function invalidateAllListings(): void {
  freshAfter = Date.now();
  cache.clear();
}
