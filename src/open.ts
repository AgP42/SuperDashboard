/**
 * Open a target from the dashboard, then leave to the OS so it comes to the
 * foreground (a target launched behind the fullscreen plugin view looks dead).
 * The bubble is restored on the way out so the user can return. On failure we
 * stay and show a dialog instead of silently closing.
 *
 * Files (note/pdf/epub/…) prefer the Chauvet SDK opener PluginFileAPI.openFile:
 *  - it HONOURS the page jump (the old Document intent ignored `page` and always
 *    reopened the last-viewed page; the long-standing "viewer ignores the page"
 *    bug), and
 *  - it opens epub/cbz/xps/fb2/note, not only the two hardcoded intent targets.
 * The legacy component intents remain as a fallback for the old firmware / any
 * device where openFile is absent or refuses.
 */
import {NativeModules} from 'react-native';
import {NativeUIUtils, PluginCommAPI, PluginFileAPI} from 'sn-plugin-lib';

import {leavePlugin} from './bubble';

const {DashboardNative} = NativeModules;

async function go(fn: () => Promise<unknown>, what: string): Promise<void> {
  try {
    await fn();
    leavePlugin();
  } catch {
    try {
      await NativeUIUtils.showRattaDialog(`Couldn't ${what}.`, '', 'OK', false);
    } catch {
      /* ignore */
    }
  }
}

/** Open a folder in the file manager. */
export function openFolder(path: string) {
  return go(() => DashboardNative.openFolder(path), 'open the folder');
}

/**
 * Dashboard pages are 1-based (0/undefined = "no specific page, keep last view").
 * PluginFileAPI.openFile is 0-based: a value >= 0 jumps to that page, -1 keeps
 * the last viewed page.
 */
function toZeroBasedPage(page: number): number {
  return page && page > 0 ? page - 1 : -1;
}

/** A plugin call that may never answer: reject after `ms` so the caller can fall back. */
function withTimeout<T>(p: Promise<T>, ms: number): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const t = setTimeout(() => reject(new Error('timed out')), ms);
    Promise.resolve(p).then(
      v => {
        clearTimeout(t);
        resolve(v);
      },
      e => {
        clearTimeout(t);
        reject(e);
      },
    );
  });
}

/** Try the SDK opener with an ALREADY-RESOLVED page (firmware page space, -1 =
 *  keep last-viewed). Returns true only if the file was actually opened.
 *  Absent method / thrown error / {success:false} / no answer → false so we fall back.
 *
 *  Two cases found and fixed by SuperHubOne 1.2.2 (weedwhitesandwine/SuperHubOne,
 *  MIT), ported here:
 *  - The SDK opener goes through the Notes or Document app under the plugin. With
 *    neither open (dashboard raised over the home screen, Settings or another app)
 *    its call never answers and nothing opens: then use the intents instead.
 *  - The file already open underneath keeps its own page when opened again: jump
 *    to the page first, then open it anyway (it may be behind another app, and only
 *    opening brings it to the front, on the page just jumped to). */
async function openViaSdk(path: string, sdkPage: number): Promise<boolean> {
  const fn = (PluginFileAPI as any)?.openFile;
  if (typeof fn !== 'function') return false;
  let curPath: string | null = null;
  try {
    const cur: any = await withTimeout(PluginCommAPI.getCurrentFilePath(), 2000);
    curPath = typeof cur === 'string' ? cur : cur?.success ? cur.result : null;
  } catch {
    curPath = null;
  }
  if (!curPath) return false;
  if (curPath === path) {
    try {
      if (sdkPage >= 0) await withTimeout(PluginCommAPI.jumpToPage(sdkPage), 2000);
    } catch {}
    try {
      await withTimeout(PluginFileAPI.openFile(path, -1), 3000);
    } catch {}
    return true;
  }
  try {
    const res: any = await withTimeout(PluginFileAPI.openFile(path, sdkPage), 3000);
    if (res === true) return true;
    if (res && typeof res === 'object') {
      if (res.success === false) return false;
      // APIResponse success (or a bare object with no error) → opened.
      return res.success === true || res.error == null;
    }
    return false;
  } catch {
    return false;
  }
}

/** Open a file target: note editor for .note, Document viewer for .pdf/.epub/…
 *  `page` is 1-based (0 = keep last-viewed page). */
export async function openFile(path: string, page = 0): Promise<void> {
  // A typed document (.docx) opens in the document editor, as the Files app opens
  // it: the SDK's opener and the viewer intents only know notes, PDFs and books.
  if (/\.docx$/i.test(path)) {
    await go(() => DashboardNative.typedDocument(path, false), 'open the document');
    return;
  }
  if (await openViaSdk(path, toZeroBasedPage(page))) {
    leavePlugin();
    return;
  }
  // Fallback: legacy component intents (old firmware / openFile unavailable).
  // The Document intent's `page` extra is known to be ignored by the viewer.
  const isDoc = /\.(pdf|epub)$/i.test(path);
  await go(
    () => (isDoc ? DashboardNative.openDocument(path, page) : DashboardNative.openNote(path, page)),
    isDoc ? 'open the document' : 'open the note',
  );
}

/** Open a note at a RAW firmware page (as captured by getCurrentPageNum); no
 *  ±1 conversion, so a clip backlink lands on the exact page it was taken from.
 *  Used only by Note Clips. */
export async function openFileAtPage(path: string, rawPage: number): Promise<void> {
  const p = typeof rawPage === 'number' ? rawPage : -1;
  if (await openViaSdk(path, p)) {
    leavePlugin();
    return;
  }
  const isDoc = /\.(pdf|epub)$/i.test(path);
  await go(
    () => (isDoc ? DashboardNative.openDocument(path, p) : DashboardNative.openNote(path, p)),
    isDoc ? 'open the document' : 'open the note',
  );
}

/** Launch an app by "package/activity"; leaves to the OS. */
export function launchApp(component: string) {
  return go(() => DashboardNative.launchActivity(component), 'launch the app');
}
