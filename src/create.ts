/**
 * Making new files, for Quick create and the Calendar's daily notes: one path
 * for both, so a note is made the same way (folder, month sub-folder, name
 * format, template, recognition, orientation) wherever it is asked for.
 *
 * Every app is started the way the Supernote's own Files app starts it (read off
 * a Manta): the Notes app makes the note (PluginFileAPI.createNote is refused
 * outside it), Atelier shows its own "new drawing" screen, the document editor
 * makes or reopens a .docx. The note and document calls and the template lists
 * come from SuperHubOne 1.2.3 by weedwhitesandwine.
 */
import {NativeModules} from 'react-native';
import {NativeUIUtils, PluginCommAPI} from 'sn-plugin-lib';

import {leavePlugin} from './bubble';
import {CreateKind, CreatePreset, DailyNotes, NoteOptions, NotePeriod} from './config';
import {fillName, isoWeek, monthFolder, sameDay} from './dates';
import {invalidateDirs, listDirCached, parentDir} from './dirlist';
import {openFile} from './open';

const {DashboardNative} = NativeModules;

function log(m: string): void {
  DashboardNative?.appendLog?.(`[create] ${m}`).catch(() => {});
}

/** What to make and what to do when the name is taken. */
type Making = NoteOptions & {kind?: CreateKind; ifExists?: 'open' | 'another'};

/** File extension per kind (a drawing's name is Atelier's to choose). */
export function extOf(p: {kind?: CreateKind}): string {
  return p.kind === 'doc' ? '.docx' : p.kind === 'drawing' ? '.spd' : '.note';
}

/** Where a file made on day `d` goes: the folder, or its month sub-folder. */
export function presetFolder(p: NoteOptions, d: Date = new Date()): string {
  return p.byMonth ? monthFolder(p.folder, d) : p.folder;
}

/** The name proposed for day `d`. {folder} is the options' own folder, or the
 *  folder picked in the confirmation (never the month sub-folder). */
export function presetName(p: NoteOptions, d: Date, locale?: string, folder?: string): string {
  return fillName(p.name, d, locale, folder ?? p.folder);
}

export async function fileExists(path: string): Promise<boolean> {
  return !!(await DashboardNative.fileExists(path).catch(() => false));
}

/** `base`, else "base (2)", "base (3)"… the first that `taken` says is free. */
export async function uniqueName(base: string, taken: (name: string) => Promise<boolean>): Promise<string> {
  if (!(await taken(base))) return base;
  for (let n = 2; n < 1000; n++) {
    const next = `${base} (${n})`;
    if (!(await taken(next))) return next;
  }
  return `${base} (${Date.now()})`;
}

async function failed(what: string, e: any): Promise<void> {
  log(`${what} failed: ${e?.message ?? e}`);
  await NativeUIUtils.showRattaDialog(`Couldn't ${what} (${e?.message ?? e}).`, '', 'OK', false).catch(() => {});
}

/** Make the folder (and its parents) if it isn't there; the apps don't. */
async function ensureDir(folder: string): Promise<void> {
  const ok = await DashboardNative.makeDir(folder).catch(() => false);
  if (!ok) log('makeDir failed: leaving it to the app');
}

// One creation at a time. On e-ink a tap often looks ignored and is tapped again:
// both would find the name free (the app writes the file later) and make it twice.
// The guard holds a little after the call returns, while the app is starting.
let busy = false;
async function once(run: () => Promise<void>): Promise<void> {
  if (busy) {
    log('busy: tap ignored');
    return;
  }
  busy = true;
  try {
    await run();
  } finally {
    setTimeout(() => (busy = false), 1500);
  }
}

/**
 * Create a note or a document called `base` in `folder`. A name already taken
 * opens that file ('open', the default) or becomes "base (2)" ('another').
 * Leaves the plugin when the app takes over; on failure says so and stays.
 */
export function createFile(p: Making, folder: string, base: string): Promise<void> {
  return once(() => makeFile(p, folder, base));
}

