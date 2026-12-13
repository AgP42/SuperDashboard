/**
 * Date helpers shared by the Clock and Calendar blocks: week numbers, the month
 * grid, localized month/day names. Pure (no React), unit-tested in
 * __tests__/dates.test.js.
 */

/** Week-number convention. iso = ISO-8601 (Mon start, wk1 has first Thursday);
 *  us = week 1 contains Jan 1, Sunday start. */
export type WeekNum = 'off' | 'iso' | 'us';

/** First day of the week: 0 = Sunday, 1 = Monday, 6 = Saturday (JS getDay order). */
export type WeekStartDay = 0 | 1 | 6;

/** ISO-8601 week number: weeks start Monday; week 1 is the week with the year's
 *  first Thursday (equivalently, the week containing Jan 4). */
export function isoWeek(d: Date): number {
  const t = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
  const dayNum = (t.getUTCDay() + 6) % 7; // Mon=0 … Sun=6
  t.setUTCDate(t.getUTCDate() - dayNum + 3); // move to this week's Thursday
  const firstThu = new Date(Date.UTC(t.getUTCFullYear(), 0, 4));
  const fdn = (firstThu.getUTCDay() + 6) % 7;
  firstThu.setUTCDate(firstThu.getUTCDate() - fdn + 3);
  return 1 + Math.round((t.getTime() - firstThu.getTime()) / (7 * 86400000));
}

/** "US" week number: week 1 contains Jan 1, weeks start Sunday. */
export function usWeek(d: Date): number {
  const start = new Date(d.getFullYear(), 0, 1);
  // Count in UTC days so a DST change in between can't shift the result by one.
  const days =
    Math.round((Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) - Date.UTC(start.getFullYear(), 0, 1)) / 86400000) + start.getDay();
  return Math.floor(days / 7) + 1;
}

/** Week number of `d` in the given convention ('' when off). */
export function weekNumber(d: Date, mode: WeekNum): number | null {
  if (mode === 'iso') return isoWeek(d);
  if (mode === 'us') return usWeek(d);
  return null;
}

/** Regions whose calendars start the week on Sunday / Saturday (CLDR, the common
 *  ones). Everything else starts on Monday. */
const SUNDAY_REGIONS = new Set(['US', 'CA', 'BR', 'JP', 'KR', 'TW', 'HK', 'MO', 'IL', 'MX', 'PH', 'IN', 'ZA', 'AU', 'SA', 'PE', 'CO', 'VE', 'GT', 'HN', 'PA', 'DO', 'PR', 'SV', 'NI', 'TH', 'ID', 'KE', 'ZW', 'BZ', 'BS', 'JM', 'TT', 'PK', 'BD', 'NP', 'BT', 'KH', 'LA', 'MM', 'MT', 'PY', 'WS', 'UM', 'VI', 'AS', 'GU', 'MH', 'ET', 'MZ', 'BW', 'YE']);
const SATURDAY_REGIONS = new Set(['AE', 'AF', 'BH', 'DJ', 'DZ', 'EG', 'IQ', 'IR', 'JO', 'KW', 'LY', 'OM', 'QA', 'SD', 'SY']);

/** The device's locale (BCP-47), or 'en-US' if Intl can't tell. */
export function deviceLocale(): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().locale || 'en-US';
  } catch {
    return 'en-US';
  }
}

/** First weekday for a locale's region ('fr-FR' → Monday, 'en-US' → Sunday). */
export function localeWeekStart(locale: string): WeekStartDay {
  const region = (locale.split(/[-_]/).find((p, i) => i > 0 && /^[A-Za-z]{2}$/.test(p)) ?? '').toUpperCase();
  if (SUNDAY_REGIONS.has(region)) return 0;
  if (SATURDAY_REGIONS.has(region)) return 6;
  return 1;
}

export interface DayCell {
  date: Date;
  /** Day belongs to the displayed month (else a leading/trailing neighbour day). */
  inMonth: boolean;
}
export interface WeekRow {
  days: DayCell[];
  /** Week number for this row in the chosen convention, or null when off. */
  week: number | null;
}

/**
 * A month as ALWAYS 6 rows of 7 days (so the block keeps the same height from one
 * month to the next), starting on `weekStart`. Each row's week number comes from
 * the day that decides it in that convention: the row's Thursday for ISO (correct
 * even when the row starts on a Sunday) and its Wednesday for US (the day every
 * Sunday- or Monday-started row shares with one Sun-Sat US week).
 */
export function monthGrid(year: number, month: number, weekStart: WeekStartDay, weekNum: WeekNum = 'off'): WeekRow[] {
  const first = new Date(year, month, 1);
  const lead = (first.getDay() - weekStart + 7) % 7;
  const rows: WeekRow[] = [];
  for (let r = 0; r < 6; r++) {
    const days: DayCell[] = [];
    for (let c = 0; c < 7; c++) {
      // Build each date from y/m/d (not by adding ms) so DST never skips a day.
      const date = new Date(year, month, 1 - lead + r * 7 + c);
      days.push({date, inMonth: date.getMonth() === month});
    }
    const pivot = weekNum === 'iso' ? days.find(d => d.date.getDay() === 4) : days.find(d => d.date.getDay() === 3);
    rows.push({days, week: weekNumber(pivot!.date, weekNum)});
  }
  return rows;
}

