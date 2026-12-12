/**
 * Quick create: make a note, an Atelier drawing or a typed document from one of
 * the block's presets, in its folder (or that folder's month sub-folder), named
 * from its name format.
 *
 * Every app is started the way the Supernote's own Files app starts it (read off
 * a Manta): the Notes app makes the note (PluginFileAPI.createNote is refused
 * outside it), Atelier shows its own "new drawing" screen, the document editor
 * makes the .docx. The note and document calls come from SuperHubOne 1.2.3 by
 * weedwhitesandwine.
 */
import {NativeModules} from 'react-native';
import {NativeUIUtils} from 'sn-plugin-lib';

import {leavePlugin} from './bubble';
import {CreatePreset} from './config';
import {fillName, monthFolder} from './dates';
import {invalidateDirs, parentDir} from './dirlist';
import {openFile} from './open';

const {DashboardNative} = NativeModules;

function log(m: string): void {
  DashboardNative?.appendLog?.(`[create] ${m}`).catch(() => {});
}

/** File extension per kind (a drawing's name is Atelier's to choose). */
export function extOf(p: CreatePreset): string {
  return p.kind === 'doc' ? '.docx' : p.kind === 'drawing' ? '.spd' : '.note';
}

/** Where a preset's file goes today: its folder, or that folder's month sub-folder. */
export function presetFolder(p: CreatePreset, d: Date = new Date()): string {
  return p.byMonth ? monthFolder(p.folder, d) : p.folder;
}

/** The name a preset proposes now. {folder} is the preset's own folder, or the
 *  folder picked in the confirmation (never the month sub-folder). */
export function presetName(p: CreatePreset, d: Date, locale?: string, folder?: string): string {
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

/**
 * Create a note or a document called `base` in `folder`. A name already taken
 * opens that file ('open', the default) or becomes "base (2)" ('another').
 * Leaves the plugin when the app takes over; on failure says so and stays.
 */
export async function createFile(p: CreatePreset, folder: string, base: string): Promise<void> {
  const ext = extOf(p);
  let path = `${folder}/${base}${ext}`;
  if (await fileExists(path)) {
    if ((p.ifExists ?? 'open') === 'open') {
      log(`open existing ${p.kind}`);
      if (p.kind !== 'doc') {
        await openFile(path, 0);
        return;
      }
      // The generic opener only knows notes, PDFs and books: a .docx goes back to
      // the document editor, as the Files app opens one.
      try {
        await DashboardNative.typedDocument(path, false);
        leavePlugin();
      } catch (e: any) {
        await failed('open the document', e);
      }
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
    log(`created ${p.kind}${p.template ? ' (template)' : ''}${p.recognition ? ' rtr' : ''}${p.landscape ? ' landscape' : ''}`);
    leavePlugin();
  } catch (e: any) {
    await failed(p.kind === 'doc' ? 'create the document' : 'create the note', e);
  }
}

/** Open Atelier's "new drawing" screen in the preset's folder: Atelier asks
 *  for the name and the canvas size. */
export async function createDrawing(p: CreatePreset): Promise<void> {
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
