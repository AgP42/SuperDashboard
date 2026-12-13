/**
 * Dashboard configuration: schema, defaults, load/save, named profiles.
 * Stored at MyStyle/Plugins/Dashboard/config.json (older MyStyle/Dashboard/ is a
 * read-only fallback). Read/written via the native reader/writer (fetch caches
 * file:// URLs → stale config; the SDK has no writeFile). The wizard writes it;
 * advanced users can hand-edit the same JSON.
 */
import {NativeModules} from 'react-native';

import {AppItem} from './apps';
import {LEGACY_DAILY_NAMES, TIME_TAGS} from './dates';
import type {WeekNum} from './dates';
import {setPerfEnabled} from './perf';

const {DashboardNative} = NativeModules;

const CONFIG_PATH = '/storage/emulated/0/MyStyle/Plugins/Dashboard/config.json';
const LEGACY_CONFIG_PATH = '/storage/emulated/0/MyStyle/Dashboard/config.json';

/** Max recent files a block can show. We rebuild the recent list ourselves from
 *  file mtime (the device's /Recent is out of scope on current firmware), so the
 *  old 8-item device cap no longer applies; this is just our own ceiling. */
export const RECENT_MAX = 20;
/** Default count for a new/blank recent block. */
export const RECENT_DEFAULT = 8;

/** The bubble is icon-only now (the house) or off. Older configs used 'label'/'hint';
 *  normalize() folds those into 'icon'. */
export type BubbleMode = 'icon' | 'off';

export type ShortcutItem =
  | {kind: 'folder'; label: string; path: string}
  | {kind: 'note-last'; label: string; path: string}
  | {kind: 'note-page'; label: string; path: string; page: number};

export type {AppItem};

/** Recent block: which files it lists (one block for notes, another for
 *  documents, is the intended use). */
export type RecentShow = 'all' | 'notes' | 'docs';

/** Keyword zone rendering styles. */
export type KeywordDisplay = 'list' | 'inline' | 'byfolder';

/** Order of notes within a Stars/Keywords zone. */
export type NoteSort = 'recent' | 'name';

/** How a Stars zone previews each star's line: nothing / handwriting image / OCR text. */
export type LineMode = 'off' | 'image' | 'text';

/** Clock block display style. */
export type ClockStyle = 'large' | 'compact' | 'weekday' | 'jumbo' | 'mono' | 'stamp';

export type {WeekNum};

/** Calendar block: first day of the week ('auto' = from the block's region, else the device's). */
export type WeekStart = 'auto' | 'mon' | 'sun' | 'sat';

/** What tapping the Calendar block opens: nothing, an app, or a note/folder (a shortcut). */
export type CalendarLink = ShortcutItem | {kind: 'app'; label: string; component: string};

/** What a tap on the Calendar block does: nothing, open its `link`, or open /
 *  create the note of the day tapped ("Daily notes"). */
export type CalendarTap = 'none' | 'link' | 'daily';

/** How a new note is made: shared by the calendar's daily notes and Quick
 *  create, with one editor and one creation path (create.ts). */
export interface NoteOptions {
  folder: string;
  /** Put the file in a month sub-folder of `folder` (`2026_12`). */
  byMonth?: boolean;
  /** Put the file in a year sub-folder of `folder` (`2026`); monthly notes. */
  byYear?: boolean;
  /** Name format with {stamp} {date} {time} {day} {week} {yyyy} {mm} {dd} {folder}. */
  name: string;
  /** Template of a new note: a Supernote style name, or a template image path. */
  template?: string;
  /** Real-time handwriting recognition. */
  recognition?: boolean;
  landscape?: boolean;
}

/** Daily notes (Calendar): a day's note is found again by its name, so the name
 *  uses only the day's tags (no {stamp} / {time}). */
export type DailyNotes = NoteOptions;
export const DAILY_DEFAULT_FOLDER = '/storage/emulated/0/Note/Daily';
export const DAILY_DEFAULT: DailyNotes = {folder: DAILY_DEFAULT_FOLDER, name: '{date}'};
/** Weekly notes (tap a week number) and monthly notes (tap the month name):
 *  the same options, found again by name the same way. */
export const WEEKLY_DEFAULT: NoteOptions = {folder: '/storage/emulated/0/Note/Weekly', name: '{yyyy}-{week}'};
export const MONTHLY_DEFAULT: NoteOptions = {folder: '/storage/emulated/0/Note/Monthly', name: '{yyyy}-{mm}'};
/** The calendar's note kinds: one per day, per week, per month. */
export type NotePeriod = 'day' | 'week' | 'month';

/** What a Quick create button makes: a notebook, an Atelier drawing, a typed document. */
export type CreateKind = 'note' | 'drawing' | 'doc';

/** One Quick create button. Atelier asks for a drawing's own name and canvas
 *  size, so `name`, `ask` and `ifExists` only apply to notes and documents, and
 *  `template`, `recognition`, `landscape` to notes only. */