async function makeFile(p: Making, folder: string, base: string): Promise<void> {
  const ext = extOf(p);
  let path = `${folder}/${base}${ext}`;
  if (await fileExists(path)) {
    if ((p.ifExists ?? 'open') === 'open') {
      log(`open existing ${p.kind ?? 'note'}`);
      await openFile(path, 0); // a .docx goes to the document editor
      return;
    }
    base = await uniqueName(base, n => fileExists(`${folder}/${n}${ext}`));
    path = `${folder}/${base}${ext}`;
  }
  try {
    await ensureDir(folder);
    if (p.kind === 'doc') await DashboardNative.typedDocument(path, true);
    else await DashboardNative.newNoteInNotes(folder, base, p.template || 'style_white', p.recognition ? 1 : 0, !!p.landscape);
    invalidateDirs([folder, parentDir(folder)]);
    log(`created ${p.kind ?? 'note'}${p.template ? ' (template)' : ''}${p.recognition ? ' rtr' : ''}${p.landscape ? ' landscape' : ''}${p.byMonth ? ' by month' : ''}`);
    leavePlugin();
  } catch (e: any) {
    await failed(p.kind === 'doc' ? 'create the document' : 'create the note', e);
  }
}

/** Open Atelier's "new drawing" screen in the preset's folder: Atelier asks
 *  for the name and the canvas size. */
export function createDrawing(p: CreatePreset): Promise<void> {
  return once(() => makeDrawing(p));
}

async function makeDrawing(p: CreatePreset): Promise<void> {
  const folder = presetFolder(p);
  try {
    await ensureDir(folder);
    await DashboardNative.newDrawing(folder);
    invalidateDirs([folder, parentDir(folder)]);
    log('opened Atelier create');
    leavePlugin();
  } catch (e: any) {
    await failed('open Atelier', e);
  }
}

// ---- Daily notes (Calendar) -------------------------------------------------
// A day's note is found by NAME only (its name format filled in for that day),
// so the only reads are listings of the daily folder (or of the months shown),
// through the shared listing cache.

/** A day's note, relative to the daily folder: "2026-12-14.note", or
 *  "2026_12/2026-12-14.note" by month. The keys of dailyNoteNames(). */
export function dailyKey(day: Date, cfg: DailyNotes, locale?: string): string {
  const file = `${presetName(cfg, day, locale)}.note`;
  return cfg.byMonth ? `${presetFolder(cfg, day).substring(cfg.folder.length + 1)}/${file}` : file;
}

/** The notes that exist, as dailyKey()s: one listing of the daily folder, or by
 *  month one listing per month in `months` (the month shown and its neighbours,
 *  whose days the calendar greys in). Missing folders give nothing. */
export async function dailyNoteNames(cfg: DailyNotes, months: Date[] = []): Promise<Set<string>> {
  const out = new Set<string>();
  const dirs = cfg.byMonth ? [...new Set(months.map(m => presetFolder(cfg, m)))] : [cfg.folder];
  for (const dir of dirs) {
    const prefix = dir === cfg.folder ? '' : dir.substring(cfg.folder.length + 1) + '/';
    const list = await listDirCached(dir);
    for (const e of list) if (!e.isDir && /\.note$/i.test(e.name)) out.add(prefix + e.name);
  }
  return out;
}

/** Is `day` in the current day / week / month? A week is given by its
 *  Thursday (the day that decides its ISO number), a month by any of its days. */
export function isCurrent(day: Date, period: NotePeriod, now: Date = new Date()): boolean {
  if (period === 'day') return sameDay(day, now);
  if (period === 'month') return day.getFullYear() === now.getFullYear() && day.getMonth() === now.getMonth();
  const days = Math.abs(Date.UTC(day.getFullYear(), day.getMonth(), day.getDate()) - Date.UTC(now.getFullYear(), now.getMonth(), now.getDate())) / 86400000;
  return days < 7 && isoWeek(day) === isoWeek(now);
}

/** Open the note of `day` (or of its week / month: `day` is then the week's
 *  Thursday / the month's 1st), creating it first if needed with the same
 *  options as a Quick create note. Other days, weeks and months than the
 *  current one ask before creating, so a stray tap doesn't leave an empty file. */
export function openDailyNote(
  day: Date,
  cfg: DailyNotes,
  locale: string | undefined,
  known: Set<string>,
  period: NotePeriod = 'day',
): Promise<void> {
  return once(() => dailyNote(day, cfg, locale, known, period));
}

