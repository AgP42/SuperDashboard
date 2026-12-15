/**
 * Dashboard zone rendering: shortcuts / stars / keywords / apps.
 * A `theme` (ledger / boxed / airy) controls the visual shell via ZoneFrame;
 * the list bodies are shared. Stars & keywords use a per-session cache.
 */
import React, {useCallback, useContext, useEffect, useMemo, useRef, useState} from 'react';
import {DeviceEventEmitter, Image, Modal, NativeModules, StyleSheet, Text, TextInput, ToastAndroid, TouchableOpacity, View} from 'react-native';

import {blockHeightPx, calendarTap, DAILY_DEFAULT, FONT_WEIGHT, KeywordDisplay, NoteOptions, RECENT_DEFAULT, ScanSettings, Theme, Zone, ZONE_ICONS} from './config';
import {openFile, openFileAtPage, openFolder, launchApp} from './open';
import {deleteStarByIndex, LineImg, unwrap} from './starText';
import {NativeUIUtils, PluginCommAPI} from 'sn-plugin-lib';
import {readNoteToc, cachedToc, TocEntry} from './notetoc';
import {loadRelay, RelayState, RelayTask, dueBucket, dueLabel, ageLabel, BUCKET_LABELS, DueBucket} from './relay';
import {invalidateDirs, parentDir} from './dirlist';
import {scanStars, scanKeywords, flushCurrentNote, forgetListings, noteTitle, parentFolder, recentModifiedFiles, KeywordHit} from './scanner';
import {readRecentFor} from './recent';
import {loadIndex, loadKeywords, loadTitles, loadStarredFiles, loadStats, buildIndex, runSearch, warmSearch, IndexData, IndexEntry, KwEntry, TitleHit} from './searchIndex';
import {plog, timed} from './perf';
import {ClockFace} from './clock';
import {MonthView} from './calendarView';
import {dailyKey, dailyNoteNames, openDailyNote} from './create';
import {Calculator, deviceDecimal} from './calculator';
import {QuickCreateButtons} from './quickcreate';
import {Clip, listClips, deleteClip, setClipDone, setClipKind, reanchorClip, setClipLabels, allClipLabels, updateClipSource} from './clips';
import {pasteClip} from './paste';
import {resolveClipTarget, pageIdAt} from './notepage';
import {writeTodoCheck, clearTodoCheck, deepFindMark, drawCheckInBox, eraseCheckInBox, untrackTodoMark, normalizeTodoMark} from './todomark';

const {DashboardNative} = NativeModules;
// Re-entrancy guard for a clip's tap-to-open (its resolve is async and may scan
// notes): a second tap while one is in flight is ignored, so we never fire two
// open/leave chains.
let clipOpening = false;
import {getStars, setStars, getKeywords, setKeywords, formatScanTime, shouldAutoScan} from './scancache';
import {blockGap, cornerRadius, fileGlyph, fontFamilyFor, innerPad, rowFactor, ThemedButton, titleLook, ui, weighLines} from './ui';
import {NoteFold, useNoteFold} from './notefold';

/** Scaled style overrides for tappable text (bigger targets = fewer mis-taps). */
export interface TScale {
  s: number;
  /** Zone-title multiplier (1 = the historical look); applied to each theme's base size. */
  hs: number;
  /** User font family (registered from MyStyle/fonts), or undefined for system default. */
  font?: string;
  item: object;
  page: object;
  chip: object;
  head: object;
  app: object;
}
/** `r`: Look → List rows, a factor on the space between list rows. */
export function tscale(s: number, hs = 1, font?: string, r = 1, weight?: string): TScale {
  const ff = {...(font ? {fontFamily: font} : {}), ...(weight ? {fontWeight: weight as any} : {})};
  return {
    s,
    hs,
    font,
    item: {fontSize: 14 * s, paddingVertical: 6 * s * r, ...ff},
    page: {fontSize: 13 * s, paddingVertical: 4 * s * r, ...ff},
    chip: {fontSize: 13 * s, paddingVertical: 4 * s, paddingHorizontal: 11 * s, ...ff},
    head: {fontSize: 14 * s, marginTop: 6 * s * r, ...ff},
    app: {fontSize: 14 * s, paddingVertical: 6 * s * r, paddingHorizontal: 12 * s, ...ff},
  };
}

/** What other zones need, so the first scan can warm both dimensions in one pass. */
export interface Siblings {
  stars: boolean;
  keywords: boolean;
}

const KEEP_MOUNTED_COLLAPSED = new Set<Zone['type']>(['clips', 'todo', 'relay', 'spacer']);
const DEFAULT_TITLES: Partial<Record<Zone['type'], string>> = {
  shortcuts: 'Shortcuts',
  stars: 'Stars',
  keywords: 'Keywords',
  apps: 'Apps',
  recent: 'Recent',
  clock: 'Clock',
  search: 'Search',
  status: 'Device',
  nav: 'Files',
  toc: 'Contents',
  calendar: 'Calendar',
  calc: 'Calculator',
  quick: 'Quick create',
};
function collapsedTitle(zone: Zone): string {
  return zoneTitle(zone.title, DEFAULT_TITLES[zone.type] ?? '');
}
/** Stars/Keywords keep their "last scanned" stamp from the in-memory scan cache
 *  (no scan: reading the stamp is free). */
function collapsedMeta(zone: Zone): string | undefined {
  if (zone.type === 'stars') {
    const c = getStars(zone.folders ?? [], zone.lineMode ?? 'off');
    return c?.at ? formatScanTime(c.at) : undefined;
  }
  if (zone.type === 'keywords') {
    const c = getKeywords(zone.folders ?? []);
    return c?.at ? formatScanTime(c.at) : undefined;
  }
  return undefined;
}

export function ZoneView({
  zone,
  scan,
  theme,
  ts,
  nonce,
  sib,
  index,
  onToggleCollapse,
  showIcons,
  columns,
}: {
  zone: Zone;
  scan: ScanSettings;
  theme: Theme;
  ts: TScale;
  nonce?: number;
  sib?: Siblings;
  index?: number;
  onToggleCollapse?: (i: number) => void;
  showIcons?: boolean;
  columns?: number;
}) {
  // Battery: a collapsed block shows only its header, so it isn't mounted at all
  // (no scan, no index, no walk, no timer, no "Refresh all"). Expanding it mounts
  // it, which loads its data like an open. Kept mounted: the blocks whose header
  // shows a count read from one small file (Clips, To-do, Relay).
  const inner = zone.collapsed && !KEEP_MOUNTED_COLLAPSED.has(zone.type) ? (
    <ZoneFrame theme={theme} hs={ts.hs} font={ts.font} title={collapsedTitle(zone)} meta={collapsedMeta(zone)}>
      {null}
    </ZoneFrame>
  ) : (() => {
    switch (zone.type) {
      case 'shortcuts':
        return <ShortcutsZone zone={zone} theme={theme} ts={ts} />;
      case 'stars':
        return <StarsZone zone={zone} scan={scan} theme={theme} ts={ts} sib={sib} nonce={nonce} />;
      case 'keywords':
        return <KeywordsZone zone={zone} scan={scan} theme={theme} ts={ts} sib={sib} nonce={nonce} />;
      case 'apps':
        return <AppsZone zone={zone} theme={theme} ts={ts} />;
      case 'recent':
        return <RecentZone zone={zone} theme={theme} ts={ts} nonce={nonce} />;
      case 'clock':
        return <ClockZone zone={zone} theme={theme} ts={ts} />;
      case 'search':
        return <SearchZone zone={zone} theme={theme} ts={ts} nonce={nonce} />;
      case 'status':
        return <StatusZone zone={zone} theme={theme} ts={ts} nonce={nonce} />;
      case 'nav':
        return <NavZone zone={zone} theme={theme} ts={ts} nonce={nonce} />;
      case 'clips':
        return <ClipsZone zone={zone} theme={theme} ts={ts} nonce={nonce} columns={columns} />;
      case 'todo':
        return <TodoZone zone={zone} theme={theme} ts={ts} nonce={nonce} columns={columns} />;
      case 'toc':
        return <TocZone zone={zone} theme={theme} ts={ts} nonce={nonce} />;
      case 'relay':
        return <RelayZone zone={zone} theme={theme} ts={ts} nonce={nonce} />;
      case 'calendar':
        return <CalendarZone zone={zone} theme={theme} ts={ts} nonce={nonce} />;
      case 'calc':
        return <CalcZone zone={zone} theme={theme} ts={ts} />;
      case 'quick':
        return (
          <ZoneFrame theme={theme} hs={ts.hs} font={ts.font} title={zoneTitle(zone.title, 'Quick create')}>
            <QuickCreateButtons presets={zone.presets} display={zone.display ?? 'icons'} s={ts.s} font={ts.font} />
          </ZoneFrame>
        );
      case 'spacer':
        return <View style={{height: blockHeightPx(zone)}} />;
    }
  })();
  return (
    <ZoneChromeContext.Provider
      value={{
        collapsed: zone.collapsed,
        onToggle: onToggleCollapse && index !== undefined && zone.type !== 'spacer' ? () => onToggleCollapse(index) : undefined,
        icon: showIcons ? ZONE_ICONS[zone.type] : undefined,
      }}>
      {inner}
    </ZoneChromeContext.Provider>
  );
}

// ---- Search (indexed name search: files, folders, keywords) ----------------
function SearchZone({zone, theme, ts, nonce}: {zone: Extract<Zone, {type: 'search'}>; theme: Theme; ts: TScale; nonce?: number}) {
  const [q, setQ] = useState('');
  const [idx, setIdx] = useState<IndexData | null>(null);
  const [kws, setKws] = useState<KwEntry[]>([]);
  const [tts, setTts] = useState<TitleHit[]>([]);
  const [starred, setStarred] = useState<Set<string>>(() => new Set());
  const [busy, setBusy] = useState(false);
  const withTitles = !!zone.searchTitles;

  useEffect(() => {
    // Load the persisted snapshot (instant); loadIndex refreshes in the background.
    timed('search:index', loadIndex, v => `${v.entries.length} entries`).then(setIdx).catch(() => {});
    timed('search:keywords', loadKeywords, v => `${v.length}`).then(setKws).catch(() => {});
    timed('search:starred', loadStarredFiles, v => `${v.size}`).then(setStarred).catch(() => {});
    if (withTitles) timed('search:titles', loadTitles, v => `${v.length}`).then(setTts).catch(() => {});
  }, [nonce, withTitles]);

  // Fold the index/headings in the idle gap after loading, not on the first key.
  useEffect(() => {
    const h = setTimeout(() => {
      const t0 = Date.now();
      warmSearch(idx, withTitles ? tts : []);
      if (Date.now() - t0 >= 100) plog(`search:warm ${Date.now() - t0}ms`);
    }, 300);
    return () => clearTimeout(h);
  }, [idx, tts, withTitles]);

  const roots = zone.folders;
  const rootsKey = (roots ?? []).join('|');
  const res = useMemo(() => {
    // 1–2 letters match most of the device; rendering 150+ rows per key is what
    // e-ink chokes on, so short queries show the top rows per group only.
    const cap = q.trim().length < 3 ? 12 : 40;
    return runSearch(idx, kws, q, {roots, starred, titles: withTitles ? tts : [], cap});
  }, [idx, kws, q, rootsKey, starred, tts, withTitles]); // eslint-disable-line react-hooks/exhaustive-deps
  const total = res.folders.length + res.notes.length + res.pdfs.length + res.docs.length + res.keywords.length + res.titles.length;

  const rebuild = async () => {
    forgetListings(); // the ↻ means "re-read the device now"
    setBusy(true);
    try {
      const [i, k, st, t] = await Promise.all([buildIndex(), loadKeywords(), loadStarredFiles(), withTitles ? loadTitles() : Promise.resolve([])]);
      setIdx(i);
      setKws(k);
      setStarred(st);
      setTts(t);
    } catch {
      /* ignore */
    }
    setBusy(false);
  };

  const s = ts.s;

  return (
    <ZoneFrame theme={theme} hs={ts.hs} font={ts.font} title={zoneTitle(zone.title, 'Search')}>
      <View style={ui.searchBar}>
        <Text style={{fontSize: 15 * s, color: '#555'}}>🔍</Text>
        <TextInput
          style={[ui.searchInput, {fontSize: 15 * s}]}
          value={q}
          onChangeText={setQ}
          placeholder="Files, folders, keywords…"
          placeholderTextColor="#9a9a9a"
          autoCorrect={false}
          autoCapitalize="none"
          returnKeyType="search"
        />
        {q.length > 0 && (
          <TouchableOpacity onPress={() => setQ('')} style={ui.searchClear}>
            <Text style={{fontSize: 16 * s, color: '#555'}}>✕</Text>
          </TouchableOpacity>
        )}
        <ThemedButton theme={theme} s={ts.s} font={ts.font} disabled={busy} label={busy ? '…' : '↻'} onPress={rebuild} />
      </View>

      <Text style={[ui.metaMono, {marginBottom: 6}]}>
        {roots && roots.length ? `scope: ${roots.length} folder${roots.length > 1 ? 's' : ''} · ` : ''}"phrase" =exact a|b !x f: kw: {withTitles ? 'title: ' : ''}star: type: approx:
      </Text>

      {q.length > 0 && total === 0 && !busy && (
        <Text style={ui.empty}>No match{idx?.truncated ? ' (index is capped; try ↻ or a narrower name)' : ''}.</Text>
      )}

      {res.folders.length > 0 && (
        <View style={ui.searchGroup}>
          <Text style={[ui.searchGroupLabel, {fontSize: 11 * s}]}>Folders</Text>
          {res.folders.map((f, i) => (
            <SearchRow key={'d' + i} icon="📁" label={f.name} sub={parentFolder(f.path)} onPress={() => openFolder(f.path)} s={s} font={ts.font} />
          ))}
        </View>
      )}
      <FileGroup label="Notes" items={res.notes} s={s} font={ts.font} />
      <FileGroup label="PDFs" items={res.pdfs} s={s} font={ts.font} />
      <FileGroup label="Documents" items={res.docs} s={s} font={ts.font} />
      {res.keywords.length > 0 && (
        <View style={ui.searchGroup}>
          <Text style={[ui.searchGroupLabel, {fontSize: 11 * s}]}>Keywords</Text>
          {res.keywords.map((k, i) => (
            <SearchRow key={'k' + i} icon="#" label={k.keyword} sub={`${noteTitle(k.file)} · p.${k.page}`} onPress={() => openFile(k.file, k.page)} s={s} font={ts.font} />
          ))}
        </View>
      )}
      {res.titles.length > 0 && (
        <View style={ui.searchGroup}>
          <Text style={[ui.searchGroupLabel, {fontSize: 11 * s}]}>Titles</Text>
          {res.titles.map((t, i) => (
            <SearchRow key={'t' + i} icon="≣" label={t.title} sub={`${noteTitle(t.file)} · p.${t.page}`} onPress={() => openFile(t.file, t.page)} s={s} font={ts.font} />
          ))}
        </View>
      )}
    </ZoneFrame>
  );
}