export interface CreatePreset extends NoteOptions {
  label: string;
  /** A symbol shown on the button ('' = none). */
  icon: string;
  kind: CreateKind;
  /** Show the confirmation (name + folder) before creating. Default true. */
  ask?: boolean;
  /** When the name is taken: open that file, or make "name (2)". Default 'open'. */
  ifExists?: 'open' | 'another';
}

/** Layout of a Quick create block's buttons. */
export type CreateDisplay = 'icons' | 'list' | 'inline';

export const CREATE_FOLDERS: Record<CreateKind, string> = {
  note: '/storage/emulated/0/Note',
  drawing: '/storage/emulated/0/Note',
  doc: '/storage/emulated/0/Document',
};
export const CREATE_LABELS: Record<CreateKind, string> = {note: 'New note', drawing: 'New drawing', doc: 'New document'};
export const CREATE_ICONS: Record<CreateKind, string> = {note: '✎', drawing: '✿', doc: '▤'};

/** A fresh preset of `kind`, named like the Supernote's own new files. */
export function newPreset(kind: CreateKind): CreatePreset {
  return {label: CREATE_LABELS[kind], icon: CREATE_ICONS[kind], kind, folder: CREATE_FOLDERS[kind], name: '{stamp}'};
}

/** The tap mode in force: an explicit `tap`, else the pre-2.5.1 behaviour (the link if any). */
export function calendarTap(z: {tap?: CalendarTap; link?: CalendarLink}): CalendarTap {
  return z.tap ?? (z.link ? 'link' : 'none');
}

/** An extra clock face: a label + a whole/half-hour offset from the device's
 *  local time (the user dials it in with +/- buttons). */
export interface ClockExtra {
  label: string;
  offset: number; // hours relative to local time (may be fractional, e.g. 5.5)
}

/** Layout of items within a Shortcuts / Apps zone. */
export type ItemDisplay = 'list' | 'grid' | 'inline';

/** Fixed-mode block height (also the spacer's height). */
export type BlockHeight = 'S' | 'M' | 'L';

/** Fields common to every block: column, fixed-mode height, collapsed state. */
export interface ZoneCommon {
  /** 0-based column index (clamped to the layout's column count). Default 0. */
  col?: number;
  /** Height in 'fixed' vertical mode; also the spacer's height. Default 'M'. */
  h?: BlockHeight;
  /** Exact height in px, typed by the user; overrides the S/M/L preset when set
   *  (kept alongside `h` so clearing it falls back to the preset). */
  hpx?: number;
  /** Collapsed → only the title + an expand arrow show. */
  collapsed?: boolean;
  /** Full width: shown across all columns, above ('top') or below ('bottom') the
   *  column grid, in list order. Absent = a normal block in its column. */
  span?: 'top' | 'bottom';
}

/** Emoji per block type: used in the config canvas, the add menu, and (optionally)
 *  on the dashboard block titles. */
export const ZONE_ICONS: Record<string, string> = {
  shortcuts: '⧉',
  stars: '★',
  keywords: '#',
  apps: '▦',
  recent: '🗒️',
  clock: '🕑',
  search: '🔍',
  status: '🔋',
  nav: '🗂️',
  clips: '✂️',
  todo: '☑',
  toc: '≣',
  relay: '⇄',
  calendar: '📅',
  calc: '🧮',
  quick: '✚',
  spacer: '▢',
};

/** Human label per block type: the SINGLE source for the block's default name,
 *  so the "＋ add block" menu, the config section name, and the dashboard title
 *  all read identically (e.g. status → "Device", nav → "Files"). */
export const ZONE_LABELS: Record<string, string> = {
  shortcuts: 'Shortcuts',
  stars: 'Stars',
  keywords: 'Keywords',
  apps: 'Apps',
  recent: 'Recent',
  clock: 'Clock',
  search: 'Search',
  status: 'Device',
  nav: 'Files',
  clips: 'Clips',
  todo: 'To-do',
  toc: 'Contents',
  relay: 'Relay tasks',
  calendar: 'Calendar',
  calc: 'Calculator',
  quick: 'Quick create',
  spacer: 'Empty',
};

/** Clip ordering in a Clips block. */
export type ClipSort = 'new' | 'old' | 'label' | 'note';
/** How a Clips block shows each clip: handwriting image, OCR text, or both.
 *  'ocr'/'both' need OCR enabled globally (Look → Note clips) so clips carry
 *  text; 'ocr' with no text falls back to the image. */
export type ClipTextMode = 'hand' | 'ocr' | 'both';

/** Optional grey/black rectangle drawn on the note around a captured clip. */
export type ClipFrame = 'off' | 'grey' | 'black';
/** How a captured clip is stored/pasted: keep the handwriting (image) or OCR it
 *  to text (pasted as an editable text box). OCR falls back to the image when it
 *  yields nothing, same as the Stars 'text' mode. */
export type ClipText = 'hand' | 'ocr';