async function dailyNote(day: Date, cfg: DailyNotes, locale: string | undefined, known: Set<string>, period: NotePeriod): Promise<void> {
  const base = presetName(cfg, day, locale);
  const folder = presetFolder(cfg, day);
  if (known.has(dailyKey(day, cfg, locale))) {
    log(`open existing ${period} note`);
    await openFile(`${folder}/${base}.note`, 0);
    return;
  }
  if (!isCurrent(day, period)) {
    const label =
      period === 'day'
        ? `the note for ${day.toLocaleDateString(locale || undefined, {weekday: 'short', day: 'numeric', month: 'short', year: 'numeric'})}`
        : period === 'week'
          ? `the note of week ${isoWeek(day)} (${base})`
          : `the note of ${day.toLocaleDateString(locale || undefined, {month: 'long', year: 'numeric'})} (${base})`;
    const ok = await NativeUIUtils.showRattaDialog(`Create ${label}?`, 'Cancel', 'Create', false).catch(() => false);
    if (!ok) return;
  }
  // createFile checks the file once more: a note made since the listing opens.
  await makeFile({...cfg, kind: 'note', ifExists: 'open'}, folder, base);
}

// ---- Templates (the page a new note starts from) ----------------------------

/** Page styles every Supernote ships (in /vendor/etc/notestyle on a Manta, 3.31),
 *  used when the firmware can't be asked (outside the Notes app the SDK refuses). */
const KNOWN_STYLES = [
  'style_white', 'style_blank', 'style_5mm_dots', 'style_5mm_grid', 'style_10mm_grid', 'style_5mm_engineering_grid',
  'style_8mm_ruled_line', 'style_9mm_ruled_line', 'style_10mm_ruled_line', 'style_college_ruled', 'style_wide_ruled',
  'style_9mm_cnt', 'style_10mm_cnt', 'style_four_wire', 'style_french_seyes_ruling', 'style_arabic_line_ruling', 'style_staff',
  'style_tian_zige', 'style_nine_palace_lattice', 'style_four_quadrant_method', 'style_task_list', 'style_list_format',
  'style_meeting_notes', 'style_reading_note', 'style_letter_format', 'style_sheet_format', 'style_daily_calendar',
  'style_weekly_calendar', 'style_hand_sketch_diary', 'style_black',
];
// app-specific styles (email, feedback, InkHub) aren't offered for new notes
const SKIP_STYLE = /email|feedback|inkhub/;

/** The Supernote's own page styles: from the firmware when it answers, else from
 *  its style folder, else the list every Supernote ships. */
export async function systemTemplates(): Promise<string[]> {
  try {
    const r: any = await PluginCommAPI.getNoteSystemTemplates();
    const list: any[] = (r?.success ? r.result : r) ?? [];
    const names = list.map(t => String(t?.name ?? '')).filter(Boolean);
    if (names.length) return names;
  } catch {
    /* refused outside the Notes app */
  }
  try {
    const files: any[] = (await DashboardNative.listDir('/vendor/etc/notestyle')) ?? [];
    const names = [...new Set(files.map(f => String(f.name).replace(/_a5x2?$/, '')))].filter(
      n => n.startsWith('style_') && !n.startsWith('style_h_') && !SKIP_STYLE.test(n),
    );
    if (names.length) return names.sort((a, b) => (a === 'style_white' ? -1 : b === 'style_white' ? 1 : a.localeCompare(b)));
  } catch {
    /* not readable */
  }
  return KNOWN_STYLES;
}

/** The user's own page templates: images anywhere in MyStyle (two folders deep),
 *  except plugins' own folders and notebook covers. */
export async function myTemplates(): Promise<string[]> {
  const out: string[] = [];
  const skip = /^(\.|Plugins$|SuperHub$|SuperHubOne$|SuperHub-v2$|SuperHub-v3$|Covers$)/;
  const walk = async (dir: string, depth: number) => {
    let list: any[] = [];
    try {
      list = (await DashboardNative.listDir(dir)) ?? [];
    } catch {
      return;
    }
    for (const e of list) {
      if (e.isDir) {
        if (depth < 2 && !skip.test(e.name)) await walk(e.path, depth + 1);
      } else if (/\.(png|jpe?g|webp)$/i.test(e.name)) out.push(e.path);
    }
  };
  await walk('/storage/emulated/0/MyStyle', 0);
  return out.sort((a, b) => a.localeCompare(b));
}

/** "style_5mm_grid" → "5mm grid"; an image path → its file name. */
export function templateLabel(t: string | undefined): string {
  if (!t) return 'white';
  return t.startsWith('/') ? t.substring(t.lastIndexOf('/') + 1).replace(/\.(png|jpe?g|webp)$/i, '') : t.replace(/^style_/, '').replace(/_/g, ' ');
}