export function sameDay(a: Date, b: Date): boolean {
  return a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();
}

const EN_DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const EN_MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

/** The 7 weekday headers starting on `weekStart`: 'letter' = one capital letter
 *  (L M M J V S D), 'short' = the abbreviation without its trailing dot. */
export function weekdayHeaders(locale: string | undefined, weekStart: WeekStartDay, style: 'letter' | 'short'): string[] {
  const out: string[] = [];
  for (let i = 0; i < 7; i++) {
    const dow = (weekStart + i) % 7;
    // 2023-01-01 was a Sunday: day 1 + dow is that weekday.
    const d = new Date(2023, 0, 1 + dow);
    let name: string;
    try {
      name = d.toLocaleDateString(locale || undefined, {weekday: 'short'});
    } catch {
      name = EN_DAYS[dow].slice(0, 3);
    }
    if (!name || /\d/.test(name)) name = EN_DAYS[dow].slice(0, 3); // Intl missing → a date string
    name = name.replace(/\.$/, '');
    out.push(style === 'letter' ? Array.from(name)[0].toUpperCase() : name.charAt(0).toUpperCase() + name.slice(1));
  }
  return out;
}

/** "December 2026" / "décembre 2026", capitalized. */
export function monthTitle(year: number, month: number, locale?: string): string {
  let s: string;
  try {
    s = new Date(year, month, 1).toLocaleDateString(locale || undefined, {month: 'long', year: 'numeric'});
  } catch {
    s = '';
  }
  if (!s || /^\d+[/.-]/.test(s)) s = `${EN_MONTHS[month]} ${year}`;
  return s.charAt(0).toUpperCase() + s.slice(1);
}

/** Short weekday name in `locale` ("Mon", "Lun"), English if Intl is missing. */
export function shortDayName(d: Date, locale?: string): string {
  let name = '';
  try {
    name = d.toLocaleDateString(locale || undefined, {weekday: 'short'});
  } catch {
    /* fall through */
  }
  if (!name || /\d/.test(name)) name = EN_DAYS[d.getDay()].slice(0, 3);
  name = name.replace(/\.$/, '');
  return name.charAt(0).toUpperCase() + name.slice(1);
}

const pad2 = (n: number) => String(n).padStart(2, '0');

/** The month folder a file goes into when "by month" is on: `<folder>/2026_12`. */
export function monthFolder(folder: string, d: Date): string {
  return `${folder.replace(/\/+$/, '')}/${d.getFullYear()}_${pad2(d.getMonth() + 1)}`;
}

/** A year sub-folder: `/…/Monthly/2026`. */
export function yearFolder(folder: string, d: Date): string {
  return `${folder.replace(/\/+$/, '')}/${d.getFullYear()}`;
}

/** Characters a Supernote file name can't hold. */
const BAD_NAME_CHARS = /[/\\:*?"<>|]/g;

/** Name tags that change with the time of day: the calendar's daily notes
 *  can't use them (a day's note is found again by its name). */
export const TIME_TAGS = ['{stamp}', '{time}'];
/** Name tags that only depend on the day (and the folder). */
export const DAY_TAGS = ['{date}', '{day}', '{week}', '{yyyy}', '{mm}', '{dd}', '{folder}'];

/** The pre-2.5.4 daily-note name choices, as name formats. */
export const LEGACY_DAILY_NAMES: Record<string, string> = {iso: '{date}', 'iso-day': '{date} {day}', dmy: '{dd}-{mm}-{yyyy}'};

/**
 * A new note's name format filled in for `d` (Quick create and daily notes):
 *  {stamp} 20261211_220039 (the Supernote's own default) · {date} 2026-12-11 ·
 *  {time} 2200 · {day} Fri · {week} W50 · {yyyy} 2026 · {mm} 12 · {dd} 11 ·
 *  {folder} the folder's own name (not the month sub-folder). An unknown {tag}
 *  is left as typed, so a typo shows in the name. Characters a file name can't
 *  hold become "_"; an empty result falls back to {stamp}.
 */
export function fillName(format: string, d: Date, locale?: string, folder?: string): string {
  const yyyy = String(d.getFullYear());
  const mm = pad2(d.getMonth() + 1);
  const dd = pad2(d.getDate());
  const date = `${yyyy}-${mm}-${dd}`;
  const time = `${pad2(d.getHours())}${pad2(d.getMinutes())}`;
  const stamp = `${yyyy}${mm}${dd}_${time}${pad2(d.getSeconds())}`;
  const folderName = (folder ?? '').replace(/\/+$/, '').split('/').pop() ?? '';
  const tags: Record<string, string> = {
    stamp,
    date,
    time,
    day: shortDayName(d, locale),
    week: `W${pad2(isoWeek(d))}`,
    yyyy,
    mm,
    dd,
    folder: folderName,
  };
  const out = format.replace(/\{(\w+)\}/g, (m, k: string) => tags[k.toLowerCase()] ?? m);
  const clean = out.replace(BAD_NAME_CHARS, '_').trim();
  return clean || stamp;
}