export type Zone = ZoneCommon &
  (
    | {type: 'shortcuts'; title?: string; items: ShortcutItem[]; display?: ItemDisplay}
    | {type: 'stars'; title?: string; folders: string[]; noteSort?: NoteSort; lineMode?: LineMode; canDelete?: boolean; notesFolded?: boolean}
    | {
        type: 'keywords';
        title?: string;
        folders: string[];
        sort: 'keyword' | 'note';
        /** Which specific keywords to show (empty/absent = all). */
        keywords?: string[];
        display?: KeywordDisplay;
        noteSort?: NoteSort;
        /** Notebook groups start folded (tap a notebook to unfold it). */
        notesFolded?: boolean;
      }
    | {type: 'apps'; title?: string; apps: AppItem[]; display?: ItemDisplay}
    | {type: 'recent'; title?: string; count?: number; display?: ItemDisplay; show?: RecentShow}
    | {
        type: 'clock';
        title?: string;
        style?: ClockStyle;
        hour24?: boolean;
        locale?: string;
        showDate?: boolean;
        weekNum?: WeekNum;
        extras?: ClockExtra[];
        /** A MyStyle font for the clock; undefined = the dashboard's font. */
        font?: string;
        /** Weight of the time; undefined = bold. */
        weight?: FontWeight;
      }
    | {type: 'search'; title?: string; folders?: string[]; searchTitles?: boolean; searchSd?: boolean}
    | {type: 'status'; title?: string; battery?: boolean; storage?: boolean; stats?: boolean}
    | {type: 'nav'; title?: string; root?: string}
    | {type: 'clips'; title?: string; folders?: string[]; labels?: string[]; display?: 'grid' | 'list'; sort?: ClipSort; size?: 'S' | 'M' | 'L'; textMode?: ClipTextMode}
    | {type: 'todo'; title?: string; folders?: string[]; labels?: string[]; display?: 'grid' | 'list'; sort?: ClipSort; size?: 'S' | 'M' | 'L'; textMode?: ClipTextMode}
    | {type: 'toc'; title?: string; indentByStyle?: boolean; titleLevels?: number[]}
    | {type: 'relay'; title?: string; groupBy?: 'due' | 'list'; showDetail?: boolean}
    | {
        type: 'calendar';
        title?: string;
        weekStart?: WeekStart;
        weekNum?: WeekNum;
        /** BCP-47 region for month/day names ('' / undefined = device). */
        locale?: string;
        /** Weekday headers: one letter (L M M J…) or the short name (Lun Mar…). */
        dayNames?: 'letter' | 'short';
        /** How today is marked. */
        today?: 'fill' | 'ring' | 'underline';
        /** Grey the weekend days (Sat + Sun). */
        weekendGrey?: boolean;
        /** Show the neighbouring months' days in grey (else blank). */
        otherMonths?: boolean;
        /** Opened when the calendar is tapped (tap mode 'link'). */
        link?: CalendarLink;
        /** Tap mode; absent = 'link' when a link is set, else 'none'. */
        tap?: CalendarTap;
        /** Settings of the 'daily' tap mode. */
        daily?: DailyNotes;
        /** Weekly notes: a tap on a week number opens / creates its note. Absent = off. */
        weekly?: NoteOptions;
        /** Monthly notes: a tap on the month name opens / creates its note. Absent = off. */
        monthly?: NoteOptions;
      }
    | {
        type: 'calc';
        title?: string;
        /** Decimal separator: 'auto' follows the device region. */
        decimal?: 'auto' | 'comma' | 'dot';
      }
    | {type: 'quick'; title?: string; presets: CreatePreset[]; display?: CreateDisplay}
    | {type: 'spacer'; title?: string}
  );

export interface ScanSettings {
  /** Auto-rescan a zone when its cache is older than this many hours (0 = off).
   *  A zone that has never been scanned always auto-scans on first view. */
  autoRefreshHours: number;
  /** Rescan every time the dashboard opens. */
  autoOnOpen: boolean;
}

/** Visual style of the zones. grid/gridgray = thin hairline cells (black/grey);
 *  compact = dense, card = rounded filled card, minimal = no frame, underline =
 *  headline rule. */
export type Theme = 'ledger' | 'boxed' | 'airy' | 'grid' | 'gridgray' | 'compact' | 'card' | 'minimal' | 'underline';
export const THEMES: Theme[] = ['ledger', 'boxed', 'airy', 'grid', 'gridgray', 'compact', 'card', 'minimal', 'underline'];

/** How blocks flow down a column: natural height (masonry) or a set height that
 *  scrolls inside (fixed). */
export type VMode = 'masonry' | 'fixed';

/** Layout: 1-3 independent columns + the vertical flow mode. Replaces the old
 *  'stack' | 'grid' string (still read for migration). */
export interface LayoutConfig {
  columns: 1 | 2 | 3;
  vmode: VMode;
}