/** One tappable search result row (folder / keyword). Module-level so it isn't
 *  re-created (hence remounting the whole result list) on every keystroke. */
function SearchRow({icon, label, sub, onPress, s, font}: {icon: string; label: string; sub?: string; onPress: () => void; s: number; font?: string}) {
  const ff = font ? {fontFamily: font} : null;
  return (
    <TouchableOpacity style={[ui.searchRow, {paddingVertical: 6 * rowFactor()}]} onPress={onPress}>
      <Text style={[ui.searchIcon, {fontSize: 15 * s}]}>{icon}</Text>
      <Text style={[ui.searchName, {fontSize: 14 * s}, ff]} numberOfLines={1}>
        {label}
      </Text>
      {sub ? (
        <Text style={[ui.searchPath, {fontSize: 11 * s}, ff]} numberOfLines={1}>
          {sub}
        </Text>
      ) : null}
    </TouchableOpacity>
  );
}

/** A titled group of file results (notes / pdfs / documents), each row opens the file. */
function FileGroup({label, items, s, font}: {label: string; items: IndexEntry[]; s: number; font?: string}) {
  if (!items.length) return null;
  const ff = font ? {fontFamily: font} : null;
  return (
    <View style={ui.searchGroup}>
      <Text style={[ui.searchGroupLabel, {fontSize: 11 * s}]}>{label}</Text>
      {items.map((f, i) => (
        <TouchableOpacity key={label + i} style={[ui.searchRow, {paddingVertical: 6 * rowFactor()}]} onPress={() => openFile(f.path, 0)}>
          <Text style={[ui.searchIcon, {fontSize: 15 * s}]}>{fileGlyph(f.path)}</Text>
          <Text style={[ui.searchName, {fontSize: 14 * s}, ff]} numberOfLines={1}>
            {f.name}
          </Text>
          <Text style={[ui.searchPath, {fontSize: 11 * s}, ff]} numberOfLines={1}>
            {parentFolder(f.path)}
          </Text>
        </TouchableOpacity>
      ))}
    </View>
  );
}

// ---- Clock (current time + date); face lives in clock.tsx (shared with Settings preview)
function ClockZone({zone, theme, ts}: {zone: Extract<Zone, {type: 'clock'}>; theme: Theme; ts: TScale}) {
  return (
    <ZoneFrame theme={theme} hs={ts.hs} font={ts.font} title={zoneTitle(zone.title, 'Clock')}>
      <ClockFace
        weight={FONT_WEIGHT[zone.weight ?? 'bold']}
        style={zone.style ?? 'large'}
        hour24={zone.hour24 !== false}
        s={ts.s}
        font={zone.font ? fontFamilyFor(zone.font) : ts.font}
        locale={zone.locale}
        showDate={zone.showDate !== false}
        weekNum={zone.weekNum ?? 'off'}
        extras={zone.extras}
      />
    </ZoneFrame>
  );
}

// ---- Calendar (month view; a tap opens the configured link) ---------------
function openCalendarLink(l: NonNullable<Extract<Zone, {type: 'calendar'}>['link']>) {
  if (l.kind === 'app') launchApp(l.component);
  else if (l.kind === 'folder') openFolder(l.path);
  else openFile(l.path, l.kind === 'note-page' ? l.page : 0);
}
/** The calendar's day / week / month notes that exist (see dailyNoteNames):
 *  one listing of the folder (shared cache), or by month the shown month's
 *  folder and its neighbours'; nothing when that kind of note is off. */
