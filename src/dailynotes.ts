/**
 * Daily notes for the Calendar block: a tap on a day opens that day's note, and
 * creates it first when it doesn't exist yet (past and future days included).
 *
 * A day's note is found by NAME only (`<folder>/<dailyName>.note`), so the only
 * read is one listing of the daily folder, through the shared listing cache.
 *
 * Creating a note: PluginFileAPI.createNote is refused (code 118) when the Notes
 * app isn't open, e.g. over the home screen, so the note is made the way the Files
 * app's New note button does it (native newNoteInNotes). The note-creation and
 * template-listing code comes from SuperHubOne 1.2.3 by weedwhitesandwine.
 */
import {NativeModules} from 'react-native';
import {NativeUIUtils, PluginCommAPI} from 'sn-plugin-lib';

import {leavePlugin} from './bubble';
import {DailyNotes} from './config';
import {dailyName, sameDay} from './dates';
import {invalidateDirs, listDirCached} from './dirlist';
import {openFile} from './open';

const {DashboardNative} = NativeModules;

function log(m: string): void {
  DashboardNative?.appendLog?.(`[daily] ${m}`).catch(() => {});
}

/** Names (with ".note") of the notes in the daily folder; [] when it doesn't exist. */
export async function dailyNoteNames(folder: string): Promise<Set<string>> {
  const list = await listDirCached(folder);
  return new Set(list.filter(e => !e.isDir && /\.note$/i.test(e.name)).map(e => e.name));
}

/** Open the note of `day`, creating it first if needed. Days other than today
 *  ask before creating, so a stray tap doesn't leave an empty file behind. */
export async function openDailyNote(day: Date, cfg: DailyNotes, locale: string | undefined, known: Set<string>): Promise<void> {
  const base = dailyName(day, cfg.name, locale);
  const path = `${cfg.folder}/${base}.note`;
  const exists = known.has(`${base}.note`) || (await DashboardNative.fileExists(path).catch(() => false));
  if (exists) {
    log(`open existing (${cfg.name})`);
    await openFile(path, 0);
    return;
  }
  if (!sameDay(day, new Date())) {
    const label = day.toLocaleDateString(locale || undefined, {weekday: 'short', day: 'numeric', month: 'short', year: 'numeric'});
    const ok = await NativeUIUtils.showRattaDialog(`Create the note for ${label}?`, 'Cancel', 'Create', false).catch(() => false);
    if (!ok) return;
  }
  try {
    const dirOk = await DashboardNative.makeDir(cfg.folder).catch(() => false);
    if (!dirOk) log('makeDir failed: leaving it to the Notes app');
    await DashboardNative.newNoteInNotes(cfg.folder, base, cfg.template || 'style_white', 0, false);
    invalidateDirs([cfg.folder]);
    log(`created (${cfg.name}, ${cfg.template ? 'template' : 'style_white'})`);
    leavePlugin();
  } catch (e: any) {
    log(`create failed: ${e?.message ?? e}`);
    await NativeUIUtils.showRattaDialog(`Couldn't create the note (${e?.message ?? e}).`, '', 'OK', false).catch(() => {});
  }
}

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