/** Pixel height per BlockHeight in 'fixed' mode / for spacers. */
export const BLOCK_HEIGHTS: Record<BlockHeight, number> = {S: 190, M: 300, L: 430};
/** Bounds for a hand-typed custom block height (px). Below the minimum a block
 *  would be invisible/untappable; the maximum is a few screens tall. */
export const MIN_BLOCK_PX = 20;
export const MAX_BLOCK_PX = 3000;
/** Largest custom corner radius (px) for block frames / dashboard buttons. */
export const MAX_CORNER = 30;

/** Look → Spacing: the space between blocks (undefined = the design's own), between
 *  columns, and around the page (undefined = SPACING_DEFAULTS). */
export interface Spacing {
  blocks?: number;
  columns?: number;
  page?: number;
  /** Space inside a block, around its content (undefined = the design's own). */
  inner?: number;
}

/** Look → Lines: weight of frames, rules and button borders. */
export type LineWeight = 'thin' | 'normal' | 'bold';
export const LINE_FACTOR: Record<LineWeight, number> = {thin: 0.5, normal: 1, bold: 2};
/** Look → List rows: space between the rows of a list. */
export type RowSpacing = 'tight' | 'normal' | 'airy';
export const ROW_FACTOR: Record<RowSpacing, number> = {tight: 0.4, normal: 1, airy: 1.8};
export const SPACING_DEFAULTS = {columns: 8, page: 14};
export const MAX_SPACING = 80;

/** A block slot's height in px: the custom `hpx` when set and sane, else the
 *  S/M/L preset. Single source for the dashboard (fixed blocks + spacers). */
export function blockHeightPx(z: ZoneCommon): number {
  const px = z.hpx;
  if (typeof px === 'number' && px >= MIN_BLOCK_PX && px <= MAX_BLOCK_PX) return Math.round(px);
  return BLOCK_HEIGHTS[z.h ?? 'M'];
}

/** Font weights offered (the Supernote's Roboto has Light, Regular, Medium and
 *  Bold; a MyStyle font has one weight: bold is drawn thicker, light can't be). */
export type FontWeight = 'light' | 'normal' | 'medium' | 'bold';
export const FONT_WEIGHTS: FontWeight[] = ['light', 'normal', 'medium', 'bold'];
export const FONT_WEIGHT: Record<FontWeight, '300' | '400' | '500' | '700'> = {light: '300', normal: '400', medium: '500', bold: '700'};
const isWeight = (v: any): v is FontWeight => FONT_WEIGHTS.includes(v);

/** Dashboard text size (also enlarges tap targets). */
export type TextScale = 'S' | 'M' | 'L' | 'XL';
/** What S / M / L / XL multiply the base sizes by. */
export const TEXT_SCALE: Record<TextScale, number> = {S: 1, M: 1.18, L: 1.4, XL: 1.7};
/** Base sizes (px at scale 1): list text, and block titles (12 in most designs;
 *  the boxed and card titles are 1 px bigger, the ledger ones 1 px smaller). */
export const TEXT_BASE_PX = 14;
export const HEADING_BASE_PX = 12;
export const TEXT_PX_RANGE = [8, 48] as const;
export const HEADING_PX_RANGE = [8, 40] as const;

/** The text scale in force: a typed px size, else the S / M / L / XL choice. */
export function textScaleOf(c: {textScale?: TextScale; textPx?: number} | null | undefined): number {
  return c?.textPx ? c.textPx / TEXT_BASE_PX : TEXT_SCALE[c?.textScale ?? 'L'] ?? 1.4;
}
export function headingScaleOf(c: {headingScale?: TextScale; headingPx?: number} | null | undefined): number {
  return c?.headingPx ? c.headingPx / HEADING_BASE_PX : TEXT_SCALE[c?.headingScale ?? 'S'] ?? 1;
}

export interface DashboardConfig {
  bubble: {mode: BubbleMode};
  scan: ScanSettings;
  theme: Theme;
  layout: LayoutConfig;
  textScale: TextScale;
  /** Zone-title size, independent from the content text ('S' = the historical look). */
  headingScale: TextScale;
  /** Text size typed in px (list text); overrides textScale. */
  textPx?: number;
  /** Block title size typed in px; overrides headingScale. */
  headingPx?: number;
  /** A MyStyle/fonts .ttf/.otf path to use for dashboard text; '' / undefined = system default. */
  font?: string;
  /** Weight of the list text; undefined = normal. */
  textWeight?: FontWeight;
  /** Weight of block titles; undefined = the design's own. */
  titleWeight?: FontWeight;
  /** Block titles centred; undefined = left (the design's own). */
  titleAlign?: 'center';
  /** Show each block's type icon on its dashboard title. */
  showIcons?: boolean;
  /** Corner radius (px) of block frames and dashboard buttons, 0 = square.
   *  undefined = the design's own rounding. */
  corners?: number;
  /** Air in the layout (px); a field left out keeps the default. */
  spacing?: Spacing;
  /** Undefined = normal. */
  lines?: LineWeight;
  rows?: RowSpacing;
  /** Rectangle drawn on the note around a lassoed clip (off by default). */
  clipFrame?: ClipFrame;
  /** Capture clips as handwriting (image, default) or OCR them to text. */
  clipText?: ClipText;
  /** Font size (px) for an OCR'd clip pasted as a text box. */
  clipFontSize?: number;
  /** Add a "↩ source" link under a pasted clip. Off = paste the bare image. */
  clipBacklink?: boolean;
  /** MyStyle/fonts .ttf/.otf path for an OCR'd clip pasted as a text box; '' / undefined = the note's default font. */
  clipFontPath?: string;
  /** Write the debug log to MyStyle/Plugins/Dashboard/SuperDashboard_log.txt (on by default). */
  debugLog?: boolean;
  zones: Zone[];
}