function useNoteNames(cfg: NoteOptions | null, shown: number, nonce?: number): Set<string> {
  const [names, setNames] = useState<Set<string>>(() => new Set());
  const sub = cfg?.byMonth ? 'month' : cfg?.byYear ? 'year' : '';
  useEffect(() => {
    if (!cfg) return;
    const f = new Date(shown);
    const months = sub ? [-1, 0, 1].map(k => new Date(f.getFullYear(), f.getMonth() + k, 1)) : [];
    dailyNoteNames(cfg, months).then(setNames).catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [nonce, cfg?.folder, cfg?.name, sub, sub ? shown : 0]);
  return names;
}

function CalendarZone({zone, theme, ts, nonce}: {zone: Extract<Zone, {type: 'calendar'}>; theme: Theme; ts: TScale; nonce?: number}) {
  const link = zone.link;
  const tap = calendarTap(zone);
  const daily = tap === 'daily' ? zone.daily ?? DAILY_DEFAULT : null;
  const weekly = zone.weekly ?? null;
  const monthly = zone.monthly ?? null;
  const [shown, setShown] = useState<number>(() => new Date(new Date().getFullYear(), new Date().getMonth(), 1).getTime());
  const onMonth = useCallback((first: Date) => setShown(first.getTime()), []);
  const days = useNoteNames(daily, shown, nonce);
  const weeks = useNoteNames(weekly, shown, nonce);
  const months = useNoteNames(monthly, shown, nonce);
  const has = (cfg: NoteOptions | null, names: Set<string>) =>
    cfg ? (d: Date) => names.has(dailyKey(d, cfg, zone.locale)) : undefined;
  // Weekly notes need the week numbers: ISO ones when the block hides them.
  const weekNum = weekly && (zone.weekNum ?? 'off') === 'off' ? 'iso' : zone.weekNum ?? 'off';
  return (
    <ZoneFrame theme={theme} hs={ts.hs} font={ts.font} title={zoneTitle(zone.title, 'Calendar')}>
      <MonthView
        onDay={daily ? d => void openDailyNote(d, daily, zone.locale, days) : undefined}
        hasNote={has(daily, days)}
        onWeek={weekly ? d => void openDailyNote(d, weekly, zone.locale, weeks, 'week') : undefined}
        hasWeekNote={has(weekly, weeks)}
        onMonthName={monthly ? d => void openDailyNote(d, monthly, zone.locale, months, 'month') : undefined}
        hasMonthNote={has(monthly, months)}
        onMonth={daily || weekly || monthly ? onMonth : undefined}
        weekStart={zone.weekStart ?? 'auto'}
        weekNum={weekNum}
        locale={zone.locale}
        dayNames={zone.dayNames ?? 'letter'}
        today={zone.today ?? 'fill'}
        weekendGrey={zone.weekendGrey !== false}
        otherMonths={zone.otherMonths !== false}
        s={ts.s}
        font={ts.font}
        nonce={nonce}
        onOpen={tap === 'link' && link ? () => openCalendarLink(link) : undefined}
      />
    </ZoneFrame>
  );
}

// ---- Calculator (keypad; paste the result onto the open note) -------------
function CalcZone({zone, theme, ts}: {zone: Extract<Zone, {type: 'calc'}>; theme: Theme; ts: TScale}) {
  const decimal = zone.decimal === 'comma' ? ',' : zone.decimal === 'dot' ? '.' : deviceDecimal();
  return (
    <ZoneFrame theme={theme} hs={ts.hs} font={ts.font} title={zoneTitle(zone.title, 'Calculator')}>
      <Calculator theme={theme} s={ts.s} font={ts.font} decimal={decimal} />
    </ZoneFrame>
  );
}

// ---- Status device (battery / storage / device info / stats) --------------
function fmtGB(bytes: number): string {
  if (!bytes || bytes < 0) return '-';
  const gb = bytes / 1e9;
  return gb >= 10 ? `${Math.round(gb)} GB` : `${gb.toFixed(1)} GB`;
}
function StatusZone({zone, theme, ts, nonce}: {zone: Extract<Zone, {type: 'status'}>; theme: Theme; ts: TScale; nonce?: number}) {
  const [bat, setBat] = useState<any>(null);
  const [sto, setSto] = useState<any>(null);
  const [stats, setStats] = useState<{notes: number; pdfs: number; stars: number; keywords: number} | null>(null);
  useEffect(() => {
    if (zone.battery) DashboardNative?.getBattery?.().then(setBat).catch(() => {});
    if (zone.storage) DashboardNative?.getStorage?.().then(setSto).catch(() => {});
    if (zone.stats) loadStats().then(setStats).catch(() => {});
  }, [nonce, zone.battery, zone.storage, zone.stats]);
  const s = ts.s;
  const ff = ts.font ? {fontFamily: ts.font} : null;
  const line = (txt: string, key: string) => <Text key={key} style={[ui.listItem, {fontSize: 14 * s}, ff]}>{txt}</Text>;
  const rows: React.ReactNode[] = [];
  if (zone.battery && bat) rows.push(line(`🔋 Battery: ${bat.level >= 0 ? bat.level + '%' : '-'}${bat.charging ? ' ⚡ charging' : ''}`, 'bat'));
  if (zone.storage && sto) {
    rows.push(line(`💾 Internal: ${fmtGB(sto.internalFree)} free / ${fmtGB(sto.internalTotal)}`, 'in'));
    if (sto.hasSd) rows.push(line(`💾 SD card: ${fmtGB(sto.sdFree)} free / ${fmtGB(sto.sdTotal)}`, 'sd'));
  }
  if (zone.stats && stats) rows.push(line(`📊 ${stats.notes} notes · ${stats.pdfs} pdf · ${stats.stars} ★ · ${stats.keywords} kw`, 'st'));
  return (
    <ZoneFrame theme={theme} hs={ts.hs} font={ts.font} title={zoneTitle(zone.title, 'Device')}>
      {rows.length ? rows : <Text style={ui.empty}>…</Text>}
    </ZoneFrame>
  );
}

// ---- Navigation (a mini file browser rooted at a folder) ------------------
interface NavEntry {
  name: string;
  path: string;
  isDir: boolean;
  mtime: number;
}
const NAV_EXT = /\.(note|pdf|epub|cbz|xps|fb2)$/i;
function NavZone({zone, theme, ts, nonce}: {zone: Extract<Zone, {type: 'nav'}>; theme: Theme; ts: TScale; nonce?: number}) {
  const root = zone.root || '/storage/emulated/0';
  const [dir, setDir] = useState(root);
  const [entries, setEntries] = useState<NavEntry[]>([]);
  useEffect(() => setDir(root), [root, nonce]);
  useEffect(() => {
    timed('nav:list', () => DashboardNative.listDir(dir), (x: any) => `${x?.length ?? 0} entries`)
      .then((x: NavEntry[]) => setEntries((x ?? []).filter(e => e.isDir || NAV_EXT.test(e.name))))
      .catch(() => setEntries([]));
  }, [dir]);
  const s = ts.s;
  const ff = ts.font ? {fontFamily: ts.font} : null;
  const atRoot = dir === root;
  const goUp = () => {
    if (atRoot) return;
    const p = dir.replace(/\/+$/, '');
    const parent = p.substring(0, p.lastIndexOf('/'));
    setDir(parent.length >= root.length ? parent : root);
  };
  const sorted = [...entries]
    .sort((a, b) => (a.isDir === b.isDir ? a.name.localeCompare(b.name) : a.isDir ? -1 : 1))
    .slice(0, 200);
  const rel = dir === root ? '/' : dir.slice(root.length) || '/';
  return (
    <ZoneFrame theme={theme} hs={ts.hs} font={ts.font} title={zoneTitle(zone.title, 'Files')}>
      <View style={[ui.searchRow, {paddingVertical: 6 * rowFactor()}]}>
        <TouchableOpacity onPress={goUp} style={[ui.miniBtn, {marginLeft: 0, opacity: atRoot ? 0.4 : 1}]}>
          <Text style={ui.miniBtnText}>⬆</Text>
        </TouchableOpacity>
        <Text style={[ui.searchPath, {fontSize: 11 * s, marginLeft: 8}, ff]} numberOfLines={1}>
          {rel}
        </Text>
      </View>
      {sorted.length === 0 && <Text style={ui.empty}>empty folder</Text>}
      {sorted.map((e, i) => (
        <TouchableOpacity key={i} style={[ui.searchRow, {paddingVertical: 6 * rowFactor()}]} onPress={() => (e.isDir ? setDir(e.path) : openFile(e.path, 0))}>
          <Text style={[ui.searchIcon, {fontSize: 15 * s}]}>{e.isDir ? '📁' : fileGlyph(e.path)}</Text>
          <Text style={[ui.searchName, {fontSize: 14 * s}, ff]} numberOfLines={1}>
            {e.name}
          </Text>
        </TouchableOpacity>
      ))}
    </ZoneFrame>
  );
}

// ---- Clips (snippets lassoed from notes → "Add to Dashboard") -------------
function ClipsZone({zone, theme, ts, nonce, columns}: {zone: Extract<Zone, {type: 'clips'}>; theme: Theme; ts: TScale; nonce?: number; columns?: number}) {
  const [clips, setClips] = useState<Clip[]>([]);
  const [editing, setEditing] = useState<Clip | null>(null);
  // e-ink: the newest clip's thumbnail can paint as a black smear on first
  // render (a partial e-ink paint of the just-shown <Image>); remounting the
  // images once, shortly after they load, forces a clean repaint — the same
  // thing a manual collapse/re-open does by hand.
  const [repaint, setRepaint] = useState(0);
  // Per-clip collapse (session-only) and the in-module interactive label filter:
  // a SET of selected labels combined with OR (empty = all; '__none__' matches
  // clips with no label).
  const [collapsedIds, setCollapsedIds] = useState<Set<string>>(() => new Set());
  const [activeLabels, setActiveLabels] = useState<Set<string>>(() => new Set());
  const repaintTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const reload = () =>
    timed('clips:load', listClips, cs => `${cs.length} clips`)
      .then(cs => {
        setClips(cs);
        // One clean image remount shortly after load (e-ink smear fix). Debounced:
        // rapid refreshes (e.g. several background-OCR completions) coalesce into a
        // single remount instead of stacking timeouts.
        if (repaintTimer.current) clearTimeout(repaintTimer.current);
        repaintTimer.current = setTimeout(() => setRepaint(r => r + 1), 450);
      })
      .catch(() => {});
  useEffect(() => {
    reload();
    const sub = DeviceEventEmitter.addListener('dashboard_refresh_all', reload);
    const sub2 = DeviceEventEmitter.addListener('dashboard_clips_changed', reload);
    return () => {
      sub.remove();
      sub2.remove();
      if (repaintTimer.current) clearTimeout(repaintTimer.current);
    };
  }, [nonce]);

  const folders = zone.folders ?? [];
  const labels = zone.labels ?? [];
  const filtered = clips.filter(
    c =>
      c.kind !== 'todo' && // to-dos live in their own block
      (!folders.length || folders.some(r => c.sourcePath === r || c.sourcePath.startsWith(r.endsWith('/') ? r : r + '/'))) &&
      (!labels.length || c.labels.some(l => labels.includes(l))),
  );
  // Sort (listClips already returns newest-first, so 'new' is the identity).
  const sort = zone.sort ?? 'new';
  const shown =
    sort === 'old'
      ? [...filtered].reverse()
      : sort === 'label'
      ? [...filtered].sort((a, b) => (a.labels[0] || '￿').localeCompare(b.labels[0] || '￿') || b.createdAt - a.createdAt)
      : sort === 'note'
      ? [...filtered].sort((a, b) => noteTitle(a.sourcePath).localeCompare(noteTitle(b.sourcePath)) || a.sourcePage - b.sourcePage)
      : filtered;

  const ff = ts.font ? {fontFamily: ts.font} : null;
  const size = zone.size ?? 'M';
  // "By document" sort switches to the grouped, stars-style list (a per-note
  // header, clips stacked beneath). Grid packs multiple per row ONLY in a
  // single-column, non-grouped dashboard; otherwise (2/3 columns, or grouped)
  // clips stack at FULL block width, height following each clip's aspect. Clips
  // never upscale past their original pixels (maxWidth on the image).
  const grouped = sort === 'note';
  const textMode = zone.textMode ?? 'hand'; // per-block: handwriting / OCR text / both
  const isGrid = (zone.display ?? 'grid') === 'grid' && (columns ?? 1) === 1 && !grouped;
  const perRow = isGrid ? {S: 3, M: 2, L: 1}[size] : 1;
  const cellW: any = perRow > 1 ? `${Math.floor(100 / perRow)}%` : '100%';

  // Interactive label filter: chips for every label present in THIS module's
  // clips (after the config filters), plus a grey "no label" chip. Tap to keep
  // only matching clips; tap again to clear.
  const presentLabels = [...new Set(shown.flatMap(c => c.labels))].sort((a, b) => a.localeCompare(b));
  const hasUnlabeled = shown.some(c => c.labels.length === 0);
  const visible =
    activeLabels.size === 0
      ? shown
      : shown.filter(c => (activeLabels.has('__none__') && c.labels.length === 0) || c.labels.some(l => activeLabels.has(l)));
  const toggleLabelFilter = (l: string) =>
    setActiveLabels(prev => {
      const next = new Set(prev);
      if (next.has(l)) next.delete(l);
      else next.add(l);
      return next;
    });
  const toggleCollapse = (id: string) =>
    setCollapsedIds(prev => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  const del = async (id: string) => {
    const ok = await NativeUIUtils.showRattaDialog('Delete this clip?', 'Cancel', 'Delete', false).catch(() => false);
    if (ok) {
      await deleteClip(id);
      reload();
    }
  };
  const toTodo = async (c: Clip) => {
    await setClipKind(c.id, 'todo'); // moves it to the To-do block
    reload();
  };
  const saveLabels = async (id: string, next: string[]) => {
    await setClipLabels(id, next);
    await reload();
    setEditing(e => (e && e.id === id ? {...e, labels: next} : e));
  };

  return (
    <ZoneFrame theme={theme} hs={ts.hs} font={ts.font} title={zoneTitle(zone.title, 'Clips')} meta={visible.length ? String(visible.length) : undefined}>
      {shown.length === 0 && <Text style={ui.empty}>No clips yet: lasso a note and tap “Dashboard Clip”.</Text>}
      {shown.length > 0 && visible.length === 0 && <Text style={ui.empty}>No clips match the label filter.</Text>}
      {(presentLabels.length > 0 || hasUnlabeled) && (
        <View style={{flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', marginBottom: 6}}>
          {presentLabels.map(l => {
            const on = activeLabels.has(l);
            return (
              <TouchableOpacity key={l} onPress={() => toggleLabelFilter(l)}>
                <Text style={[on ? ui.clipChipOn : ui.clipChip, ff]}>{on ? '✓ ' : ''}{l}</Text>
              </TouchableOpacity>
            );
          })}
          {hasUnlabeled && (
            <TouchableOpacity onPress={() => toggleLabelFilter('__none__')}>
              <Text style={[activeLabels.has('__none__') ? ui.clipNoLabelOn : ui.clipNoLabel, ff]}>{activeLabels.has('__none__') ? '✓ ' : ''}no label</Text>
            </TouchableOpacity>
          )}
        </View>
      )}
      {grouped ? (
        groupClipsByNote(visible).map(([file, cs]) => (
          <View key={file}>
            <Text style={[ui.noteHead, ts.head]}>📄 {noteTitle(file)}</Text>
            {cs.map(c => (
              <View key={c.id} style={{paddingVertical: 3 * rowFactor()}}>
                <ClipCard c={c} ff={ff} textMode={textMode} repaint={repaint} collapsed={collapsedIds.has(c.id)} onToggleCollapse={() => toggleCollapse(c.id)} onEdit={setEditing} onDelete={del} onBridge={toTodo} />
              </View>
            ))}
          </View>
        ))
      ) : (
        <View style={{flexDirection: 'row', flexWrap: 'wrap'}}>
          {visible.map(c => (
            <View key={c.id} style={{width: cellW, padding: 4}}>
              <ClipCard c={c} ff={ff} textMode={textMode} repaint={repaint} showNote collapsed={collapsedIds.has(c.id)} onToggleCollapse={() => toggleCollapse(c.id)} onEdit={setEditing} onDelete={del} onBridge={toTodo} />
            </View>
          ))}
        </View>
      )}
      {editing && <ClipLabelEditor clip={editing} font={ts.font} onSave={saveLabels} onClose={() => setEditing(null)} />}
    </ZoneFrame>
  );
}


/** To-do block: the captures filed as tasks. Same card as a clip (source header,
 *  content, paste, labels) plus a tick-box; "Open" is the working list and "Done"
 *  the archive, which is where finished tasks can be cleared. A to-do is never
 *  deleted automatically (see addClip's prune). */
function TodoZone({zone, theme, ts, nonce, columns}: {zone: Extract<Zone, {type: 'todo'}>; theme: Theme; ts: TScale; nonce?: number; columns?: number}) {
  const [clips, setClips] = useState<Clip[]>([]);
  const [editing, setEditing] = useState<Clip | null>(null);
  const [repaint, setRepaint] = useState(0);
  const [collapsedIds, setCollapsedIds] = useState<Set<string>>(() => new Set());
  const [activeLabels, setActiveLabels] = useState<Set<string>>(() => new Set());
  const [view, setView] = useState<'open' | 'done'>('open');
  const [scanning, setScanning] = useState<{done: number; total: number; num: number; note: string} | null>(null);
  const cancelScan = useRef(false);
  const repaintTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const reload = () =>
    timed('todo:load', listClips, cs => `${cs.length} clips`)
      .then(cs => {
        setClips(cs);
        if (repaintTimer.current) clearTimeout(repaintTimer.current);
        repaintTimer.current = setTimeout(() => setRepaint(r => r + 1), 450);
      })
      .catch(() => {});
  // Direction 2 (note → dashboard): pull hand-drawn checks into the dashboard.
  // MANUAL only — the hand-ink scan reads every stroke on the page, too costly to
  // run on every open. It is:
  //  - ADDITIVE: marks a to-do done when a check is detected, NEVER auto-unchecks.
  //  - NORMALISING: a hand check is replaced by our own ✓, so a later dashboard
  //    untick can erase it (otherwise the to-do would keep re-checking itself).
  //  - SCOPED: the "↻ Check ticked to-dos" button checks every open to-do, on any
  //    note; "Refresh all" only those of the note being viewed (cheap).
  // flushCurrentNote here is safe: it only runs on an explicit refresh, not on open.
  const [syncing, setSyncing] = useState(false);
  const syncFromNotes = async (allNotes: boolean) => {
    if (syncing) return;
    setSyncing(true);
    try {
      const cur = unwrap<string>(await PluginCommAPI.getCurrentFilePath().catch(() => '')) ?? '';
      if (!cur && !allNotes) return;
      const cs = await listClips();
      const todos = cs.filter(
        c => c.kind === 'todo' && typeof c.markNum === 'number' && !c.done && /\.note$/i.test(c.sourcePath) && (allNotes || c.sourcePath === cur),
      );
      if (!todos.length) return;
      if (cur && todos.some(c => c.sourcePath === cur)) await flushCurrentNote([]); // persist a just-drawn hand check first
      const curPage = cur ? unwrap<number>(await PluginCommAPI.getCurrentPageNum().catch(() => -1)) ?? -1 : -1;
      let changed = false;
      for (const c of todos) {
        const r = await normalizeTodoMark(c, cur, curPage);
        if (r.found && r.ticked) {
          await setClipDone(c.id, true);
          changed = true;
        }
      }
      if (changed) reload();
    } catch {
      /* best-effort */
    } finally {
      setSyncing(false);
    }
  };
  useEffect(() => {
    reload();
    const sub = DeviceEventEmitter.addListener('dashboard_refresh_all', () => {
      reload();
      syncFromNotes(false); // "Refresh all" includes the pull, for the note being viewed
    });
    const sub2 = DeviceEventEmitter.addListener('dashboard_clips_changed', reload);
    return () => {
      sub.remove();
      sub2.remove();
      if (repaintTimer.current) clearTimeout(repaintTimer.current);
    };
  }, [nonce]);

  const folders = zone.folders ?? [];
  const labels = zone.labels ?? [];
  const mine = clips.filter(
    c =>
      c.kind === 'todo' &&
      (!folders.length || folders.some(r => c.sourcePath === r || c.sourcePath.startsWith(r.endsWith('/') ? r : r + '/'))) &&
      (!labels.length || c.labels.some(l => labels.includes(l))),
  );
  const sort = zone.sort ?? 'new';
  const sorted =
    sort === 'old'
      ? [...mine].reverse()
      : sort === 'label'
      ? [...mine].sort((a, b) => (a.labels[0] || '￿').localeCompare(b.labels[0] || '￿') || b.createdAt - a.createdAt)
      : sort === 'note'
      ? [...mine].sort((a, b) => noteTitle(a.sourcePath).localeCompare(noteTitle(b.sourcePath)) || a.sourcePage - b.sourcePage)
      : mine;

  const ff = ts.font ? {fontFamily: ts.font} : null;
  const size = zone.size ?? 'M';
  const grouped = sort === 'note';
  const textMode = zone.textMode ?? 'hand';
  const isGrid = (zone.display ?? 'list') === 'grid' && (columns ?? 1) === 1 && !grouped;
  const perRow = isGrid ? {S: 3, M: 2, L: 1}[size] : 1;
  const cellW: any = perRow > 1 ? `${Math.floor(100 / perRow)}%` : '100%';

  const openCount = sorted.filter(c => !c.done).length;
  const doneCount = sorted.filter(c => c.done).length;
  const inView = sorted.filter(c => (view === 'done' ? c.done : !c.done));
  const presentLabels = [...new Set(inView.flatMap(c => c.labels))].sort((a, b) => a.localeCompare(b));
  const hasUnlabeled = inView.some(c => c.labels.length === 0);
  const visible =
    activeLabels.size === 0
      ? inView
      : inView.filter(c => (activeLabels.has('__none__') && c.labels.length === 0) || c.labels.some(l => activeLabels.has(l)));

  const toggleLabelFilter = (l: string) =>
    setActiveLabels(prev => {
      const next = new Set(prev);
      if (next.has(l)) next.delete(l);
      else next.add(l);
      return next;
    });
  const toggleCollapse = (id: string) =>
    setCollapsedIds(prev => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  // Deep-search recovery when a to-do's box has been cut to another page/note.
  // Escalates by consent (this note → last 5 opened → all), each step a native
  // dialog whose "Stop" cancels; the time each scan took is shown so we learn
  // what's reasonable.
  const recoverTodoMark = async (c: Clip, want: boolean) => {
    const num = c.markNum as number;
    // One scoped scan behind a cancelable progress dialog. On a hit it re-anchors
    // and ticks, then reports in a native dialog (Open note / OK) — not the easy-
    // to-miss footer toast. Returns 'found' | 'miss' | 'stopped'.
    const scan = async (paths: string[]): Promise<'found' | 'miss' | 'stopped'> => {
      cancelScan.current = false;
      setScanning({done: 0, total: 0, num, note: ''});
      const hit = await deepFindMark(c, paths, () => !cancelScan.current, (done, total, note) => setScanning({done, total, num, note: note ? noteTitle(note) : ''}));
      setScanning(null);
      if (cancelScan.current) return 'stopped';
      if (!hit) return 'miss';
      const pageId = await pageIdAt(hit.path, hit.page).catch(() => '');
      await reanchorClip(c.id, hit.path, hit.page, pageId);
      if (want) await drawCheckInBox(hit.path, hit.page, hit.box);
      else await eraseCheckInBox(hit.path, hit.page, hit.box);
      reload();
      const openIt = await NativeUIUtils.showRattaDialog(`Found #${num} on ${noteTitle(hit.path)} p.${hit.page + 1} (${hit.ms} ms) and ${want ? 'ticked' : 'unticked'} it.`, 'Open note', 'OK', true).catch(() => true);
      if (openIt === false) openFile(hit.path, hit.page + 1); // left button
      return 'found';
    };
    const go = await NativeUIUtils.showRattaDialog(`To-do #${num}: its box isn't on the expected page — it may have been cut elsewhere. Search this note to ${want ? 'tick' : 'untick'} it?`, 'Not now', 'Search note', false).catch(() => false);
    if (!go) return;
    if ((await scan([c.sourcePath])) !== 'miss') return;
    const all = await NativeUIUtils.showRattaDialog(`Not in this note. Search all your notes (most-recent first)? You can Stop anytime.`, 'Not now', 'Search all', false).catch(() => false);
    if (!all) return;
    // Most-recently-modified first, source note already tried → best odds of a
    // quick hit (recentModifiedFiles is mtime-desc).
    const paths = (await recentModifiedFiles(500).catch(() => [])).filter(p => /\.note$/i.test(p) && p !== c.sourcePath);
    if ((await scan(paths)) !== 'miss') return;
    // Terminal, rare: a plain toast avoids a two-identical-buttons native dialog.
    ToastAndroid.show(`Couldn't find #${num} on any note — its box may have been erased.`, ToastAndroid.LONG);
  };


  const toggleDone = async (c: Clip) => {
    const next = !c.done;
    await setClipDone(c.id, next);
    // Direction 1: mirror the tick on the source note — draw the check when
    // ticking here, erase it when un-ticking. Only a to-do that HAS a mark on the
    // note is expected to sync; if its mark can't be found (e.g. its box was
    // lasso-cut to another page), say so instead of desyncing silently.
    const okNote = next ? await writeTodoCheck(c) : await clearTodoCheck(c);
    reload();
    // A marked to-do whose box we can't find on its page was lasso-cut elsewhere.
    // Offer to hunt it down (to tick OR untick) instead of desyncing silently.
    if (typeof c.markNum === 'number' && !okNote) recoverTodoMark(c, next);
  };
  const toClip = async (c: Clip) => {
    await setClipKind(c.id, 'clip'); // moves it to the Clips block
    reload();
  };
  const del = async (id: string) => {
    const ok = await NativeUIUtils.showRattaDialog('Delete this to-do? (its #N marker on the note is removed)', 'Cancel', 'Delete', false).catch(() => false);
    if (!ok) return;
    const c = clips.find(x => x.id === id);
    if (c && typeof c.markNum === 'number') await untrackTodoMark(c).catch(() => {});
    await deleteClip(id);
    reload();
  };
  const clearDone = async () => {
    const ok = await NativeUIUtils.showRattaDialog(`Delete ${doneCount} finished to-do${doneCount > 1 ? 's' : ''}?`, 'Cancel', 'Delete', false).catch(() => false);
    if (!ok) return;
    for (const c of sorted.filter(x => x.done)) {
      if (typeof c.markNum === 'number') await untrackTodoMark(c).catch(() => {});
      await deleteClip(c.id);
    }
    reload();
  };
  const saveLabels = async (id: string, next: string[]) => {
    await setClipLabels(id, next);
    await reload();
    setEditing(e => (e && e.id === id ? {...e, labels: next} : e));
  };

  const card = (c: Clip, showNote?: boolean) => (
    <ClipCard
      c={c}
      ff={ff}
      textMode={textMode}
      repaint={repaint}
      showNote={showNote}
      collapsed={collapsedIds.has(c.id)}
      onToggleCollapse={() => toggleCollapse(c.id)}
      onEdit={setEditing}
      onDelete={del}
      onBridge={toClip}
      onToggleDone={toggleDone}
    />
  );

  return (
    <ZoneFrame theme={theme} hs={ts.hs} font={ts.font} title={zoneTitle(zone.title, 'To-do')} meta={openCount ? `${openCount} to do` : undefined}>
      {sorted.length === 0 && <Text style={ui.empty}>No to-dos yet: lasso something in a note and tap “Dashboard To-do”.</Text>}
      {sorted.length > 0 && (
        <View style={{flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', marginBottom: 4}}>
          {([['open', `Open${openCount ? ` (${openCount})` : ''}`], ['done', `Done${doneCount ? ` (${doneCount})` : ''}`]] as const).map(([v, label]) => (
            <TouchableOpacity key={v} onPress={() => setView(v)}>
              <Text style={[view === v ? ui.clipTabOn : ui.clipTab, ff]}>{label}</Text>
            </TouchableOpacity>
          ))}
          <View style={{flex: 1}} />
          <TouchableOpacity onPress={() => syncFromNotes(true)} disabled={syncing}>
            <Text style={[ui.clipClear, ff]}>{syncing ? '… checking' : '↻ Check ticked to-dos'}</Text>
          </TouchableOpacity>
          {view === 'done' && doneCount > 0 && (
            <TouchableOpacity onPress={clearDone} style={{marginLeft: 12}}>
              <Text style={[ui.clipClear, ff]}>🗑 Clear done ({doneCount})</Text>
            </TouchableOpacity>
          )}
        </View>
      )}
      {sorted.length > 0 && inView.length === 0 && <Text style={ui.empty}>{view === 'open' ? 'Nothing left to do. 🎉' : 'No finished to-dos yet.'}</Text>}
      {inView.length > 0 && visible.length === 0 && <Text style={ui.empty}>No to-dos match the label filter.</Text>}
      {(presentLabels.length > 0 || hasUnlabeled) && (
        <View style={{flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', marginBottom: 6}}>
          {presentLabels.map(l => {
            const on = activeLabels.has(l);
            return (
              <TouchableOpacity key={l} onPress={() => toggleLabelFilter(l)}>
                <Text style={[on ? ui.clipChipOn : ui.clipChip, ff]}>{on ? '✓ ' : ''}{l}</Text>
              </TouchableOpacity>
            );
          })}
          {hasUnlabeled && (
            <TouchableOpacity onPress={() => toggleLabelFilter('__none__')}>
              <Text style={[activeLabels.has('__none__') ? ui.clipNoLabelOn : ui.clipNoLabel, ff]}>{activeLabels.has('__none__') ? '✓ ' : ''}no label</Text>
            </TouchableOpacity>
          )}
        </View>
      )}
      {grouped ? (
        groupClipsByNote(visible).map(([file, cs]) => (
          <View key={file}>
            <Text style={[ui.noteHead, ts.head]}>📄 {noteTitle(file)}</Text>
            {cs.map(c => (
              <View key={c.id} style={{paddingVertical: 3 * rowFactor()}}>
                {card(c)}
              </View>
            ))}
          </View>
        ))
      ) : (
        <View style={{flexDirection: 'row', flexWrap: 'wrap'}}>
          {visible.map(c => (
            <View key={c.id} style={{width: cellW, padding: 4}}>
              {card(c, true)}
            </View>
          ))}
        </View>
      )}
      {editing && <ClipLabelEditor clip={editing} font={ts.font} onSave={saveLabels} onClose={() => setEditing(null)} />}
      {scanning && (
        <Modal transparent animationType="fade" visible onRequestClose={() => (cancelScan.current = true)}>
          <View style={{flex: 1, backgroundColor: '#00000066', alignItems: 'center', justifyContent: 'center'}}>
            <View style={{backgroundColor: '#ffffff', borderWidth: 1.5, borderColor: '#000000', borderRadius: 12, padding: 20, minWidth: 230, alignItems: 'center'}}>
              <Text style={[ui.itemText, ff, {fontWeight: '700', marginBottom: 6}]}>Searching for #{scanning.num}…</Text>
              {scanning.note ? <Text style={[ui.metaMono, ff, {marginBottom: 4}]} numberOfLines={1}>{scanning.note}</Text> : null}
              <Text style={[ui.metaMono, ff, {marginBottom: 14}]}>{scanning.done}/{scanning.total || '…'} pages</Text>
              <TouchableOpacity onPress={() => (cancelScan.current = true)} hitSlop={{top: 10, bottom: 10, left: 16, right: 16}}>
                <Text style={[ui.clipBtn, ff]}>■ Stop</Text>
              </TouchableOpacity>
            </View>
          </View>
        </Modal>
      )}
    </ZoneFrame>
  );
}

/** Group clips by their source note, ordered by note title (for the "by
 *  document" sort's stars-style grouped view). */
function groupClipsByNote(clips: Clip[]): [string, Clip[]][] {
  const m = new Map<string, Clip[]>();
  for (const c of clips) {
    const arr = m.get(c.sourcePath);
    if (arr) arr.push(c);
    else m.set(c.sourcePath, [c]);
  }
  return [...m.entries()].sort((a, b) => noteTitle(a[0]).localeCompare(noteTitle(b[0])));
}

/** One clip as a self-contained CARD: a header band (tap to collapse) carrying
 *  the source note/page + labels, and a collapsible body with the content
 *  (handwriting and/or OCR text) and the actions (Label / Paste / delete). The
 *  header stays visible when collapsed, so a long list reads as a compact index.
 *  In the grouped ("by document") view the note name lives in the group header,
 *  so `showNote` is omitted and only the page shows. */
function ClipCard({c, ff, textMode, repaint, showNote, collapsed, onToggleCollapse, onEdit, onDelete, onBridge, onToggleDone}: {c: Clip; ff: any; textMode: 'hand' | 'ocr' | 'both'; repaint: number; showNote?: boolean; collapsed: boolean; onToggleCollapse: () => void; onEdit: (c: Clip) => void; onDelete: (id: string) => void; onBridge: (c: Clip) => void; onToggleDone?: (c: Clip) => void}) {
  // Per-block display: 'hand' = image; 'ocr' = text (image fallback when no
  // text yet); 'both' = image + text. Paste follows the same preference.
  const hasText = !!(c.text && c.text.trim());
  const hasImage = !!(c.png && c.png.trim()); // text-only clips (e.g. selected PDF text) have no thumbnail
  const wantsText = textMode === 'ocr' || textMode === 'both';
  const showText = (wantsText && hasText) || (!hasImage && hasText);
  const showImage = hasImage && (textMode === 'hand' || textMode === 'both' || (textMode === 'ocr' && !hasText));
  const preferText = showText || !hasImage; // no image → always paste as a text box
  const struck = onToggleDone && c.done ? ui.clipDoneText : null;
  const runPaste = async (pref: boolean) => {
    if (clipOpening) return; // same guard as open: both end by leaving the plugin
    clipOpening = true;
    try {
      await pasteClip(c, pref);
    } finally {
      setTimeout(() => {
        clipOpening = false;
      }, 1200);
    }
  };
  const openSource = async () => {
    if (clipOpening) return; // guard: resolve is async (may scan notes) — ignore repeat taps
    clipOpening = true;
    try {
      const t = await resolveClipTarget(c.sourcePath, c.sourcePageId, c.sourcePage);
      if (t.moved) await updateClipSource(c.id, t.path, t.page).catch(() => {});
      openFileAtPage(t.path, t.page); // leaves the plugin on success
    } finally {
      setTimeout(() => {
        clipOpening = false;
      }, 1200);
    }
  };
  return (
    <View style={ui.clipCard}>
      {/* Header: source note/page + labels; tap toggles the body. */}
      <TouchableOpacity style={ui.clipCardHead} activeOpacity={0.7} onPress={onToggleCollapse}>
        {onToggleDone && (
          // Ticking the box must not also collapse the card.
          <TouchableOpacity
            onPress={e => {
              e.stopPropagation();
              onToggleDone(c);
            }}
            hitSlop={{top: 10, bottom: 10, left: 10, right: 6}}>
            <View style={c.done ? ui.clipCheckOn : ui.clipCheck}>{c.done ? <Text style={ui.clipCheckMark}>✓</Text> : null}</View>
          </TouchableOpacity>
        )}
        <View style={{flex: 1, flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center'}}>
          <Text style={[ui.metaMono, ff, struck, {marginRight: 6}]} numberOfLines={1}>
            {showNote ? noteTitle(c.sourcePath) + (c.sourcePage >= 0 ? ` · p.${c.sourcePage + 1}` : '') : c.sourcePage >= 0 ? `p.${c.sourcePage + 1}` : ''}
          </Text>
          {typeof c.markNum === 'number' && (
            // The on-note marker id, shown discreetly so the note<->dashboard link is legible.
            <Text style={[ui.metaMono, ff, {marginRight: 6, color: '#9a9a9a'}]}>#{c.markNum}</Text>
          )}
          {c.labels.map(l => (
            <Text key={l} style={[ui.clipChip, ff]}>{l}</Text>
          ))}
          <TouchableOpacity
            onPress={e => {
              e.stopPropagation(); // editing labels must not collapse the card
              onEdit(c);
            }}
            hitSlop={{top: 10, bottom: 10, left: 8, right: 8}}>
            <Text style={[ui.clipChipAdd, ff]}>🏷 +</Text>
          </TouchableOpacity>
        </View>
        <Text style={ui.clipChevron}>{collapsed ? '▸' : '▾'}</Text>
      </TouchableOpacity>

      {!collapsed && (
        <View style={ui.clipCardBody}>
          {/* Content: tap → the source page (follows the clip's PAGEID across
              reorder AND a move to another note; self-heals the stored source). */}
          <TouchableOpacity onPress={openSource} activeOpacity={0.7}>
            {showImage && (
              <View style={{position: 'relative'}}>
                <Image
                  key={'clipimg-' + repaint}
                  source={{uri: 'file://' + c.png}}
                  style={{width: '100%', maxWidth: c.w || 480, aspectRatio: c.w && c.h ? c.w / c.h : 1.6, borderWidth: 1, borderColor: '#000000', borderRadius: 6, backgroundColor: '#ffffff'}}
                  resizeMode="contain"
                />
                {/* Handwriting can't be "line-through", so a done to-do gets a
                    drawn diagonal instead — the same signal as the struck text. */}
                {struck && <View pointerEvents="none" style={ui.clipStrikeBar} />}
              </View>
            )}
            {showText && (
              <View style={[ui.clipTextBox, showImage ? {marginTop: 4} : null]}>
                <Text style={[ui.clipText, ff, struck]} numberOfLines={6}>
                  {c.text}
                </Text>
              </View>
            )}
          </TouchableOpacity>
          {/* Actions: Label / Paste on the left, delete ✕ pushed to the far right. */}
          <View style={{flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', marginTop: 6}}>
            {textMode === 'both' && hasText && hasImage ? (
              // 'both' shows image + text, so offer BOTH paste targets explicitly.
              // Only when there IS an image: a text-only clip (e.g. PDF selection)
              // must not offer "Paste Ink", which would always fail.
              <>
                <TouchableOpacity onPress={() => runPaste(false)} hitSlop={{top: 10, bottom: 10, left: 8, right: 8}}>
                  <Text style={[ui.clipBtn, ff]}>📋 Paste Ink</Text>
                </TouchableOpacity>
                <TouchableOpacity onPress={() => runPaste(true)} hitSlop={{top: 10, bottom: 10, left: 8, right: 8}}>
                  <Text style={[ui.clipBtn, ff]}>📋 Paste Text</Text>
                </TouchableOpacity>
              </>
            ) : (
              <TouchableOpacity onPress={() => runPaste(preferText)} hitSlop={{top: 10, bottom: 10, left: 8, right: 8}}>
                <Text style={[ui.clipBtn, ff]}>📋 Paste</Text>
              </TouchableOpacity>
            )}
            <TouchableOpacity onPress={() => onBridge(c)} hitSlop={{top: 10, bottom: 10, left: 8, right: 8}}>
              <Text style={[ui.clipBtn, ff]}>{c.kind === 'todo' ? '→ Clip' : '→ To-do'}</Text>
            </TouchableOpacity>
            <View style={{flex: 1}} />
            <TouchableOpacity onPress={() => onDelete(c.id)} hitSlop={{top: 10, bottom: 10, left: 12, right: 8}} style={{paddingLeft: 14}}>
              <Text style={ui.clipDel}>🗑</Text>
            </TouchableOpacity>
          </View>
        </View>
      )}
    </View>
  );
}

/** Deliberate label editor (SSN-style): toggle from the global label set so labels
 *  stay consistent across clips, plus a field to create a new one. A modal, so a
 *  tap can't silently drop a label off the card. */
function ClipLabelEditor({clip, font, onSave, onClose}: {clip: Clip; font?: string; onSave: (id: string, next: string[]) => void; onClose: () => void}) {
  const [all, setAll] = useState<string[]>([]);
  const [draft, setDraft] = useState('');
  useEffect(() => {
    allClipLabels().then(setAll).catch(() => {});
  }, []);
  const ff = font ? {fontFamily: font} : null;
  const sel = new Set(clip.labels);
  const toggle = (l: string) => onSave(clip.id, sel.has(l) ? clip.labels.filter(x => x !== l) : [...clip.labels, l]);
  const add = () => {
    const l = draft.trim();
    if (!l) return;
    if (!sel.has(l)) onSave(clip.id, [...clip.labels, l]);
    if (!all.includes(l)) setAll(a => [...a, l].sort((x, y) => x.localeCompare(y)));
    setDraft('');
  };
  // Union of the global set and this clip's own labels, so nothing is missing.
  const options = [...new Set([...all, ...clip.labels])].sort((a, b) => a.localeCompare(b));
  return (
    <Modal transparent animationType="fade" visible onRequestClose={onClose}>
      <TouchableOpacity style={ui.modalScrim} activeOpacity={1} onPress={onClose}>
        <TouchableOpacity activeOpacity={1} style={ui.modalCard}>
          <Text style={[ui.modalTitle, ff]}>Labels</Text>
          <View style={{flexDirection: 'row', flexWrap: 'wrap', marginBottom: 8}}>
            {options.length === 0 && <Text style={[ui.empty, ff]}>No labels yet: add one below.</Text>}
            {options.map(l => (
              <TouchableOpacity key={l} onPress={() => toggle(l)}>
                <Text style={[sel.has(l) ? ui.clipChipOn : ui.clipChip, ff]}>{sel.has(l) ? '✓ ' : ''}{l}</Text>
              </TouchableOpacity>
            ))}
          </View>
          <View style={{flexDirection: 'row', alignItems: 'center'}}>
            <TextInput
              style={[ui.clipInput, ff, {flex: 1, marginTop: 0}]}
              value={draft}
              onChangeText={setDraft}
              autoCapitalize="none"
              placeholder="new label"
              placeholderTextColor="#9a9a9a"
              returnKeyType="done"
              onSubmitEditing={add}
            />
            <TouchableOpacity onPress={add}>
              <Text style={[ui.clipAdd, ff, {marginLeft: 10, marginRight: 4}]}>Add</Text>
            </TouchableOpacity>
          </View>
          <TouchableOpacity onPress={onClose} style={{alignSelf: 'flex-end', marginTop: 12}}>
            <Text style={[ui.clipAdd, ff]}>Done</Text>
          </TouchableOpacity>
        </TouchableOpacity>
      </TouchableOpacity>
    </Modal>
  );
}

// ---- Recent (reads the device's own recently-opened list) -----------------
function RecentZone({zone, theme, ts, nonce}: {zone: Extract<Zone, {type: 'recent'}>; theme: Theme; ts: TScale; nonce?: number}) {
  const [paths, setPaths] = useState<string[] | null>(null);
  const show = zone.show ?? 'all';
  useEffect(() => {
    timed(`recent:load:${show}`, () => readRecentFor(show), v => `${v.length} files`).then(setPaths);
    // re-read every time the dashboard is re-entered (nonce changes)
  }, [nonce, show]);
  useEffect(() => {
    const sub = DeviceEventEmitter.addListener('dashboard_refresh_all', () => readRecentFor(show).then(setPaths));
    return () => sub.remove();
  }, [show]);
  const items = (paths ?? []).slice(0, zone.count ?? RECENT_DEFAULT); // normalize() clamps count
  const display = zone.display ?? 'list';
  return (
    <ZoneFrame theme={theme} hs={ts.hs} font={ts.font} title={zoneTitle(zone.title, 'Recent')}>
      {paths === null && <Text style={ui.empty}>loading…</Text>}
      {paths && items.length === 0 && (
        <Text style={ui.empty}>{show === 'notes' ? 'No recent notes.' : show === 'docs' ? 'No recent documents.' : 'No recent files.'}</Text>
      )}
      <View style={display === 'list' ? undefined : ui.itemsWrap}>
        {items.map((p, i) => (
          <TouchableOpacity key={i} style={display === 'grid' ? ui.gridCell : undefined} onPress={() => openFile(p, 0)}>
            <Text style={[display === 'inline' ? ui.appTile : ui.listItem, ts.item]}>
              {fileGlyph(p)} {noteTitle(p)}
            </Text>
          </TouchableOpacity>
        ))}
      </View>
    </ZoneFrame>
  );
}

/** Themed shell around a zone's body. */
/** Section title: undefined -> the type's default label; '' -> no title (user cleared it). */
const zoneTitle = (t: string | undefined, fallback: string): string => (t === undefined ? fallback : t);

/** Table of contents of the CURRENTLY-OPEN note: its Supernote "Title" headings,
 *  OCR'd (see notetoc.ts). Tap a heading to jump to its page. Shows a friendly
 *  message when the dashboard is over a PDF/EPUB or nothing (no titles there). */
function TocZone({zone, theme, ts, nonce}: {zone: Extract<Zone, {type: 'toc'}>; theme: Theme; ts: TScale; nonce?: number}) {
  const [data, setData] = useState<{path: string; readable: boolean; titles: TocEntry[]} | null>(null);
  const tocTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const load = () => {
    (async () => {
      let p = '';
      try {
        p = unwrap<string>(await PluginCommAPI.getCurrentFilePath()) ?? '';
      } catch {
        /* no current file */
      }
      // 1) Paint the last known outline INSTANTLY from cache (no footer read, no
      //    OCR), so the block never blocks the open. Keep the current one if it's
      //    the same note; else show the cache (or blank on a first-ever open).
      const cached = await cachedToc(p);
      setData(cur => (cur && cur.path === p ? cur : cached ? {path: p, readable: true, titles: cached} : null));
      // 2) Refresh AFTER the other zones have loaded (deferred), and only re-OCR
      //    the pages whose block length actually changed.
      if (tocTimer.current) clearTimeout(tocTimer.current);
      tocTimer.current = setTimeout(async () => {
        setData({path: p, ...(await timed('toc:read', () => readNoteToc(p)))});
      }, 1200);
    })();
  };
  useEffect(() => {
    load();
    return () => {
      if (tocTimer.current) clearTimeout(tocTimer.current);
    };
  }, [nonce]);
  useEffect(() => {
    const sub = DeviceEventEmitter.addListener('dashboard_refresh_all', async () => {
      // Manual refresh: persist the editor's unsaved edits first, or a heading
      // just written on the page underneath wouldn't be in the file we read.
      await flushCurrentNote([]);
      load();
    });
    return () => sub.remove();
  }, []);

  const s = ts.s;
  // Title.style (1..4) is a VISUAL style, not a strict level; the user maps each
  // style to an indent level via titleLevels (index = style-1).
  // normalizeZone guarantees titleLevels is a length-4 array of 1..4.
  const levels = zone.titleLevels ?? [1, 2, 3, 4];
  const depthOf = (style: number) => (zone.indentByStyle ? levels[Math.min(3, Math.max(1, style || 1) - 1)] - 1 : 0);
  // Header shows WHICH note this outline is for. Append the current note's name
  // to the block title (': Name'); when the title is blank, show just the name.
  const note = data?.readable && data.path ? noteTitle(data.path) : '';
  const base = zoneTitle(zone.title, 'Contents');
  const heading = note ? (base ? `${base}: ${note}` : note) : base;
  return (
    <ZoneFrame theme={theme} hs={ts.hs} font={ts.font} title={heading}>
      {data === null && <Text style={ui.empty}>reading titles…</Text>}
      {data && !data.readable && <Text style={ui.empty}>Open a note to see its outline.</Text>}
      {data && data.readable && data.titles.length === 0 && <Text style={ui.empty}>No titles in this note.</Text>}
      {data &&
        data.readable &&
        data.titles.map((t, i) => (
          <View key={i} style={{marginLeft: depthOf(t.style) * 14}}>
            <SearchRow icon="·" label={t.text} sub={`p.${t.page}`} onPress={() => data?.path && openFile(data.path, t.page)} s={s} font={ts.font} />
          </View>
        ))}
    </ZoneFrame>
  );
}

// ---- Relay tasks (read-only feed written by the Relay macOS app) -----------
const BUCKET_ORDER: DueBucket[] = ['overdue', 'today', 'tomorrow', 'week', 'later', 'none'];
const RELAY_DONE_MAX = 50; // the Done tab shows the most recently finished ones

/** The user's Supernote to-dos as exported by Relay to MyStyle/Plugins/Relay/
 *  relay-tasks.json (see relay.ts). Read-only: tap a task to open its source
 *  note on the right page. Open tab grouped by due date or by list; Done tab
 *  shows the latest finished ones. */
function RelayZone({zone, theme, ts, nonce}: {zone: Extract<Zone, {type: 'relay'}>; theme: Theme; ts: TScale; nonce?: number}) {
  const [st, setSt] = useState<RelayState | null>(null);
  const [view, setView] = useState<'open' | 'done'>('open');
  const [busy, setBusy] = useState(false);
  const fold = useNoteFold('relay', false); // groups start expanded; folds are remembered
  const load = async () => {
    setBusy(true);
    try {
      // Logs status + count only, never task text (debug-log privacy rule).
      setSt(await timed('relay:load', loadRelay, x => `${x.status} ${x.feed?.tasks.length ?? 0}`));
    } catch {
      /* keep what's shown */
    } finally {
      setBusy(false);
    }
  };
  useEffect(() => {
    load();
  }, [nonce]);
  useEffect(() => {
    const sub = DeviceEventEmitter.addListener('dashboard_refresh_all', () => load());
    return () => sub.remove();
  }, []);

  const s = ts.s;
  const ff = ts.font ? {fontFamily: ts.font} : null;
  const feed = st?.feed ?? null;
  const tasks = feed?.tasks ?? [];
  const open = tasks.filter(t => !t.done);
  const done = tasks
    .filter(t => t.done)
    .sort((a, b) => (b.completedAt ?? '').localeCompare(a.completedAt ?? ''))
    .slice(0, RELAY_DONE_MAX);
  const now = new Date();

  const openNote = async (t: RelayTask) => {
    if (!t.note) return;
    let exists = true;
    try {
      exists = (await DashboardNative?.fileExists?.(t.note.path)) !== false;
    } catch {
      /* can't tell: try to open anyway */
    }
    if (!exists) {
      ToastAndroid.show(`“${t.note.name}” was moved or deleted since Relay's last export.`, ToastAndroid.LONG);
      return;
    }
    openFile(t.note.path, t.note.page); // the spec's page is 1-based, like openFile's
  };

  const row = (t: RelayTask, showList: boolean) => {
    const b = dueBucket(t.due, now);
    const bits: string[] = [];
    if (t.due && !t.done) bits.push((b === 'overdue' ? '⚠ ' : '') + dueLabel(t.due, now));
    if (t.reminder && !t.done) bits.push('🔔');
    if (showList && t.list) bits.push(t.list);
    if (t.note) bits.push(`📝 ${t.note.name} p.${t.note.page}`);
    return (
      <TouchableOpacity key={t.id} onPress={() => openNote(t)} disabled={!t.note} activeOpacity={0.6} style={{flexDirection: 'row', paddingVertical: 5 * rowFactor()}}>
        <Text style={{width: 22, fontSize: 15 * s, color: '#000000'}}>{t.done ? '☑' : '☐'}</Text>
        <View style={{flex: 1}}>
          <Text
            style={[
              {fontSize: 14 * s, color: t.done ? '#777777' : '#000000', fontWeight: t.important || b === 'overdue' ? '700' : '400'},
              t.done ? {textDecorationLine: 'line-through'} : null,
              ff,
            ]}>
            {t.important ? '❗ ' : ''}
            {t.title}
          </Text>
          {zone.showDetail && !!t.detail && <Text style={[{fontSize: 12 * s, color: '#555555'}, ff]}>{t.detail}</Text>}
          {bits.length > 0 && (
            <Text style={[{fontSize: 11 * s, color: '#666666'}, ff]} numberOfLines={1}>
              {bits.join('  ·  ')}
            </Text>
          )}
        </View>
      </TouchableOpacity>
    );
  };
  // A group (list or due bucket): tap its header to fold / unfold it.
  const group = (key: string, label: string, items: RelayTask[], showList: boolean) => {
    if (!items.length) return [];
    const folded = fold.isFolded(key);
    return [
      <TouchableOpacity key={'h:' + key} onPress={() => fold.toggle(key)} activeOpacity={0.6} style={{flexDirection: 'row', alignItems: 'center', marginTop: 6, paddingVertical: 2}}>
        <Text style={[{flex: 1, fontSize: 11 * s, fontWeight: '700', color: '#000000'}, ff]} numberOfLines={1}>
          {label.toUpperCase()} ({items.length})
        </Text>
        <Text style={{fontSize: 13 * s, color: '#000000', marginLeft: 6}}>{folded ? '▸' : '▾'}</Text>
      </TouchableOpacity>,
      ...(folded ? [] : items.map(t => row(t, showList))),
    ];
  };

  const openBody = () => {
    if (zone.groupBy === 'list') {
      const lists = [...(feed?.lists ?? [])].sort((a, b) => a.order - b.order);
      const known = new Set(lists.map(l => l.id));
      // A task whose list isn't in lists[] still shows, under its own list name.
      const extra = [...new Set(open.filter(t => !known.has(t.listId)).map(t => t.listId))].map(id => ({
        id,
        name: open.find(t => t.listId === id)?.list || id,
        order: 1e9,
      }));
      // Relay already sorts tasks by due, then title.
      return [...lists, ...extra].flatMap(l => group('list:' + l.id, l.name, open.filter(t => t.listId === l.id), false));
    }
    return BUCKET_ORDER.flatMap(bk => group('due:' + bk, BUCKET_LABELS[bk], open.filter(t => dueBucket(t.due, now) === bk), true));
  };

  const age = feed ? ageLabel(feed.generatedAt) : '';
  // Three clocks, so "it doesn't refresh" can be told apart: when Relay wrote the
  // feed (generatedAt), when sync delivered the file here (its mtime), and when
  // this block last read it (every open, Refresh all, ↻).
  const synced = st?.fileMtime ? ageLabel(new Date(st.fileMtime).toISOString()) : '';
  const hhmm = (d: Date) => `${d.getHours()}:${String(d.getMinutes()).padStart(2, '0')}`;
  const checked = st?.checkedAt ? hhmm(new Date(st.checkedAt)) : '';
  return (
    <ZoneFrame
      theme={theme}
      hs={ts.hs}
      font={ts.font}
      title={zoneTitle(zone.title, 'Relay tasks')}
      meta={open.length ? `${open.length} to do` : undefined}
      onRefresh={load}
      refreshing={busy}>
      {st === null && <Text style={ui.empty}>reading Relay tasks…</Text>}
      {st?.status === 'missing' && (
        <Text style={ui.empty}>
          No Relay file yet. This block shows the to-dos exported by the Relay app (macOS) to MyStyle/Plugins/Relay/relay-tasks.json. Turn on that
          export in Relay, tick MyStyle in the Supernote's sync folders, then sync and tap ↻.
        </Text>
      )}
      {st?.status === 'unreadable' && <Text style={ui.empty}>The Relay file can't be read (incomplete sync?). Sync again, then tap ↻.</Text>}
      {st?.status === 'too-new' && <Text style={ui.empty}>This Relay file uses a newer format (v{st.version}): please update SuperDashboard.</Text>}
      {feed && (
        <>
          <Text style={[{fontSize: 11 * s, color: '#666666', marginBottom: 4}, ff]}>
            {st?.status === 'stale-copy'
              ? `Relay file unavailable right now: showing the copy from ${age}.`
              : `Updated by Relay ${age}${synced ? `, synced to this Supernote ${synced}` : ''}.`}
            {checked ? ` Checked at ${checked}.` : ''}
          </Text>
          <View style={{flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', marginBottom: 2}}>
            {([['open', `Open${open.length ? ` (${open.length})` : ''}`], ['done', 'Done']] as const).map(([v, label]) => (
              <TouchableOpacity key={v} onPress={() => setView(v)}>
                <Text style={[view === v ? ui.clipTabOn : ui.clipTab, ff]}>{label}</Text>
              </TouchableOpacity>
            ))}
          </View>
          {view === 'open' && (open.length ? openBody() : <Text style={ui.empty}>Nothing left to do. 🎉</Text>)}
          {view === 'done' && (done.length ? done.map(t => row(t, true)) : <Text style={ui.empty}>No finished tasks.</Text>)}
        </>
      )}
    </ZoneFrame>
  );
}

/** Per-zone chrome (collapse state + toggle + type icon), supplied by ZoneView so
 *  ZoneFrame doesn't need every zone component to thread these props. */
const ZoneChromeContext = React.createContext<{collapsed?: boolean; onToggle?: () => void; icon?: string}>({});

/** Per-theme style pieces so one render path covers all designs; cleanly
 *  supports the collapse arrow + type icon on every one. */
function frameSpec(theme: Theme, hs: number, tf: any): {frame: any; header: any; label: any; body: any; meta: any; line: string} {
  const H = {flexDirection: 'row' as const, justifyContent: 'space-between' as const, alignItems: 'center' as const};
  switch (theme) {
    case 'boxed':
      return {frame: ui.boxFrame, header: ui.boxCap, label: [ui.boxCapText, {fontSize: 13 * hs}, tf], body: ui.boxBody, meta: ui.boxCapMeta, line: '#ffffff'};
    case 'ledger':
      return {frame: ui.ledgerZone, header: ui.ledgerHead, label: [ui.ledgerLabel, {fontSize: 11 * hs}, tf], body: null, meta: ui.metaMono, line: '#000000'};
    case 'grid':
    case 'gridgray': {
      const line = theme === 'gridgray' ? '#888888' : '#000000';
      return {
        frame: {borderWidth: StyleSheet.hairlineWidth, borderColor: line, borderRadius: 3, marginBottom: 8},
        header: {...H, borderBottomWidth: StyleSheet.hairlineWidth, borderColor: line, paddingVertical: 4, paddingHorizontal: 8},
        label: [{fontSize: 12 * hs, fontWeight: '700' as const, color: line}, tf],
        body: {paddingVertical: 6, paddingHorizontal: 8},
        meta: [ui.metaMono, {color: line}],
        line,
      };
    }
    case 'compact':
      return {frame: ui.cmpZone, header: ui.cmpHead, label: [ui.cmpLabel, {fontSize: 12 * hs}, tf], body: null, meta: ui.metaMono, line: '#000000'};
    case 'card':
      return {frame: ui.cardZone, header: ui.cardHead, label: [ui.cardLabel, {fontSize: 13 * hs}, tf], body: null, meta: ui.metaMono, line: '#000000'};
    case 'minimal':
      return {frame: ui.minZone, header: ui.minHead, label: [ui.minLabel, {fontSize: 12 * hs}, tf], body: null, meta: ui.metaMono, line: '#999999'};
    case 'underline':
      return {frame: ui.undZone, header: ui.undHead, label: [ui.undLabel, {fontSize: 14 * hs}, tf], body: null, meta: ui.metaMono, line: '#000000'};
    default: // airy
      return {frame: ui.airyZone, header: {...H, alignItems: 'baseline' as const, marginBottom: 5}, label: [ui.airyLabel, {fontSize: 12 * hs}, tf], body: null, meta: ui.metaMono, line: '#666666'};
  }
}

function ZoneFrame({
  theme,
  title,
  hs,
  font,
  meta,
  onRefresh,
  refreshing,
  children,
}: {
  theme: Theme;
  title: string;
  hs: number;
  font?: string;
  meta?: React.ReactNode;
  /** When set, a ↻ button appears in the header (left of the collapse arrow). */
  onRefresh?: () => void;
  refreshing?: boolean;
  children: React.ReactNode;
}) {
  const chrome = useContext(ZoneChromeContext);
  const tf = font ? {fontFamily: font} : null;
  const shownTitle = (chrome.icon ? chrome.icon + ' ' : '') + title;
  const collapsible = !!chrome.onToggle;
  const collapsed = !!chrome.collapsed;
  // An empty-title block still hides its header when expanded (the cleared-title
  // feature); a collapsed one always shows a header so it can be re-opened. A
  // refresh button also forces a header (nowhere else to put it).
  const hasHead = shownTitle.trim() !== '' || !!meta || collapsed || !!onRefresh;
  const sp = frameSpec(theme, hs, tf);
  const HeaderTag: any = collapsible ? TouchableOpacity : View;
  const r = cornerRadius(); // the user's corner radius, if set (Look → Corners)
  const gap = blockGap(); // the user's space between blocks, if set (Look → Spacing)
  // Look → Spacing → inside blocks: around the content of a framed design (on the
  // card, whose frame pads its title too, the frame's own padding); above and
  // below it on the frameless ones, so it doesn't step in from the title.
  const inner = innerPad();
  const framed = theme === 'boxed' || theme === 'grid' || theme === 'gridgray' || theme === 'card';
  const body = inner === undefined ? sp.body : theme === 'card' ? null : framed ? {padding: inner} : {paddingVertical: inner};
  return (
    <View
      style={[
        weighLines(sp.frame),
        r === undefined ? null : {borderRadius: r},
        gap === undefined ? null : {marginTop: 0, marginBottom: gap},
        inner !== undefined && theme === 'card' ? {padding: inner} : null,
      ]}>
      {hasHead && (
        <HeaderTag style={weighLines(sp.header)} {...(collapsible ? {onPress: chrome.onToggle, activeOpacity: 0.6} : {})}>
          <Text style={[sp.label, titleLook()]} numberOfLines={1}>
            {shownTitle}
          </Text>
          <View style={{flexDirection: 'row', alignItems: 'center'}}>
            {meta ? <Text style={sp.meta}>{meta}</Text> : null}
            {onRefresh ? (
              // Its own touch target so tapping ↻ refreshes without toggling collapse.
              <TouchableOpacity onPress={onRefresh} disabled={refreshing} hitSlop={{top: 8, bottom: 8, left: 8, right: 8}}>
                <Text style={{fontSize: 15 * hs, color: refreshing ? '#999999' : sp.line, marginLeft: 10}}>{refreshing ? '⏳' : '↻'}</Text>
              </TouchableOpacity>
            ) : null}
            {collapsible ? <Text style={{fontSize: 13 * hs, color: sp.line, marginLeft: 8}}>{collapsed ? '▸' : '▾'}</Text> : null}
          </View>
        </HeaderTag>
      )}
      {!collapsed && <View style={body ?? undefined}>{children}</View>}
    </View>
  );
}

// ---- Shortcuts ------------------------------------------------------------
function ShortcutsZone({zone, theme, ts}: {zone: Extract<Zone, {type: 'shortcuts'}>; theme: Theme; ts: TScale}) {
  const display = zone.display ?? 'list';
  const open = (it: any) => {
    if (it.kind === 'folder') openFolder(it.path);
    else openFile(it.path, it.kind === 'note-page' ? it.page : 0);
  };
  const glyph = (it: any) => (it.kind === 'folder' ? '📁' : fileGlyph(it.path));
  const label = (it: any) => `${it.label}${it.kind === 'note-page' ? ` (p.${it.page})` : ''}`;
  return (
    <ZoneFrame theme={theme} hs={ts.hs} font={ts.font} title={zoneTitle(zone.title, 'Shortcuts')}>
      {zone.items.length === 0 && <Text style={ui.empty}>(no shortcut configured)</Text>}
      <View style={display === 'list' ? undefined : ui.itemsWrap}>
        {zone.items.map((it, i) => (
          <TouchableOpacity
            key={i}
            style={display === 'grid' ? ui.gridCell : undefined}
            onPress={() => open(it)}>
            <Text style={[display === 'inline' ? ui.appTile : ui.listItem, ts.item]}>
              {glyph(it)} {label(it)}
            </Text>
          </TouchableOpacity>
        ))}
      </View>
    </ZoneFrame>
  );
}

/** A clipped horizontal strip of the page PNG showing one star's handwritten line. */
function LineStrip({img}: {img: LineImg}) {
  const [w, setW] = useState(0);
  const dispH = img.aspect > 0 ? w / img.aspect : w * 1.333; // page shown at full width
  const stripH = img.hFrac * dispH;
  return (
    <View
      onLayout={e => setW(e.nativeEvent.layout.width)}
      style={{width: '100%', height: Math.round(stripH), overflow: 'hidden', backgroundColor: '#ffffff'}}>
      {w > 0 && (
        <Image
          source={{uri: 'file://' + img.png}}
          style={{width: w, height: dispH, marginTop: -img.yFrac * dispH}}
          resizeMode="stretch"
        />
      )}
    </View>
  );
}

/**
 * Shared scan lifecycle for the Stars/Keywords zones: busy/progress state, a
 * manual refresh, auto-scan re-evaluated on each dashboard (re)entry (nonce);
 * so autoOnOpen / staleness re-check works even when the view stays mounted and
 * the refresh closure stays current; and the global refresh-all listener.
 */
function useZoneScan(
  cachedAt: number | undefined,
  scan: ScanSettings,
  nonce: number | undefined,
  doScan: (setProgress: (p: string) => void, manual: boolean) => Promise<void>,
  label = 'scan',
) {
  const [, force] = useState(0);
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState('');

  // `manual` = a user-triggered refresh (button / Refresh all), which also
  // flushes the open note so its current-page edits are scanned. Auto-scan on
  // open never flushes (flushing there foregrounded the editor: the reverted
  // v0.20.2 regression).
  // `forget`: this block's own ↻ re-lists the device; "Refresh all" already did
  // it once for every block (App.tsx), so it passes false (no double walk).
  const refresh = async (manual = false, forget = manual) => {
    if (forget) forgetListings();
    setBusy(true);
    setProgress('scan…');
    // Errors are swallowed inside the scanners; timed() only measures here.
    await timed(`scan:${label}${manual ? ' (manual)' : ' (auto)'}`, () => doScan(setProgress, manual)).catch(() => {});
    setBusy(false);
    setProgress('');
    force(x => x + 1);
  };
  useEffect(() => {
    const auto = shouldAutoScan(cachedAt, scan.autoRefreshHours, scan.autoOnOpen);
    if (!busy && auto) refresh(false);
    const sub = DeviceEventEmitter.addListener('dashboard_refresh_all', () => refresh(true, false));
    return () => sub.remove();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [nonce]);
  return {busy, progress, refresh, setProgress};
}

// ---- Stars ----------------------------------------------------------------
function StarsZone({zone, scan, theme, ts, sib, nonce}: {zone: Extract<Zone, {type: 'stars'}>; scan: ScanSettings; theme: Theme; ts: TScale; sib?: Siblings; nonce?: number}) {
  const folders = zone.folders ?? [];
  const lineMode = zone.lineMode ?? 'off';
  const cached = getStars(folders, lineMode);
  const {busy, progress, refresh, setProgress} = useZoneScan(cached?.at, scan, nonce, async (setP, manual) => {
    if (manual) await flushCurrentNote(folders); // catch stars on the page shown underneath
    const res = await scanStars(folders, lineMode, !!sib?.keywords, (d, t, phase) =>
      setP(`${phase === 'ocr' ? (lineMode === 'text' ? 'OCR' : 'render') : 'scan'} ${d}/${t}`),
    );
    setStars(folders, {at: Date.now(), notes: res.notes, truncated: res.truncated, total: res.total}, lineMode);
  }, `stars[${lineMode}]`);

  const canDelete = zone.canDelete ?? false;
  const fold = useNoteFold('stars', !!zone.notesFolded);
  const removeStar = async (file: string, page: number, index: number) => {
    const ok = await NativeUIUtils.showRattaDialog(
      `Delete this ★ on p.${page} of "${noteTitle(file)}"? (the handwriting is kept)`,
      'Cancel',
      'Delete',
      false,
    );
    if (!ok) return;
    if (await deleteStarByIndex(file, page - 1, index)) {
      setProgress('deleting…');
      invalidateDirs([parentDir(file)]); // fresh mtime, past the shared listing cache
      await refresh(); // the note's mtime changed → it re-scans, star gone
    } else {
      NativeUIUtils.showRattaDialog('Could not delete the star; is the note open elsewhere?', '', 'OK', false).catch(() => {});
    }
  };

  const meta = `${formatScanTime(cached?.at)}${cached?.truncated ? ' (trunc.)' : ''}`;
  // Memoized: progress ticks during a scan re-render the zone ~3×/s, and each
  // full-body rebuild is an expensive e-ink render of unchanged results.
  const body = useMemo(() => {
    // Strips cut per star (2.6.1+) are small and always shown. An older cache
    // entry still holds the whole page clipped in the view: a full-page bitmap
    // each, so those stay capped (they are re-cut on the next scan).
    const IMG_CAP = 12;
    let shown = 0;
    const notes = (cached?.notes ?? [])
      .slice()
      .sort((a, b) =>
        (zone.noteSort ?? 'recent') === 'name'
          ? noteTitle(a.file).localeCompare(noteTitle(b.file))
          : b.mtime - a.mtime,
      );
    return notes.map((n, i) => (
          <View key={i}>
            <NoteFoldHead fold={fold} file={n.file} ts={ts} label={`★ ${noteTitle(n.file)}`} count={n.pages.reduce((s, p) => s + p.count, 0)} />
            {!fold.isFolded(n.file) && n.pages.map((p, j) => {
              // one row per star (top→bottom), so delete can target a single star
              const n2 = Math.max(p.lines?.length ?? 0, p.texts?.length ?? 0, p.count);
              return Array.from({length: n2}).map((_, k) => {
                const txt = p.texts?.[k];
                const img = p.lines?.[k];
                const useImg = !!(img && img.png) && (!!img.strip || shown < IMG_CAP);
                if (useImg && !img!.strip) shown++;
                return (
                  <View key={`${j}-${k}`} style={{flexDirection: 'row', alignItems: 'center'}}>
                    <TouchableOpacity style={{flex: 1}} onPress={() => openFile(n.file, p.page)}>
                      {useImg ? (
                        <View style={{flexDirection: 'row', alignItems: 'center'}}>
                          <Text style={[ui.pageNum, {marginRight: 6}]}>p.{p.page}</Text>
                          <View style={{flex: 1}}>
                            <LineStrip img={img!} />
                          </View>
                        </View>
                      ) : (
                        <Text style={[ui.pageLine, ts.page]}>
                          <Text style={ui.pageNum}>p.{p.page}</Text>
                          {txt ? `: ${txt}` : p.count > 1 ? ` ★${k + 1}` : ''}
                        </Text>
                      )}
                    </TouchableOpacity>
                    {canDelete && (
                      <TouchableOpacity style={ui.miniBtn} onPress={() => removeStar(n.file, p.page, k)}>
                        <Text style={ui.miniBtnText}>✕★</Text>
                      </TouchableOpacity>
                    )}
                  </View>
                );
              });
            })}
          </View>
        ));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cached, zone, ts, fold.state]);
  return (
    <ZoneFrame theme={theme} hs={ts.hs} font={ts.font} title={zoneTitle(zone.title, 'Stars')} meta={busy ? progress || 'scan…' : meta} onRefresh={() => refresh(true)} refreshing={busy}>
      {!cached && !busy && <Text style={ui.empty}>(↻ to list stars; first scan is slow, next are fast)</Text>}
      {cached && cached.notes.length === 0 && <Text style={ui.empty}>No stars found.</Text>}
      {body}
    </ZoneFrame>
  );
}

// ---- Keywords -------------------------------------------------------------
function KeywordsZone({zone, scan, theme, ts, sib, nonce}: {zone: Extract<Zone, {type: 'keywords'}>; scan: ScanSettings; theme: Theme; ts: TScale; sib?: Siblings; nonce?: number}) {
  const folders = zone.folders ?? [];
  const cached = getKeywords(folders);
  const {busy, progress, refresh} = useZoneScan(cached?.at, scan, nonce, async (setP, manual) => {
    if (manual) await flushCurrentNote(folders); // catch keywords on the page shown underneath
    // Only star DETECTION is shared here (cheap); the handwriting render runs
    // only when the Stars zone itself scans.
    const res = await scanKeywords(folders, !!sib?.stars, (d, t) => setP(`scan ${d}/${t}`));
    setKeywords(folders, {at: Date.now(), hits: res.hits, truncated: res.truncated, total: res.total});
  }, 'keywords');

  const fold = useNoteFold('keywords', !!zone.notesFolded);
  const meta = `${zone.sort === 'note' ? 'by note' : 'by keyword'} · ${formatScanTime(cached?.at)}`;
  // Memoized: grouping/sorting hundreds of hits on every progress tick was a
  // full-zone e-ink re-render of unchanged results.
  const body = useMemo(
    () =>
      cached
        ? renderKeywords(
            filterHits(cached.hits, zone.keywords),
            zone.sort,
            zone.display ?? 'list',
            zone.noteSort ?? 'recent',
            ts,
            fold,
          )
        : null,
    [cached, zone, ts, fold.state], // eslint-disable-line react-hooks/exhaustive-deps
  );
  return (
    <ZoneFrame theme={theme} hs={ts.hs} font={ts.font} title={zoneTitle(zone.title, 'Keywords')} meta={busy ? progress || 'scan…' : meta} onRefresh={() => refresh(true)} refreshing={busy}>
      {!cached && !busy && <Text style={ui.empty}>(↻ to list keywords; first scan is slow, next are fast)</Text>}
      {cached && cached.hits.length === 0 && <Text style={ui.empty}>No keywords found.</Text>}
      {body}
    </ZoneFrame>
  );
}

/** Keep only hits whose keyword is in the allowed set (empty/absent = all). */
function filterHits(hits: KeywordHit[], allowed?: string[]): KeywordHit[] {
  if (!allowed || allowed.length === 0) return hits;
  const set = new Set(allowed.map(k => k.toLowerCase()));
  return hits.filter(h => set.has(h.keyword.toLowerCase()));
}

function groupByKeyword(hits: KeywordHit[]): [string, KeywordHit[]][] {
  const g = new Map<string, KeywordHit[]>();
  for (const h of hits) (g.get(h.keyword) ?? g.set(h.keyword, []).get(h.keyword)!).push(h);
  return [...g.entries()];
}

function noteCmp(sort: 'recent' | 'name') {
  return (a: {file: string; mtime: number}, b: {file: string; mtime: number}) =>
    sort === 'name' ? noteTitle(a.file).localeCompare(noteTitle(b.file)) : b.mtime - a.mtime;
}

function renderKeywords(
  hits: KeywordHit[],
  sort: 'keyword' | 'note',
  display: KeywordDisplay,
  noteSort: 'recent' | 'name',
  ts: TScale,
  fold: NoteFold,
) {
  if (display === 'inline') return sort === 'note' ? renderInline(hits, noteSort, ts, fold) : renderInlineByKeyword(hits, noteSort, ts);
  if (display === 'byfolder') return renderByFolder(hits, noteSort, ts, fold);
  return sort === 'note' ? renderListByNote(hits, noteSort, ts, fold) : renderListByKeyword(hits, ts);
}

/** A notebook's group header in Stars / Keywords: tap to fold or unfold its
 *  stars or keywords. A folded group shows how many it hides. */
function NoteFoldHead({fold, file, ts, label, count, style}: {fold: NoteFold; file: string; ts: TScale; label: string; count: number; style?: any}) {
  const folded = fold.isFolded(file);
  return (
    <TouchableOpacity onPress={() => fold.toggle(file)} activeOpacity={0.6} style={{flexDirection: 'row', alignItems: 'center'}}>
      <Text style={[style ?? ui.noteHead, ts.head, {flex: 1}]} numberOfLines={1}>
        {label}
        {folded ? `  (${count})` : ''}
      </Text>
      <Text style={[ui.noteHead, ts.head, {marginLeft: 6}]}>{folded ? '▸' : '▾'}</Text>
    </TouchableOpacity>
  );
}

/** A tappable bordered keyword chip. Opens the exact note+page it refers to. */
function KwChip({label, onPress, ts}: {label: string; onPress: () => void; ts: TScale}) {
  return (
    <TouchableOpacity onPress={onPress}>
      <Text style={[ui.chip, ts.chip]}>{label}</Text>
    </TouchableOpacity>
  );
}

function groupByNote(hits: KeywordHit[]) {
  const g = new Map<string, {file: string; mtime: number; list: KeywordHit[]}>();
  for (const h of hits) {
    if (!g.has(h.file)) g.set(h.file, {file: h.file, mtime: h.mtime, list: []});
    g.get(h.file)!.list.push(h);
  }
  return [...g.values()];
}

// list · by keyword: bordered #keyword, then each occurrence as a tappable chip
function renderListByKeyword(hits: KeywordHit[], ts: TScale) {
  return groupByKeyword(hits).map(([kw, list], i) => (
    <View key={i} style={{marginTop: 6}}>
      <Text style={[ui.noteHead, ts.head]}>#{kw}</Text>
      <View style={ui.row}>
        {list
          .slice()
          .sort((a, b) => b.mtime - a.mtime)
          .map((h, j) => (
            <KwChip key={j} ts={ts} label={`${noteTitle(h.file)} p.${h.page}`} onPress={() => openFile(h.file, h.page)} />
          ))}
      </View>
    </View>
  ));
}

// list · by note: note title, then a tappable #keyword chip per occurrence
function renderListByNote(hits: KeywordHit[], noteSort: 'recent' | 'name', ts: TScale, fold: NoteFold) {
  return groupByNote(hits)
    .sort(noteCmp(noteSort))
    .map(({file, list}, i) => (
      <View key={i} style={{marginTop: 6}}>
        <NoteFoldHead fold={fold} file={file} ts={ts} label={noteTitle(file)} count={list.length} />
        {!fold.isFolded(file) && <View style={ui.row}>
          {list
            .slice()
            .sort((a, b) => a.page - b.page)
            .map((h, j) => (
              <KwChip key={j} ts={ts} label={`#${h.keyword} p.${h.page}`} onPress={() => openFile(h.file, h.page)} />
            ))}
        </View>}
      </View>
    ));
}

// inline: compact; note title + wrapped keyword chips on the same block
function renderInline(hits: KeywordHit[], noteSort: 'recent' | 'name', ts: TScale, fold: NoteFold) {
  return groupByNote(hits)
    .sort(noteCmp(noteSort))
    .map(({file, list}, i) => {
      const folded = fold.isFolded(file);
      return (
        <View key={i} style={[ui.row, {marginTop: 5, alignItems: 'center'}]}>
          <TouchableOpacity onPress={() => fold.toggle(file)} activeOpacity={0.6}>
            <Text style={[ui.inlineKw, ts.head, {marginRight: 6}]}>
              {folded ? '▸ ' : '▾ '}
              {noteTitle(file)}
              {folded ? `  (${list.length})` : ''}
            </Text>
          </TouchableOpacity>
          {!folded &&
            list
              .slice()
              .sort((a, b) => a.page - b.page)
              .map((h, j) => (
                <KwChip key={j} ts={ts} label={`#${h.keyword} p.${h.page}`} onPress={() => openFile(h.file, h.page)} />
              ))}
        </View>
      );
    });
}

// inline · by keyword: #keyword on the left, then a "Note p.N" chip per occurrence
// on the same line (issue #4: inline used to ignore "Group by: Keyword")
function renderInlineByKeyword(hits: KeywordHit[], noteSort: 'recent' | 'name', ts: TScale) {
  const cmp = noteCmp(noteSort);
  return groupByKeyword(hits).map(([kw, list], i) => (
    <View key={i} style={[ui.row, {marginTop: 5, alignItems: 'center'}]}>
      <Text style={[ui.inlineKw, ts.head, {marginRight: 6}]}>#{kw}</Text>
      {list
        .slice()
        .sort((a, b) => cmp(a, b) || a.page - b.page)
        .map((h, j) => (
          <KwChip key={j} ts={ts} label={`${noteTitle(h.file)} p.${h.page}`} onPress={() => openFile(h.file, h.page)} />
        ))}
    </View>
  ));
}

// byfolder: parent folder → note → keyword chips
function renderByFolder(hits: KeywordHit[], noteSort: 'recent' | 'name', ts: TScale, fold: NoteFold) {
  const g = new Map<string, KeywordHit[]>();
  for (const h of hits) {
    const f = parentFolder(h.file);
    (g.get(f) ?? g.set(f, []).get(f)!).push(h);
  }
  return [...g.entries()].map(([folder, list], i) => (
    <View key={i} style={{marginTop: 6}}>
      <Text style={[ui.noteHead, ts.head]}>📁 {folder}</Text>
      {groupByNote(list)
        .sort(noteCmp(noteSort))
        .map(({file, list: nl}, j) => (
          <View key={j} style={{marginLeft: 8}}>
            <NoteFoldHead fold={fold} file={file} ts={ts} label={noteTitle(file)} count={nl.length} style={ui.pageLine} />
            {!fold.isFolded(file) && (
              <View style={ui.row}>
                {nl
                  .slice()
                  .sort((a, b) => a.page - b.page)
                  .map((h, k) => (
                    <KwChip key={k} ts={ts} label={`#${h.keyword} p.${h.page}`} onPress={() => openFile(h.file, h.page)} />
                  ))}
              </View>
            )}
          </View>
        ))}
    </View>
  ));
}

// ---- Apps -----------------------------------------------------------------
function AppsZone({zone, theme, ts}: {zone: Extract<Zone, {type: 'apps'}>; theme: Theme; ts: TScale}) {
  const display = zone.display ?? 'inline';
  // 'list' → plain full-width rows; grid/inline → tiles
  const appStyle =
    display === 'list' ? ui.appPlain : theme === 'ledger' ? ui.appUnderline : ui.appTile;
  return (
    <ZoneFrame theme={theme} hs={ts.hs} font={ts.font} title={zoneTitle(zone.title, 'Apps')}>
      {zone.apps.length === 0 && <Text style={ui.empty}>(no app configured)</Text>}
      <View style={display === 'list' ? undefined : ui.itemsWrap}>
        {zone.apps.map((a, i) => (
          <TouchableOpacity key={i} style={display === 'grid' ? ui.gridCell : undefined} onPress={() => launchApp(a.component)}>
            <Text style={[appStyle, ts.app]}>{a.label}</Text>
          </TouchableOpacity>
        ))}
      </View>
    </ZoneFrame>
  );
}