export const DEFAULT_CONFIG: DashboardConfig = {
  bubble: {mode: 'icon'},
  scan: {autoRefreshHours: 24, autoOnOpen: false},
  theme: 'boxed',
  layout: {columns: 1, vmode: 'masonry'},
  textScale: 'L',
  headingScale: 'S',
  zones: [
    {
      type: 'shortcuts',
      title: 'Shortcuts',
      items: [{kind: 'folder', label: 'Notes', path: '/storage/emulated/0/Note'}],
    },
    {type: 'recent', title: 'Recent', count: 8, display: 'list'},
    {type: 'stars', title: 'Stars', folders: ['/storage/emulated/0/Note']},
    {
      type: 'keywords',
      title: 'Keywords',
      folders: ['/storage/emulated/0/Note'],
      sort: 'keyword',
    },
    {
      type: 'apps',
      title: 'Apps',
      apps: [
        {label: 'ToDo', component: 'com.ratta.supernote.task/com.ratta.supernote.task.TaskActivity'},
        {label: 'Calendar', component: 'com.ratta.supernote.calendar/com.ratta.supernote.calendar.MainActivity'},
      ],
    },
  ],
};

/** Load config from disk, falling back to DEFAULT_CONFIG if missing/invalid.
 *  Uses the native reader (not fetch, which caches file:// → stale config after a Save). */
async function readJson(path: string): Promise<string | null> {
  try {
    const text: string = await DashboardNative.readTextFile(path);
    return text && text.trim() ? text : null;
  } catch {
    return null;
  }
}

/** Whether a config has ever been saved to disk. False on first open, where
 *  loadConfig() would return DEFAULT_CONFIG; the two are indistinguishable
 *  from the config object alone. */
export async function hasSavedConfig(): Promise<boolean> {
  return (
    (await readJson(CONFIG_PATH)) != null || (await readJson(LEGACY_CONFIG_PATH)) != null
  );
}

/** Tell the native logger whether to write the log file (logcat always gets it). */
function applyLogSetting(cfg: DashboardConfig): void {
  setPerfEnabled(cfg.debugLog !== false);
  try {
    DashboardNative?.setFileLog?.(cfg.debugLog !== false).catch(() => {});
  } catch {}
}

export async function loadConfig(): Promise<DashboardConfig> {
  const text = (await readJson(CONFIG_PATH)) ?? (await readJson(LEGACY_CONFIG_PATH));
  let cfg = DEFAULT_CONFIG;
  if (text) {
    try {
      cfg = normalize(JSON.parse(text));
    } catch {}
  }
  applyLogSetting(cfg);
  return cfg;
}

/** Persist config to disk. Returns true on success. */
export async function saveConfig(cfg: DashboardConfig): Promise<boolean> {
  try {
    await DashboardNative.writeFile(CONFIG_PATH, JSON.stringify(cfg, null, 2));
    applyLogSetting(cfg);
    return true;
  } catch {
    return false;
  }
}

/** Migrate/validate the layout. Accepts the new object shape AND the retired
 *  'stack'/'grid' strings so old (and other users') configs keep working. */
function normalizeLayout(raw: any): LayoutConfig {
  if (raw === 'grid') return {columns: 2, vmode: 'masonry'};
  if (raw === 'stack') return {columns: 1, vmode: 'masonry'};
  if (raw && typeof raw === 'object') {
    const columns: 1 | 2 | 3 = raw.columns === 2 ? 2 : raw.columns === 3 ? 3 : 1;
    const vmode: VMode = raw.vmode === 'fixed' ? 'fixed' : 'masonry';
    return {columns, vmode};
  }
  return {columns: 1, vmode: 'masonry'};
}

/** Shallow validation so a malformed field can't crash the dashboard. */
export function normalize(raw: any): DashboardConfig {
  // Fallbacks come from DEFAULT_CONFIG so each default has one owner.
  // Only 'off' or 'icon' now; fold the retired 'label'/'hint' (and anything else) into 'icon'.
  const mode: BubbleMode = raw?.bubble?.mode === 'off' ? 'off' : 'icon';
  const layout = normalizeLayout(raw?.layout);
  // Old 2-column ('grid') configs auto-split zones even/odd; reproduce that as a
  // round-robin column assignment so a pre-update config keeps its 2-column look.
  const legacyGrid = raw?.layout === 'grid';
  const hasZones = Array.isArray(raw?.zones);
  const rawZones: any[] = hasZones ? raw.zones.filter(isZone) : (DEFAULT_CONFIG.zones as any[]);
  const zones: Zone[] = rawZones.map((z: any, i: number) => {
    const nz: any = normalizeZone(z);
    const rawCol = typeof z.col === 'number' ? z.col : legacyGrid ? i % 2 : 0;
    nz.col = Math.max(0, Math.min(layout.columns - 1, rawCol));
    nz.h = ['S', 'M', 'L'].includes(z.h) ? z.h : 'M';
    // Custom px height: kept only when it's a sane number, so a hand-edited or
    // half-typed value can never render a 0-high (invisible) block.
    const hpx = typeof z.hpx === 'number' ? Math.round(z.hpx) : NaN;
    if (hpx >= MIN_BLOCK_PX && hpx <= MAX_BLOCK_PX) nz.hpx = hpx;
    else delete nz.hpx;
    if (z.span === 'top' || z.span === 'bottom') nz.span = z.span;
    else delete nz.span;
    return nz as Zone;
  });
  const scan: ScanSettings = {
    autoRefreshHours:
      typeof raw?.scan?.autoRefreshHours === 'number'
        ? raw.scan.autoRefreshHours
        : DEFAULT_CONFIG.scan.autoRefreshHours,
    autoOnOpen: raw?.scan?.autoOnOpen === true,
  };
  const theme: Theme = THEMES.includes(raw?.theme) ? raw.theme : DEFAULT_CONFIG.theme;
  const textScale: TextScale = ['S', 'M', 'L', 'XL'].includes(raw?.textScale)
    ? raw.textScale
    : DEFAULT_CONFIG.textScale;
  const headingScale: TextScale = ['S', 'M', 'L', 'XL'].includes(raw?.headingScale)
    ? raw.headingScale
    : DEFAULT_CONFIG.headingScale;
  const font: string | undefined = typeof raw?.font === 'string' && raw.font ? raw.font : undefined;
  const showIcons = raw?.showIcons === true;
  const clipFrame: ClipFrame = ['off', 'grey', 'black'].includes(raw?.clipFrame) ? raw.clipFrame : 'off';
  const clipText: ClipText = raw?.clipText === 'ocr' ? 'ocr' : 'hand';
  // The pasted text box is now sized snugly to the text, so clipFontSize IS the
  // size that renders (WYSIWYG). It used to be ~1/3 of it: the old oversized box
  // made the firmware re-fit any 28/36/48 choice up to ~96 on the first relayout.
  // Migrate those legacy values to the size they actually produced.
  const rawSize = typeof raw?.clipFontSize === 'number' ? raw.clipFontSize : 96;
  const clipFontSize: number = rawSize <= 48 ? 96 : Math.min(220, rawSize);
  const clipFontPath: string | undefined = typeof raw?.clipFontPath === 'string' && raw.clipFontPath ? raw.clipFontPath : undefined;
  const clipBacklink: boolean = raw?.clipBacklink !== false; // default on
  const debugLog: boolean = raw?.debugLog !== false; // default on
  const corners: number | undefined =
    typeof raw?.corners === 'number' && isFinite(raw.corners) ? Math.max(0, Math.min(MAX_CORNER, Math.round(raw.corners))) : undefined;

  const spacing: Spacing = {};
  for (const k of ['blocks', 'columns', 'page', 'inner'] as const) {
    const v = raw?.spacing?.[k];
    if (typeof v === 'number' && isFinite(v)) spacing[k] = Math.max(0, Math.min(MAX_SPACING, Math.round(v)));
  }
  const px = (v: any, [lo, hi]: readonly [number, number]) =>
    typeof v === 'number' && isFinite(v) ? Math.max(lo, Math.min(hi, Math.round(v))) : undefined;
  const textPx = px(raw?.textPx, TEXT_PX_RANGE);
  const headingPx = px(raw?.headingPx, HEADING_PX_RANGE);
  const textWeight = isWeight(raw?.textWeight) && raw.textWeight !== 'normal' ? raw.textWeight : undefined;
  const titleWeight = isWeight(raw?.titleWeight) ? raw.titleWeight : undefined;
  const titleAlign = raw?.titleAlign === 'center' ? 'center' : undefined;
  const lines: LineWeight | undefined = raw?.lines === 'thin' || raw?.lines === 'bold' ? raw.lines : undefined;
  const rows: RowSpacing | undefined = raw?.rows === 'tight' || raw?.rows === 'airy' ? raw.rows : undefined;
  return {bubble: {mode}, scan, theme, layout, textScale, headingScale, ...(textPx ? {textPx} : {}), ...(headingPx ? {headingPx} : {}), font, ...(textWeight ? {textWeight} : {}), ...(titleWeight ? {titleWeight} : {}), ...(titleAlign ? {titleAlign} : {}), showIcons, corners, ...(Object.keys(spacing).length ? {spacing} : {}), ...(lines ? {lines} : {}), ...(rows ? {rows} : {}), clipFrame, clipText, clipFontSize, clipFontPath, clipBacklink, debugLog, zones};
}

function isZone(z: any): z is Zone {
  return z && ['shortcuts', 'stars', 'keywords', 'apps', 'recent', 'clock', 'search', 'status', 'nav', 'clips', 'todo', 'toc', 'relay', 'calendar', 'calc', 'quick', 'spacer'].includes(z.type);
}

/** Guarantee a zone's required arrays/fields exist so a hand-edited config
 *  (the docs invite it) can't crash rendering. */
function normalizeZone(z: any): Zone {
  const arr = (v: any) => (Array.isArray(v) ? v : []);
  switch (z.type) {
    case 'shortcuts':
      return {...z, items: arr(z.items)};
    case 'stars':
      return {...z, folders: arr(z.folders)};
    case 'keywords':
      return {...z, folders: arr(z.folders), sort: z.sort === 'note' ? 'note' : 'keyword'};
    case 'apps':
      return {...z, apps: arr(z.apps)};
    case 'recent':
      // Clamp to [1, RECENT_MAX]; fall back to RECENT_DEFAULT when unset.
      return {
        ...z,
        count: Math.min(RECENT_MAX, Math.max(1, typeof z.count === 'number' ? z.count : RECENT_DEFAULT)),
        show: z.show === 'notes' || z.show === 'docs' ? z.show : undefined,
      };
    case 'clock': {
      const extras: ClockExtra[] = Array.isArray(z.extras)
        ? z.extras
            .filter((e: any) => e && typeof e.offset === 'number')
            .map((e: any) => ({label: typeof e.label === 'string' ? e.label : '', offset: e.offset}))
            .slice(0, 6)
        : [];
      return {
        ...z,
        style: ['large', 'compact', 'weekday', 'jumbo', 'mono', 'stamp'].includes(z.style) ? z.style : 'large',
        hour24: z.hour24 !== false, // default: 24-hour
        showDate: z.showDate !== false, // default: show the date
        weekNum: ['iso', 'us'].includes(z.weekNum) ? z.weekNum : 'off',
        extras,
        ...(typeof z.font === 'string' && z.font ? {font: z.font} : {font: undefined}),
        ...(isWeight(z.weight) && z.weight !== 'bold' ? {weight: z.weight} : {weight: undefined}),
      };
    }
    case 'search':
      return {...z, folders: arr(z.folders), searchTitles: !!z.searchTitles, searchSd: !!z.searchSd}; // empty folders = whole device
    case 'status':
    case 'nav':
      return {...z};
    case 'clips':
    case 'todo':
      return {
        ...z,
        folders: arr(z.folders),
        labels: arr(z.labels),
        sort: ['new', 'old', 'label', 'note'].includes(z.sort) ? z.sort : 'new',
        size: ['S', 'M', 'L'].includes(z.size) ? z.size : 'M',
        textMode: ['hand', 'ocr', 'both'].includes(z.textMode) ? z.textMode : 'hand',
      };
    case 'toc': {
      // titleLevels maps each of the 4 title styles (index = style-1) to an indent
      // level 1..4; default identity. Kept length-4 and clamped so a hand-edited
      // config can't break the indent math.
      const tl =
        Array.isArray(z.titleLevels) && z.titleLevels.length === 4
          ? z.titleLevels.map((n: any) => Math.min(4, Math.max(1, typeof n === 'number' ? n : 1)))
          : [1, 2, 3, 4];
      return {...z, indentByStyle: !!z.indentByStyle, titleLevels: tl};
    }
    case 'relay':
      return {...z, groupBy: z.groupBy === 'list' ? 'list' : 'due', showDetail: !!z.showDetail};
    case 'calendar': {
      // A link is kept only when it is one of the shapes the block can open.
      const l = z.link;
      const okLink =
        l &&
        typeof l === 'object' &&
        ((l.kind === 'app' && typeof l.component === 'string' && l.component) ||
          ((l.kind === 'folder' || l.kind === 'note-last' || l.kind === 'note-page') && typeof l.path === 'string' && l.path));
      const out: any = {
        ...z,
        weekStart: ['auto', 'mon', 'sun', 'sat'].includes(z.weekStart) ? z.weekStart : 'auto',
        weekNum: ['iso', 'us'].includes(z.weekNum) ? z.weekNum : 'off',
        dayNames: z.dayNames === 'short' ? 'short' : 'letter',
        today: ['fill', 'ring', 'underline'].includes(z.today) ? z.today : 'fill',
        weekendGrey: z.weekendGrey !== false, // default on
        otherMonths: z.otherMonths !== false, // default on
      };
      if (okLink) out.link = {...l, label: typeof l.label === 'string' ? l.label : ''};
      else delete out.link;
      if (out.link?.kind === 'note-page' && typeof out.link.page !== 'number') out.link.kind = 'note-last';
      if (!['none', 'link', 'daily'].includes(z.tap)) delete out.tap;
      if (z.daily && typeof z.daily === 'object') out.daily = normalizeDaily(z.daily);
      else delete out.daily;
      if (z.weekly && typeof z.weekly === 'object') out.weekly = normalizeDaily(z.weekly, WEEKLY_DEFAULT);
      else delete out.weekly;
      // Monthly notes go by year, not by month (a 2.5.11-2.5.15 "by month" becomes "by year").
      if (z.monthly && typeof z.monthly === 'object')
        out.monthly = normalizeDaily(z.monthly.byMonth ? {...z.monthly, byMonth: false, byYear: true} : z.monthly, MONTHLY_DEFAULT);
      else delete out.monthly;
      return out;
    }
    case 'quick':
      return {
        ...z,
        display: ['list', 'inline'].includes(z.display) ? z.display : 'icons',
        presets: arr(z.presets).filter((p: any) => p && typeof p === 'object').map(normalizePreset),
      };
    case 'calc':
      return {...z, decimal: ['comma', 'dot'].includes(z.decimal) ? z.decimal : 'auto'};
    case 'spacer':
      return {...z}; // empty block; height comes from `h` (set in normalize)
    default:
      return z;
  }
}

/** The note options read from disk: every field checked, `folder` and `name`
 *  falling back to the given defaults. Shared by daily notes and Quick create. */
function normalizeNoteOptions(p: any, folder: string, name: string): NoteOptions {
  const out: NoteOptions = {
    folder: (typeof p.folder === 'string' && p.folder ? p.folder : folder).replace(/\/+$/, ''),
    name: typeof p.name === 'string' && p.name.trim() ? p.name : name,
  };
  if (p.byMonth === true) out.byMonth = true;
  else if (p.byYear === true) out.byYear = true;
  if (typeof p.template === 'string' && p.template) out.template = p.template;
  if (p.recognition === true) out.recognition = true;
  if (p.landscape === true) out.landscape = true;
  return out;
}

/** Daily notes: the 2.5.1-2.5.3 name choices (iso / iso-day / dmy) become their
 *  name formats, so existing notes are still found; time tags are dropped. */
function normalizeDaily(d: any, def: NoteOptions = DAILY_DEFAULT): DailyNotes {
  const name = typeof d.name === 'string' ? LEGACY_DAILY_NAMES[d.name] ?? d.name : '';
  return normalizeNoteOptions({...d, name: dayOnlyName(name, def.name)}, def.folder, def.name);
}

/** A daily-note name without the tags that change during the day. */
export function dayOnlyName(name: string, fallback = '{date}'): string {
  let n = name;
  for (const t of TIME_TAGS) n = n.split(t).join('');
  return n.replace(/\s+/g, ' ').trim() || fallback;
}

/** A Quick create button read from disk: every field checked, defaults filled in. */
function normalizePreset(p: any): CreatePreset {
  const kind: CreateKind = p.kind === 'drawing' || p.kind === 'doc' ? p.kind : 'note';
  const out: CreatePreset = {
    label: typeof p.label === 'string' ? p.label : CREATE_LABELS[kind],
    icon: typeof p.icon === 'string' ? p.icon : CREATE_ICONS[kind],
    kind,
    ...normalizeNoteOptions(p, CREATE_FOLDERS[kind], '{stamp}'),
  };
  if (p.ask === false) out.ask = false;
  if (p.ifExists === 'another') out.ifExists = 'another';
  return out;
}

// ---- Named config profiles (save / reload; guards against accidental reset) --
const PROFILES_PATH = '/storage/emulated/0/MyStyle/Plugins/Dashboard/profiles.json';

async function readProfiles(): Promise<Record<string, DashboardConfig>> {
  try {
    const text = await readJson(PROFILES_PATH);
    if (text) return JSON.parse(text).profiles ?? {};
  } catch {
    /* none yet / malformed */
  }
  return {};
}
async function writeProfiles(p: Record<string, DashboardConfig>): Promise<void> {
  await DashboardNative.writeFile(PROFILES_PATH, JSON.stringify({profiles: p}, null, 2));
}

export async function listProfiles(): Promise<string[]> {
  return Object.keys(await readProfiles()).sort((a, b) => a.localeCompare(b));
}
export async function saveProfile(name: string, cfg: DashboardConfig): Promise<void> {
  const p = await readProfiles();
  p[name.trim()] = cfg;
  await writeProfiles(p);
}
export async function loadProfile(name: string): Promise<DashboardConfig | null> {
  const p = await readProfiles();
  return p[name] ? normalize(p[name]) : null;
}
export async function deleteProfile(name: string): Promise<void> {
  const p = await readProfiles();
  delete p[name];
  await writeProfiles(p);
}
