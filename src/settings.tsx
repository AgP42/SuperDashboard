/**
 * Settings: a guided 3-step wizard; every change autosaves.
 *   1 Look (layout · design · bubble · text size)
 *   2 Sections (+ live preview, add/reorder/remove)
 *   3 Content (per-zone details, refresh, sorts, line preview)
 * The header has Reset all + Save/load config; a ✕ closes the plugin. No JSON
 * editor here; advanced users edit MyStyle/Plugins/Dashboard/config.json directly.
 */
import React, {useEffect, useRef, useState} from 'react';
import {Image, Keyboard, Modal as RNModal, NativeModules, ScrollView, StyleSheet, Text, TextInput, TouchableOpacity, View} from 'react-native';

const KOFI_QR = require('../assets/kofi-qr.png');

import {DAY_TAGS, fillName, monthFolder, TIME_TAGS, yearFolder} from './dates';
import {myTemplates, systemTemplates, templateLabel} from './create';
import {
  BLOCK_HEIGHTS,
  BlockHeight,
  blockHeightPx,
  BubbleMode,
  calendarTap,
  CalendarTap,
  ClockStyle,
  CREATE_FOLDERS,
  CREATE_ICONS,
  CREATE_LABELS,
  CreateKind,
  CreatePreset,
  DAILY_DEFAULT,
  DailyNotes,
  MONTHLY_DEFAULT,
  NotePeriod,
  WEEKLY_DEFAULT,
  dayOnlyName,
  NoteOptions,
  DashboardConfig,
  DEFAULT_CONFIG,
  KeywordDisplay,
  loadConfig,
  newPreset,
  NoteSort,
  RECENT_DEFAULT,
  RECENT_MAX,
  saveConfig,
  TextScale,
  FONT_WEIGHT,
  FontWeight,
  TEXT_BASE_PX,
  TEXT_PX_RANGE,
  TEXT_SCALE,
  HEADING_BASE_PX,
  HEADING_PX_RANGE,
  Theme,
  THEMES,
  MAX_BLOCK_PX,
  MAX_CORNER,
  MAX_SPACING,
  LineWeight,
  RowSpacing,
  Spacing,
  SPACING_DEFAULTS,
  MIN_BLOCK_PX,
  RecentShow,
  Zone,
  ZoneCommon,
  ZONE_ICONS,
  ZONE_LABELS,
  listProfiles,
  saveProfile,
  loadProfile,
  deleteProfile,
} from './config';
import {setRoute} from './route';
import {leavePlugin} from './bubble';
import {scanKeywords, basename, noteTitle} from './scanner';
import {buildIndex} from './searchIndex';
import {indexTitles, IndexProgress, titleIndexStats} from './notetoc';
import {formatScanTime} from './scancache';
import {isSdPath, SD_SYSTEM_DIR, sdRoots, StorageRoot, storageRoots} from './storage';
import {APP_BLOCK, CURATED_APPS} from './apps';
import {Btn, fileGlyph as fileKindGlyph, fontFamilyFor, ui} from './ui';
import {ClockFace} from './clock';
import {MonthView} from './calendarView';
import {allClipLabels} from './clips';
import {HELP} from './help';

const {DashboardNative} = NativeModules;
const clone = <T,>(o: T): T => JSON.parse(JSON.stringify(o));

interface Pick {
  kind: 'folder' | 'file';
  path: string;
}
type Modal =
  | null
  | {kind: 'shortcuts'; foldersOnly?: boolean; onDone: (picks: Pick[]) => void} // multi-select folders/notes/PDFs/EPUBs
  | {kind: 'folder'; start?: string; onPick: (path: string) => void} // one folder: opens on `start`, "Use this folder"
  | {kind: 'apps'; onDone: (apps: {label: string; component: string}[]) => void}
  | {kind: 'kw'; folders: string[]; onPick: (kw: string) => void}
  | {kind: 'profiles'; cfg: DashboardConfig; onLoad: (c: DashboardConfig) => void};

const STEP_TITLES = ['Look', 'Sections'];
const LAST_STEP = STEP_TITLES.length;

/** Make `target` exactly `source` (Reset, loading a saved config). Not a merge:
 *  a setting left at its default is absent from `source`, and a merge would keep
 *  today's value for it (spacing, lines, corners, font…). */
function replaceConfig(target: DashboardConfig, source: DashboardConfig): void {
  for (const k of Object.keys(target)) delete (target as any)[k];
  Object.assign(target, source);
}

export function SettingsScreen(): React.JSX.Element {
  const [cfg, setCfg] = useState<DashboardConfig | null>(null);
  const [step, setStep] = useState(1);
  const [modal, setModal] = useState<Modal>(null);

  useEffect(() => {
    loadConfig().then(setCfg);
  }, []);

  // The latest config, not the one this render saw: a text field saving on
  // unmount (after ✕ / ▲ / ▼ in the same tap) must patch the config that change
  // made, or the change would be written back over.
  const latest = useRef<DashboardConfig | null>(null);
  latest.current = latest.current ?? cfg;
  const update = (fn: (c: DashboardConfig) => void) => {
    const base = latest.current ?? cfg;
    if (!base) return;
    const next = clone(base);
    fn(next);
    latest.current = next;
    setCfg(next);
    saveConfig(next); // autosave: nothing is lost on Back / ✕ / navigation
  };

  const goNext = () => setStep(s => Math.min(LAST_STEP, s + 1));
  const goBack = () => setStep(s => Math.max(1, s - 1));

  if (!cfg) return <View style={ui.container}><Text style={ui.hint}>loading…</Text></View>;

  // A picker (folders, apps, keywords, saved configs) is drawn OVER the settings,
  // which stay mounted underneath: closing it returns to the same scroll position
  // with the same block and button still open (replacing the screen rebuilt it
  // from the top).
  return (
    <View style={{flex: 1}}>
      <SettingsBody cfg={cfg} step={step} update={update} setModal={setModal} goNext={goNext} goBack={goBack} />
      {modal && (
        <View style={[StyleSheet.absoluteFill, {backgroundColor: '#ffffff'}]}>
          <ModalHost modal={modal} close={() => setModal(null)} />
        </View>
      )}
    </View>
  );
}

function SettingsBody({
  cfg,
  step,
  update,
  setModal,
  goNext,
  goBack,
}: {
  cfg: DashboardConfig;
  step: number;
  update: UP;
  setModal: (m: Modal) => void;
  goNext: () => void;
  goBack: () => void;
}) {
  return (
    <View style={ui.container}>
      <View style={ui.header}>
        <View style={ui.headerBtns}>
          <TouchableOpacity style={ui.iconBtn} onPress={() => update(c => replaceConfig(c, clone(DEFAULT_CONFIG)))}>
            <Text style={ui.iconText}>↺ Reset all</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={ui.iconBtn}
            onPress={() =>
              setModal({
                kind: 'profiles',
                cfg,
                onLoad: c => update(x => replaceConfig(x, c)),
              })
            }>
            <Text style={ui.iconText}>▤ Save/load config</Text>
          </TouchableOpacity>
        </View>
        <TouchableOpacity style={ui.iconBtn} onPress={() => leavePlugin()}>
          <Text style={ui.iconText}>✕</Text>
        </TouchableOpacity>
      </View>
      <Text style={ui.wizStepTag}>
        {step}/{LAST_STEP} · {STEP_TITLES[step - 1]}
      </Text>

      <ScrollView style={{flex: 1}}>
        {step === 1 && <StepLook cfg={cfg} update={update} />}
        {step === 2 && <StepSections cfg={cfg} update={update} openModal={setModal} />}
      </ScrollView>

      <View style={ui.navBar}>
        <View style={ui.navLeft}>
          {step > 1 && (
            <TouchableOpacity style={ui.navBtn} onPress={goBack}>
              <Text style={ui.navBtnText}>← Back</Text>
            </TouchableOpacity>
          )}
          {step < LAST_STEP && <GoDashboardBtn />}
        </View>
        {step < LAST_STEP ? (
          <TouchableOpacity style={[ui.navBtn, ui.navBtnPri]} onPress={goNext}>
            <Text style={[ui.navBtnText, ui.navBtnTextPri]}>Next →</Text>
          </TouchableOpacity>
        ) : (
          <GoDashboardBtn primary />
        )}
      </View>
      {/* Fixed footer on all 3 steps: nav row above, a rule, then the support blurb. */}
      <View style={ui.kofiRow}>
        <View style={{flex: 1}}>
          <Text style={ui.kofiText}>
            SuperDashboard is made by a Supernote user, on evenings and weekends, with expensive
            Claude tokens. A big thank you to those who have already supported my work on Ko-fi: it
            keeps me motivated to maintain it and keep adding new features. If you use it every day,
            please consider a small donation:
          </Text>
          <Text selectable style={ui.kofiLink}>
            https://ko-fi.com/agp42
          </Text>
        </View>
        <Image source={KOFI_QR} style={ui.kofiQr} resizeMode="contain" />
      </View>
    </View>
  );
}

type UP = (fn: (c: DashboardConfig) => void) => void;

function GoDashboardBtn({primary}: {primary?: boolean}) {
  return (
    <TouchableOpacity style={[ui.navBtn, primary && ui.navBtnPri]} onPress={() => setRoute('dashboard')}>
      <Text style={[ui.navBtnText, primary && ui.navBtnTextPri]}>▦ Save & go to Dashboard</Text>
    </TouchableOpacity>
  );
}

// ===== Step 1: Look (Layout + Design + Bubble) ============================
/** Stable RN fontFamily name for a MyStyle font path (must match App.tsx's). */
const fontFam = fontFamilyFor;

/** The fonts in MyStyle/fonts, each registered so a choice previews in its own typeface. */
function useMyFonts(): {name: string; path: string}[] {
  const [fonts, setFonts] = useState<{name: string; path: string}[]>([]);
  useEffect(() => {
    DashboardNative.listFonts?.()
      .then((fs: {name: string; path: string}[]) => {
        setFonts(fs ?? []);
        for (const f of fs ?? []) DashboardNative.registerFont?.(f.path, fontFam(f.path)).catch(() => {});
      })
      .catch(() => {});
  }, []);
  return fonts;
}

const WEIGHT_OPTIONS: {v: FontWeight; label: string}[] = [{v: 'light', label: 'Light'}, {v: 'normal', label: 'Normal'}, {v: 'medium', label: 'Medium'}, {v: 'bold', label: 'Bold'}];

/** A titled, collapsible card that groups related settings so the Look step reads
 *  as a few sections instead of one long wall. Open state is per-session. */
function Group({title, defaultOpen = false, children}: {title: string; defaultOpen?: boolean; children: React.ReactNode}) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <View style={ui.cfgGroup}>
      <TouchableOpacity onPress={() => setOpen(o => !o)} activeOpacity={0.7} style={ui.cfgGroupHead}>
        <Text style={ui.cfgGroupTitle}>{title}</Text>
        <Text style={ui.cfgGroupChevron}>{open ? '▾' : '▸'}</Text>
      </TouchableOpacity>
      {open && <View style={ui.cfgGroupBody}>{children}</View>}
    </View>
  );
}

function StepLook({cfg, update}: {cfg: DashboardConfig; update: UP}) {
  const cols = cfg.layout.columns;
  const setCols = (n: 1 | 2 | 3) =>
    update(c => {
      c.layout.columns = n;
      // A block that lived in a now-removed column falls back into the last one.
      for (const z of c.zones) if ((z.col ?? 0) > n - 1) z.col = n - 1;
    });
  const fonts = useMyFonts();
  const setSpacing = (k: keyof Spacing, v: number | undefined) =>
    update(c => {
      const sp: Spacing = {...(c.spacing ?? {})};
      if (v === undefined) delete sp[k];
      else sp[k] = v;
      if (Object.keys(sp).length) c.spacing = sp;
      else delete c.spacing;
    });
  return (
    <View>
      <Group title="Layout & theme" defaultOpen>
      <Text style={ui.wizStepTag}>Layout: columns</Text>
      <View style={ui.snapWrap}>
        {([1, 2, 3] as const).map(n => (
          <Snap key={n} width={150} on={cols === n} label={`${n} column${n > 1 ? 's' : ''}`} onPress={() => setCols(n)}>
            <MiniPage theme={cfg.theme} cols={n} zones={sampleZones} width={150} corners={cfg.corners} />
          </Snap>
        ))}
      </View>

      <Text style={ui.wizStepTag}>Vertical flow</Text>
      <Text style={ui.subLabel}>How blocks fill a column: natural height, or a set height that scrolls inside.</Text>
      <Seg
        options={[{v: 'masonry', label: 'Masonry'}, {v: 'fixed', label: 'Fixed height'}]}
        value={cfg.layout.vmode}
        onChange={v => update(c => void (c.layout.vmode = v as 'masonry' | 'fixed'))}
      />

      <Text style={ui.wizStepTag}>Corners</Text>
      <Text style={ui.subLabel}>Rounding of the block frames and dashboard buttons: the design's own, square, or your radius.</Text>
      <Seg
        options={[
          {v: 'design', label: 'Design default'},
          {v: 'square', label: 'Square'},
          {v: 'custom', label: 'Custom'},
        ]}
        value={cfg.corners === undefined ? 'design' : cfg.corners === 0 ? 'square' : 'custom'}
        onChange={v =>
          update(c => {
            if (v === 'design') delete c.corners;
            else if (v === 'square') c.corners = 0;
            else c.corners = c.corners && c.corners > 0 ? c.corners : 8;
          })
        }
      />
      {cfg.corners !== undefined && cfg.corners > 0 && (
        <View style={[ui.row, {alignItems: 'center', marginTop: 4}]}>
          <Mini label="−" onPress={() => update(c => void (c.corners = Math.max(1, (c.corners ?? 8) - 2)))} />
          <Text style={[ui.itemText, {marginHorizontal: 10}]}>{cfg.corners} px</Text>
          <Mini label="＋" onPress={() => update(c => void (c.corners = Math.min(MAX_CORNER, (c.corners ?? 8) + 2)))} />
        </View>
      )}

      <Text style={ui.wizStepTag}>Lines</Text>
      <Text style={ui.subLabel}>Weight of the block frames, title rules and button borders. Bolder lines read better on e-ink.</Text>
      <Seg
        options={[
          {v: 'thin', label: 'Thin'},
          {v: 'normal', label: 'Normal'},
          {v: 'bold', label: 'Bold'},
        ]}
        value={cfg.lines ?? 'normal'}
        onChange={v =>
          update(c => {
            if (v === 'normal') delete c.lines;
            else c.lines = v as LineWeight;
          })
        }
      />

      <Text style={ui.wizStepTag}>Spacing</Text>
      <Text style={ui.subLabel}>Give the dashboard more air, or pack more in: the space between blocks, between columns, inside the blocks and around the page.</Text>
      <SpacingRow
        label="Between blocks"
        value={cfg.spacing?.blocks}
        fallback="the design's own"
        start={12}
        onChange={v => setSpacing('blocks', v)}
      />
      {cols > 1 && (
        <SpacingRow
          label="Between columns"
          value={cfg.spacing?.columns}
          fallback={`${SPACING_DEFAULTS.columns} px`}
          start={SPACING_DEFAULTS.columns}
          onChange={v => setSpacing('columns', v)}
        />
      )}
      <SpacingRow
        label="Inside blocks"
        value={cfg.spacing?.inner}
        fallback="the design's own"
        start={8}
        onChange={v => setSpacing('inner', v)}
      />
      <SpacingRow
        label="Page margin"
        value={cfg.spacing?.page}
        fallback={`${SPACING_DEFAULTS.page} px`}
        start={SPACING_DEFAULTS.page}
        onChange={v => setSpacing('page', v)}
      />

      <Text style={ui.subLabel}>List rows: the space between the lines of a list (shortcuts, recent files, stars, to-dos…).</Text>
      <Seg
        options={[
          {v: 'tight', label: 'Tight'},
          {v: 'normal', label: 'Normal'},
          {v: 'airy', label: 'Airy'},
        ]}
        value={cfg.rows ?? 'normal'}
        onChange={v =>
          update(c => {
            if (v === 'normal') delete c.rows;
            else c.rows = v as RowSpacing;
          })
        }
      />

      <Text style={ui.wizStepTag}>Design: on your {cols}-column layout</Text>
      <View style={ui.snapWrap}>
        {THEMES.map(t => (
          <Snap key={t} width={150} on={cfg.theme === t} label={t === 'gridgray' ? 'grid (grey)' : t === 'grid' ? 'grid (black)' : t} onPress={() => update(c => void (c.theme = t))}>
            <MiniPage theme={t} cols={cols} zones={sampleZones} width={150} corners={cfg.corners} />
          </Snap>
        ))}
      </View>

      <Text style={ui.wizStepTag}>Bubble</Text>
      <Text style={ui.subLabel}>The house floats over every screen: tap to open the dashboard, drag to move. Set Off to use only the toolbar SuperDashboard button.</Text>
      <View style={ui.snapWrap}>
        {(['icon', 'off'] as BubbleMode[]).map(m => (
          <Snap
            key={m}
            width={130}
            on={cfg.bubble.mode === m}
            label={m === 'icon' ? 'House' : 'Off'}
            onPress={() => {
              update(c => void (c.bubble.mode = m));
              if (m === 'off') DashboardNative.hideBubble?.().catch(() => {});
            }}>
            <View style={{height: 120, width: 130, alignItems: 'center', justifyContent: 'center'}}>
              {m === 'off' ? (
                <Text style={{fontSize: 30, color: '#999999'}}>⊘</Text>
              ) : (
                <View
                  style={{
                    width: 58,
                    height: 58,
                    borderRadius: 16,
                    borderWidth: 2,
                    borderColor: '#000',
                    backgroundColor: '#fff',
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}>
                  <Image source={require('../assets/icon.png')} style={{width: 34, height: 34}} resizeMode="contain" />
                </View>
              )}
            </View>
          </Snap>
        ))}
      </View>

      </Group>
      <Group title="Text & font" defaultOpen>
      <Text style={ui.wizStepTag}>Text size (bigger = easier finger taps)</Text>
      <SizeRow
        scale={cfg.textScale}
        px={cfg.textPx}
        base={TEXT_BASE_PX}
        range={TEXT_PX_RANGE}
        onScale={sz => update(c => void ((c.textScale = sz), delete c.textPx))}
        onPx={v => update(c => void (c.textPx = v))}
      />
      <Text style={ui.wizStepTag}>Heading size (section titles)</Text>
      <SizeRow
        scale={cfg.headingScale}
        px={cfg.headingPx}
        base={HEADING_BASE_PX}
        range={HEADING_PX_RANGE}
        onScale={sz => update(c => void ((c.headingScale = sz), delete c.headingPx))}
        onPx={v => update(c => void (c.headingPx = v))}
      />

      <Text style={ui.wizStepTag}>Font</Text>
      <Text style={ui.subLabel}>Drop .ttf/.otf files into MyStyle/fonts to use your own. Applies to the dashboard text.</Text>
      <View style={ui.row}>
        <TouchableOpacity style={[ui.choice, !cfg.font && ui.choiceOn]} onPress={() => update(c => void (c.font = undefined))}>
          <Text style={[ui.choiceText, !cfg.font && ui.choiceTextOn]}>System default</Text>
        </TouchableOpacity>
        {fonts.map(f => (
          <TouchableOpacity key={f.path} style={[ui.choice, cfg.font === f.path && ui.choiceOn]} onPress={() => update(c => void (c.font = f.path))}>
            <Text style={[ui.choiceText, {fontFamily: fontFam(f.path)}, cfg.font === f.path && ui.choiceTextOn]}>
              {f.name.replace(/\.(ttf|otf)$/i, '')}
            </Text>
          </TouchableOpacity>
        ))}
      </View>
      {fonts.length === 0 && <Text style={ui.subLabel}>No fonts found in MyStyle/fonts.</Text>}

      <Text style={ui.wizStepTag}>Text weight</Text>
      <Text style={ui.subLabel}>
        The list text. The Supernote's own font has all four; a MyStyle font has one weight: Medium and Bold draw it
        thicker, Light has no effect (drop its Light file into MyStyle/fonts and choose it instead).
      </Text>
      <Seg options={WEIGHT_OPTIONS} value={cfg.textWeight ?? 'normal'} onChange={v => update(c => void (v === 'normal' ? delete c.textWeight : (c.textWeight = v as FontWeight)))} />
      <Text style={ui.wizStepTag}>Title weight</Text>
      <Seg
        options={[{v: '', label: "Design's own"}, ...WEIGHT_OPTIONS]}
        value={cfg.titleWeight ?? ''}
        onChange={v => update(c => void (v ? (c.titleWeight = v as FontWeight) : delete c.titleWeight))}
      />
      <Text style={ui.wizStepTag}>Title alignment</Text>
      <Seg
        options={[{v: 'left', label: 'Left'}, {v: 'center', label: 'Centred'}]}
        value={cfg.titleAlign ?? 'left'}
        onChange={v => update(c => void (v === 'center' ? (c.titleAlign = 'center') : delete c.titleAlign))}
      />

      <Text style={ui.wizStepTag}>Block icons</Text>
      <Text style={ui.subLabel}>Show each block's type icon (★ # 🕑 …) on its dashboard title.</Text>
      <Seg
        options={[{v: 'on', label: 'Show'}, {v: 'off', label: 'Hide'}]}
        value={cfg.showIcons ? 'on' : 'off'}
        onChange={v => update(c => void (c.showIcons = v === 'on'))}
      />

      </Group>
      <Group title="Note capture" defaultOpen>
      <Text style={ui.wizStepTag}>Note clips</Text>
      <Text style={ui.subLabel}>In a note, lasso something and tap “Dashboard Clip” to send it to a Clips block. Optionally mark the captured area on the note.</Text>
      <Seg
        options={[{v: 'off', label: 'No frame'}, {v: 'grey', label: 'Grey frame'}, {v: 'black', label: 'Black frame'}]}
        value={cfg.clipFrame ?? 'off'}
        onChange={v => update(c => void (c.clipFrame = v as 'off' | 'grey' | 'black'))}
      />
      <Text style={ui.subLabel}>Add a “↩ source” link under a pasted clip.</Text>
      <Seg
        options={[{v: 'on', label: 'With link'}, {v: 'off', label: 'Image only'}]}
        value={cfg.clipBacklink === false ? 'off' : 'on'}
        onChange={v => update(c => void (c.clipBacklink = v === 'on'))}
      />
      <Text style={ui.subLabel}>Keep the handwriting (image), or OCR the clip to text you can paste as an editable text box (falls back to the image when OCR finds nothing).</Text>
      <Seg
        options={[{v: 'hand', label: 'Handwriting'}, {v: 'ocr', label: 'OCR text'}]}
        value={cfg.clipText ?? 'hand'}
        onChange={v => update(c => void (c.clipText = v as 'hand' | 'ocr'))}
      />
      {(cfg.clipText ?? 'hand') === 'ocr' && (
        <>
          <Text style={ui.subLabel}>Pasted text size.</Text>
          <Seg
            options={[{v: '64', label: 'S'}, {v: '96', label: 'M'}, {v: '128', label: 'L'}]}
            value={String(cfg.clipFontSize ?? 96)}
            onChange={v => update(c => void (c.clipFontSize = parseInt(v, 10)))}
          />
          <Text style={ui.subLabel}>Pasted text font (MyStyle/fonts).</Text>
          <View style={ui.row}>
            <TouchableOpacity style={[ui.choice, !cfg.clipFontPath && ui.choiceOn]} onPress={() => update(c => void (c.clipFontPath = undefined))}>
              <Text style={[ui.choiceText, !cfg.clipFontPath && ui.choiceTextOn]}>Default</Text>
            </TouchableOpacity>
            {fonts.map(f => (
              <TouchableOpacity key={f.path} style={[ui.choice, cfg.clipFontPath === f.path && ui.choiceOn]} onPress={() => update(c => void (c.clipFontPath = f.path))}>
                <Text style={[ui.choiceText, {fontFamily: fontFam(f.path)}, cfg.clipFontPath === f.path && ui.choiceTextOn]}>
                  {f.name.replace(/\.(ttf|otf)$/i, '')}
                </Text>
              </TouchableOpacity>
            ))}
          </View>
        </>
      )}

      </Group>
      <Group title="Scanning" defaultOpen>
      <Text style={ui.wizStepTag}>Scanning (Stars &amp; Keywords)</Text>
      <Seg
        options={[
          {v: 'open', label: 'On open'},
          {v: '6', label: 'Stale > 6h'},
          {v: '24', label: 'Stale > 24h'},
          {v: 'off', label: 'Manual'},
        ]}
        value={cfg.scan.autoOnOpen ? 'open' : cfg.scan.autoRefreshHours === 0 ? 'off' : String(cfg.scan.autoRefreshHours)}
        onChange={v =>
          update(c => {
            if (v === 'open') {
              c.scan.autoOnOpen = true;
            } else {
              c.scan.autoOnOpen = false;
              c.scan.autoRefreshHours = v === 'off' ? 0 : Number(v);
            }
          })
        }
      />
      </Group>
      <Group title="Diagnostics">
      <Text style={ui.wizStepTag}>Debug log</Text>
      <Text style={ui.subLabel}>Keep a technical log in MyStyle/Plugins/Dashboard/SuperDashboard_log.txt, to attach to a bug report.</Text>
      <Seg
        options={[{v: 'on', label: 'On'}, {v: 'off', label: 'Off'}]}
        value={cfg.debugLog === false ? 'off' : 'on'}
        onChange={v => update(c => void (c.debugLog = v === 'on'))}
      />
      </Group>
    </View>
  );
}

const ADDABLE: Zone['type'][] = ['shortcuts', 'stars', 'keywords', 'apps', 'recent', 'clock', 'search', 'status', 'nav', 'clips', 'todo', 'toc', 'relay', 'calendar', 'calc', 'quick'];

/** Icon + name for a placed block in the canvas. */
function blockLabel(z: Zone): string {
  if (z.type === 'spacer') return `▢ empty · ${blockHeightPx(z)}px`;
  const ic = ZONE_ICONS[z.type] ?? '•';
  const name = `${ic} ${z.title && z.title !== '' ? z.title : ZONE_LABELS[z.type] ?? z.type}`;
  // A full-width block still lists under its column here; say where it shows.
  return z.span ? `${name} ⇔ ${z.span}` : name;
}

// ===== Step 2: Sections (per-column placement + 🔧 per-block config) =======
function StepSections({cfg, update, openModal}: {cfg: DashboardConfig; update: UP; openModal: (m: Modal) => void}) {
  const columns = cfg.layout.columns;
  const [openCfg, setOpenCfg] = useState<number | null>(null); // zone index whose 🔧 panel is open
  const [addingCol, setAddingCol] = useState<number | null>(null); // column whose add-menu is open
  const [helpFor, setHelpFor] = useState<string | null>(null); // zone type whose (i) help is open
  // Measured widths, per column: the column's inner width and its widest row of
  // controls. A block's name shares the line with its controls only when the
  // room left is enough: the column COUNT alone is a poor guide (2 columns are
  // wide on a Manta but too narrow on a Nomad, where names were cut to "…").
  const [colW, setColW] = useState<Record<number, number>>({});
  const [ctrlW, setCtrlW] = useState<Record<number, number>>({});
  const help =helpFor ? HELP[helpFor] : undefined;
  const colOf = (z: Zone) => Math.max(0, Math.min(columns - 1, z.col ?? 0));

  return (
    <View>
      <Text style={ui.wizStepTag}>Live preview</Text>
      <View style={{alignItems: 'center', marginBottom: 14}}>
        <MiniPage
          theme={cfg.theme}
          cols={columns}
          zones={cfg.zones.map(z => ({type: z.type, title: z.title, col: colOf(z), span: z.span}))}
          width={270}
          grow
          corners={cfg.corners}
        />
      </View>

      <Text style={ui.wizStepTag}>Sections: place blocks per column, 🔧 to configure</Text>
      <View style={ui.zoneGrid}>
        {Array.from({length: columns}).map((_, ci) => {
          const items = cfg.zones.map((z, i) => ({z, i})).filter(({z}) => colOf(z) === ci);
          return (
            <View
              key={ci}
              style={[ui.zoneCol, ui.colBox, {flex: columns === 3 && ci === 1 ? 1.5 : 1}]}
              onLayout={e => {
                const w = Math.round(e.nativeEvent.layout.width) - 16; // padding 7 + border 1, both sides
                if (colW[ci] !== w) setColW(m => ({...m, [ci]: w}));
              }}>
              <Text style={ui.colHead}>Column {ci + 1}</Text>
              {items.length === 0 && <Text style={ui.empty}>empty</Text>}
              {items.map(({z, i}) => {
                // Name and controls on one row only when the name keeps at least
                // NAME_MIN_W beside the controls; otherwise the name gets its own
                // line above them. Until measured, guess from the column count.
                const measured = colW[ci] > 0 && ctrlW[ci] > 0;
                const oneLine = measured ? colW[ci] - ctrlW[ci] - 8 >= NAME_MIN_W : columns <= 2;
                // 3 columns are narrow: with the extra ⓘ the big buttons overflow,
                // so drop to the compact size there (still comfortably tappable).
                const bigBtns = columns !== 3;
                const ctrls = (
                  <View
                    // flex-start: the row keeps its natural width in both layouts,
                    // so the measurement doesn't depend on the layout it decides.
                    style={[ui.secCtrls, {alignSelf: 'flex-start'}]}
                    onLayout={e => {
                      const w = Math.round(e.nativeEvent.layout.width);
                      if (w > (ctrlW[ci] ?? 0)) setCtrlW(m => ({...m, [ci]: Math.max(w, m[ci] ?? 0)}));
                    }}>
                    <Mini big={bigBtns} label="▲" onPress={() => update(c => moveWithinColumn(c, i, -1))} />
                    <Mini big={bigBtns} label="▼" onPress={() => update(c => moveWithinColumn(c, i, 1))} />
                    {ci > 0 && <Mini big={bigBtns} label="◀" onPress={() => update(c => void ((c.zones[i] as ZoneCommon).col = ci - 1))} />}
                    {ci < columns - 1 && <Mini big={bigBtns} label="▶" onPress={() => update(c => void ((c.zones[i] as ZoneCommon).col = ci + 1))} />}
                    {HELP[z.type] && <Mini big={bigBtns} label="ⓘ" onPress={() => setHelpFor(z.type)} />}
                    <Mini big={bigBtns} label="🔧" onPress={() => setOpenCfg(openCfg === i ? null : i)} />
                    <Mini big={bigBtns} label="✕" onPress={() => { setOpenCfg(null); update(c => void c.zones.splice(i, 1)); }} />
                  </View>
                );
                return (
                  <View key={i} style={ui.secItem}>
                    {oneLine ? (
                      <View style={{flexDirection: 'row', alignItems: 'center'}}>
                        <Text style={[ui.secName, {flex: 1, marginBottom: 0, marginRight: 8}]} numberOfLines={1}>{blockLabel(z)}</Text>
                        {ctrls}
                      </View>
                    ) : (
                      <>
                        <Text style={ui.secName} numberOfLines={1}>{blockLabel(z)}</Text>
                        {ctrls}
                      </>
                    )}
                    {openCfg === i && (
                      <View style={ui.cfgExpander}>
                        <ZoneContentEditor i={i} zone={z} update={update} openModal={openModal} vmode={cfg.layout.vmode} columns={cfg.layout.columns} ocrGlobal={(cfg.clipText ?? 'hand') === 'ocr'} />
                      </View>
                    )}
                  </View>
                );
              })}
              {addingCol === ci ? (
                <View style={ui.addMenu}>
                  {ADDABLE.map(t => (
                    <TouchableOpacity key={t} style={ui.addItem} onPress={() => { setAddingCol(null); update(c => c.zones.push({...newZone(t), col: ci})); }}>
                      <Text style={ui.addItemIcon}>{ZONE_ICONS[t]}</Text>
                      <Text style={ui.addItemText}>{ZONE_LABELS[t] ?? t}</Text>
                    </TouchableOpacity>
                  ))}
                  <TouchableOpacity style={ui.addItem} onPress={() => { setAddingCol(null); update(c => c.zones.push({type: 'spacer', col: ci, h: 'M'} as Zone)); }}>
                    <Text style={ui.addItemIcon}>▢</Text>
                    <Text style={ui.addItemText}>empty spacer</Text>
                  </TouchableOpacity>
                  <TouchableOpacity style={[ui.addItem, {borderBottomWidth: 0}]} onPress={() => setAddingCol(null)}>
                    <Text style={ui.addItemIcon}>✕</Text>
                    <Text style={[ui.addItemText, {color: '#888888'}]}>cancel</Text>
                  </TouchableOpacity>
                </View>
              ) : (
                <Mini big label="＋ add block" onPress={() => setAddingCol(ci)} />
              )}
            </View>
          );
        })}
      </View>
      {help && (
        <RNModal transparent animationType="fade" visible onRequestClose={() => setHelpFor(null)}>
          <TouchableOpacity activeOpacity={1} style={ui.helpBackdrop} onPress={() => setHelpFor(null)}>
            <View style={ui.helpCard}>
              <Text style={ui.helpTitle}>ⓘ {help.title}</Text>
              <Text style={ui.helpLabel}>What it does</Text>
              <Text style={ui.helpBody}>{help.what}</Text>
              <Text style={ui.helpLabel}>How to configure</Text>
              <Text style={ui.helpBody}>{help.how}</Text>
              {help.good ? (
                <>
                  <Text style={ui.helpLabel}>Good to know</Text>
                  <Text style={ui.helpBody}>{help.good}</Text>
                </>
              ) : null}
              <TouchableOpacity style={ui.helpBtn} onPress={() => setHelpFor(null)}>
                <Text style={ui.helpBtnText}>Got it</Text>
              </TouchableOpacity>
            </View>
          </TouchableOpacity>
        </RNModal>
      )}
    </View>
  );
}

/** Reorder a block up/down WITHIN its own column (swaps with the nearest block
 *  in the same column, ignoring blocks that live in other columns). */
function moveWithinColumn(c: DashboardConfig, i: number, dir: number) {
  const col = c.zones[i].col ?? 0;
  const step = dir < 0 ? -1 : 1;
  for (let j = i + step; j >= 0 && j < c.zones.length; j += step) {
    if ((c.zones[j].col ?? 0) === col) {
      const tmp = c.zones[i];
      c.zones[i] = c.zones[j];
      c.zones[j] = tmp;
      return;
    }
  }
}

// ===== Per-block config (opened by the 🔧 in Step 2) =======================
function ZoneContentEditor({
  i,
  zone: z,
  update,
  openModal,
  vmode,
  columns,
  ocrGlobal,
}: {
  i: number;
  zone: Zone;
  update: UP;
  openModal: (m: Modal) => void;
  vmode: 'masonry' | 'fixed';
  columns: number;
  ocrGlobal: boolean;
}) {
  const showHeight = vmode === 'fixed' || z.type === 'spacer';
  return (
    <View>
      {z.type !== 'spacer' && (
        <EditableTitle value={z.title ?? z.type} onSave={t => update(c => void (c.zones[i].title = t))} />
      )}
      {z.type === 'spacer' && (
        <Text style={ui.subLabel}>An empty block: reserves vertical space and helps line up columns.</Text>
      )}
      {z.type === 'shortcuts' && <ShortcutsEditor i={i} zone={z} update={update} openModal={openModal} />}
      {z.type === 'stars' && (
        <View>
          <FoldersEditor i={i} folders={z.folders} update={update} openModal={openModal} what="stars" />
          <NoteSortRow i={i} value={z.noteSort ?? 'recent'} update={update} />
          <Text style={ui.subLabel}>Line preview: show each star's line (slower scan)</Text>
          <Seg
            options={[
              {v: 'off', label: 'Off'},
              {v: 'image', label: 'Image'},
              {v: 'text', label: 'Text (OCR, image if it fails)'},
            ]}
            value={z.lineMode ?? 'off'}
            onChange={v => update(c => void ((c.zones[i] as any).lineMode = v))}
          />
          <Text style={ui.subLabel}>Allow deleting a star from the dashboard (✕★, keeps the text)</Text>
          <Seg
            options={[{v: 'off', label: 'Off'}, {v: 'on', label: 'On'}]}
            value={z.canDelete ? 'on' : 'off'}
            onChange={v => update(c => void ((c.zones[i] as any).canDelete = v === 'on'))}
          />
          <NotesFoldedRow i={i} folded={!!z.notesFolded} update={update} />
        </View>
      )}
      {z.type === 'keywords' && <KeywordsEditor i={i} zone={z} update={update} openModal={openModal} />}
      {z.type === 'apps' && <AppsEditor i={i} zone={z} update={update} openModal={openModal} />}
      {z.type === 'recent' && <RecentEditor i={i} zone={z} update={update} />}
      {z.type === 'clock' && <ClockEditor i={i} zone={z} update={update} />}
      {z.type === 'search' && <SearchEditor i={i} zone={z} update={update} openModal={openModal} />}
      {z.type === 'status' && <StatusEditor i={i} zone={z} update={update} />}
      {z.type === 'nav' && <NavEditor i={i} zone={z} update={update} openModal={openModal} />}
      {z.type === 'clips' && <ClipsEditor i={i} zone={z} update={update} openModal={openModal} ocrGlobal={ocrGlobal} />}
      {z.type === 'todo' && (
        <View>
          <Text style={ui.subLabel}>
            In a note, lasso something and tap “Dashboard To-do” to file it as a task. Its captured area is marked with a frame and an empty
            tick-box, so clips and to-dos are told apart on the note itself.
          </Text>
          <ClipsEditor i={i} zone={z} update={update} openModal={openModal} ocrGlobal={ocrGlobal} />
        </View>
      )}
      {z.type === 'toc' && <TocEditor i={i} zone={z} update={update} />}
      {z.type === 'relay' && <RelayEditor i={i} zone={z} update={update} />}
      {z.type === 'calendar' && <CalendarEditor i={i} zone={z} update={update} openModal={openModal} />}
      {z.type === 'calc' && <CalcEditor i={i} zone={z} update={update} />}
      {z.type === 'quick' && <QuickCreateEditor i={i} zone={z} update={update} openModal={openModal} />}
      {showHeight && <HeightRow i={i} zone={z} update={update} vmode={vmode} />}
      {columns > 1 && (
        <View>
          <Text style={ui.subLabel}>Width</Text>
          <Seg
            options={[
              {v: 'col', label: 'In its column'},
              {v: 'top', label: 'Full width, top'},
              {v: 'bottom', label: 'Full width, bottom'},
            ]}
            value={z.span ?? 'col'}
            onChange={v =>
              update(c => {
                const zz = c.zones[i] as ZoneCommon;
                if (v === 'top' || v === 'bottom') zz.span = v;
                else delete zz.span;
              })
            }
          />
        </View>
      )}
    </View>
  );
}

/** Height picker: the three presets plus "Custom", which reveals a px field with
 *  -/+ steppers (typing on e-ink is slow). A preset tap drops the custom value,
 *  so there is always exactly one height in force. */
function HeightRow({i, zone: z, update, vmode}: {i: number; zone: Zone; update: UP; vmode: 'masonry' | 'fixed'}) {
  const custom = typeof z.hpx === 'number';
  const [txt, setTxt] = useState(String(blockHeightPx(z)));
  // Follow the stored value when it changes elsewhere (preset tap, steppers) but
  // leave the field alone while a number is half-typed.
  useEffect(() => {
    if (typeof z.hpx === 'number') setTxt(String(z.hpx));
  }, [z.hpx]);
  const setPx = (n: number) =>
    update(c => void ((c.zones[i] as ZoneCommon).hpx = Math.min(MAX_BLOCK_PX, Math.max(MIN_BLOCK_PX, Math.round(n)))));
  // Commit as you type once the number is in range (the Supernote's handwriting
  // conversion doesn't reliably fire Done/blur, same reason as EditableTitle),
  // then clamp whatever is left in the field on Done / tap-away.
  // Debounced: committing on every key saved (and repainted) each in-range
  // prefix — typing 2500 drew a 25 px block on the way.
  const pxTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const clearPxTimer = () => {
    if (pxTimer.current) clearTimeout(pxTimer.current);
    pxTimer.current = null;
  };
  useEffect(() => clearPxTimer, []);
  const onType = (t: string) => {
    setTxt(t);
    clearPxTimer();
    const n = parseInt(t, 10);
    if (n >= MIN_BLOCK_PX && n <= MAX_BLOCK_PX) pxTimer.current = setTimeout(() => setPx(n), 700);
  };
  const commit = () => {
    clearPxTimer();
    const n = parseInt(txt, 10);
    if (Number.isFinite(n)) setPx(n);
    else setTxt(String(blockHeightPx(z))); // unreadable entry -> back to the live height
  };
  const step = (d: number) => setPx((parseInt(txt, 10) || blockHeightPx(z)) + d);
  return (
    <View>
      <Text style={ui.subLabel}>Height{vmode === 'masonry' ? ' (empty block)' : ' (Fixed mode: content scrolls inside)'}</Text>
      <Seg
        options={[
          {v: 'S', label: `Short (${BLOCK_HEIGHTS.S})`},
          {v: 'M', label: `Medium (${BLOCK_HEIGHTS.M})`},
          {v: 'L', label: `Tall (${BLOCK_HEIGHTS.L})`},
          {v: 'px', label: 'Custom px'},
        ]}
        value={custom ? 'px' : z.h ?? 'M'}
        onChange={v =>
          update(c => {
            const zc = c.zones[i] as ZoneCommon;
            if (v === 'px') zc.hpx = blockHeightPx(z); // start from the height on screen
            else {
              zc.h = v as BlockHeight;
              delete zc.hpx; // back to the preset
            }
          })
        }
      />
      {custom && (
        <View style={[ui.row, {alignItems: 'center'}]}>
          <Mini label="−" onPress={() => step(-10)} />
          <TextInput
            style={[ui.titleInput, {width: 90, marginHorizontal: 6}]}
            value={txt}
            keyboardType="numeric"
            returnKeyType="done"
            onChangeText={onType}
            onSubmitEditing={commit}
            onEndEditing={commit}
          />
          <Mini label="＋" onPress={() => step(10)} />
          <Text style={ui.subLabel}>
            {'  '}px ({MIN_BLOCK_PX}–{MAX_BLOCK_PX})
          </Text>
        </View>
      )}
    </View>
  );
}

// ===== per-zone editors ====================================================
type EditorProps<T extends Zone['type']> = {i: number; zone: Extract<Zone, {type: T}>; update: UP; openModal: (m: Modal) => void};

function ShortcutsEditor({i, zone, update, openModal}: EditorProps<'shortcuts'>) {
  return (
    <View>
      {zone.items.map((it, j) => (
        <View key={j} style={ui.itemRow}>
          <Text style={ui.itemText}>
            {it.kind === 'folder' ? '📁' : fileKindGlyph(it.path)} {it.label}
          </Text>
          <View style={ui.zoneRowBtns}>
            <Mini label="▲" onPress={() => update(c => moveItem((c.zones[i] as any).items, j, -1))} />
            <Mini label="▼" onPress={() => update(c => moveItem((c.zones[i] as any).items, j, 1))} />
            <Mini label="✕" onPress={() => update(c => void (c.zones[i] as any).items.splice(j, 1))} />
          </View>
        </View>
      ))}
      <Text style={ui.subLabel}>Layout</Text>
      <Seg
        options={[{v: 'list', label: 'List'}, {v: 'grid', label: 'Grid'}, {v: 'inline', label: 'Inline'}]}
        value={zone.display ?? 'list'}
        onChange={v => update(c => void ((c.zones[i] as any).display = v))}
      />
      <Btn
        label="＋ Add folder / note / PDF"
        small
        onPress={() =>
          openModal({
            kind: 'shortcuts',
            onDone: picks =>
              update(c => {
                const items = (c.zones[i] as any).items;
                for (const p of picks) {
                  if (p.kind === 'folder') items.push({kind: 'folder', label: basename(p.path), path: p.path});
                  else items.push({kind: 'note-last', label: noteTitle(p.path), path: p.path});
                }
              }),
          })
        }
      />
    </View>
  );
}

function FoldersEditor({i, folders, update, openModal, what}: {i: number; folders: string[]; update: UP; openModal: (m: Modal) => void; what: string}) {
  const empty = (folders ?? []).length === 0;
  return (
    <View>
      <Text style={ui.subLabel}>Folders to scan for {what}</Text>
      {empty && (
        <Text style={ui.empty}>
          No folder selected; the whole device is scanned at each refresh.
        </Text>
      )}
      {(folders ?? []).map((f, j) => (
        <View key={j} style={ui.itemRow}>
          <Text style={ui.itemText}>📁 {basename(f) || f}</Text>
          <Mini label="✕" onPress={() => update(c => void (c.zones[i] as any).folders.splice(j, 1))} />
        </View>
      ))}
      <Btn label="＋ Folders" onPress={() => openModal({kind: 'shortcuts', foldersOnly: true, onDone: picks => update(c => {const z = c.zones[i] as any; z.folders = z.folders ?? []; for (const p of picks) {if (!z.folders.includes(p.path)) z.folders.push(p.path);}})})} small />
    </View>
  );
}

function NoteSortRow({i, value, update}: {i: number; value: NoteSort; update: UP}) {
  return (
    <View style={{marginTop: 6}}>
      <Text style={ui.subLabel}>Note order</Text>
      <Seg
        options={[{v: 'recent', label: 'By date'}, {v: 'name', label: 'By name'}]}
        value={value}
        onChange={v => update(c => void ((c.zones[i] as any).noteSort = v))}
      />
    </View>
  );
}

/** Stars / Keywords: whether each notebook's group starts folded. Either way a
 *  tap on a notebook's name folds/unfolds it, and that choice is remembered. */
function NotesFoldedRow({i, folded, update}: {i: number; folded: boolean; update: UP}) {
  return (
    <View>
      <Text style={ui.subLabel}>Notebooks (tap a notebook's name to fold / unfold it)</Text>
      <Seg
        options={[
          {v: 'open', label: 'Expanded by default'},
          {v: 'folded', label: 'Folded by default'},
        ]}
        value={folded ? 'folded' : 'open'}
        onChange={v => update(c => void ((c.zones[i] as any).notesFolded = v === 'folded'))}
      />
    </View>
  );
}

function KeywordsEditor({i, zone, update, openModal}: EditorProps<'keywords'>) {
  const specific = (zone.keywords?.length ?? 0) > 0;
  return (
    <View>
      <FoldersEditor i={i} folders={zone.folders} update={update} openModal={openModal} what="keywords" />
      <NoteSortRow i={i} value={zone.noteSort ?? 'recent'} update={update} />
      <View style={{marginTop: 6}}>
        <Text style={ui.subLabel}>Group by</Text>
        <Seg options={[{v: 'keyword', label: 'Keyword'}, {v: 'note', label: 'Note'}]} value={zone.sort} onChange={v => update(c => void ((c.zones[i] as any).sort = v))} />
        <Text style={ui.subLabel}>View</Text>
        <Seg
          options={[{v: 'list', label: 'List'}, {v: 'inline', label: 'Inline'}, {v: 'byfolder', label: 'By folder'}]}
          value={zone.display ?? 'list'}
          onChange={v => update(c => void ((c.zones[i] as any).display = v as KeywordDisplay))}
        />
        {(zone.sort === 'note' || zone.display === 'byfolder') && (
          <NotesFoldedRow i={i} folded={!!zone.notesFolded} update={update} />
        )}
      </View>
      <Text style={ui.subLabel}>Keywords: {specific ? 'selected' : 'all'}</Text>
      {(zone.keywords ?? []).map((kw, j) => (
        <View key={j} style={ui.itemRow}>
          <Text style={ui.itemText}>#{kw}</Text>
          <Mini label="✕" onPress={() => update(c => void (c.zones[i] as any).keywords.splice(j, 1))} />
        </View>
      ))}
      <View style={ui.row}>
        <Btn label="＋ Keyword" onPress={() => openModal({kind: 'kw', folders: zone.folders ?? [], onPick: kw => update(c => {const z = c.zones[i] as any; z.keywords = z.keywords ?? []; if (!z.keywords.includes(kw)) z.keywords.push(kw);})})} small />
        {specific && <Btn label="Show all" onPress={() => update(c => void ((c.zones[i] as any).keywords = []))} small />}
      </View>
    </View>
  );
}

function AppsEditor({i, zone, update, openModal}: EditorProps<'apps'>) {
  return (
    <View>
      <Text style={ui.subLabel}>Layout</Text>
      <Seg
        options={[{v: 'inline', label: 'Inline'}, {v: 'grid', label: 'Grid'}, {v: 'list', label: 'List'}]}
        value={zone.display ?? 'inline'}
        onChange={v => update(c => void ((c.zones[i] as any).display = v))}
      />
      {zone.apps.map((a, j) => (
        <View key={j} style={ui.itemRow}>
          <Text style={ui.itemText}>{a.label}</Text>
          <View style={ui.zoneRowBtns}>
            <Mini label="▲" onPress={() => update(c => moveItem((c.zones[i] as any).apps, j, -1))} />
            <Mini label="▼" onPress={() => update(c => moveItem((c.zones[i] as any).apps, j, 1))} />
            <Mini label="✕" onPress={() => update(c => void (c.zones[i] as any).apps.splice(j, 1))} />
          </View>
        </View>
      ))}
      <Btn label="＋ Apps" onPress={() => openModal({kind: 'apps', onDone: as => update(c => {const z = c.zones[i] as any; for (const a of as) {if (!z.apps.some((x: any) => x.component === a.component)) z.apps.push(a);}})})} small />
    </View>
  );
}

// ===== schematic snapshot / preview ========================================
type MiniZ = {type: Zone['type']; title?: string; col?: number; span?: 'top' | 'bottom'};
const sampleZones: MiniZ[] = [
  {type: 'shortcuts', title: 'Shortcuts'},
  {type: 'stars', title: 'Stars'},
  {type: 'keywords', title: 'Keywords'},
  {type: 'apps', title: 'Apps'},
];

function Snap({on, label, width, onPress, children}: {on: boolean; label: string; width: number; onPress: () => void; children: React.ReactNode}) {
  return (
    <TouchableOpacity style={[ui.snap, {width: width + 16}, on && ui.snapOn]} onPress={onPress}>
      <View style={{alignItems: 'center'}}>{children}</View>
      <Text style={[ui.snapLabel, on && ui.snapLabelOn]}>{label}</Text>
    </TouchableOpacity>
  );
}

/** A schematic portrait mini-page: real page shape, labelled zone boxes. */
function MiniPage({theme, cols, zones, width, grow, corners}: {theme: Theme; cols: number; zones: MiniZ[]; width: number; grow?: boolean; corners?: number}) {
  const height = Math.round((width * 4) / 3);
  const columns: MiniZ[][] = Array.from({length: cols}, () => []);
  // Full-width blocks (span) sit above / below the columns, as on the dashboard.
  const span = (z: MiniZ) => (cols > 1 ? z.span : undefined);
  zones.forEach((z, i) => {
    if (span(z)) return;
    const c = typeof z.col === 'number' ? Math.max(0, Math.min(cols - 1, z.col)) : i % cols;
    columns[c].push(z);
  });
  const band = (where: 'top' | 'bottom') =>
    zones.filter(z => span(z) === where).map((z, zi) => <MiniZone key={where + zi} theme={theme} label={z.title || z.type} corners={corners} />);
  return (
    // Page height is a MINIMUM: when the blocks don't fit, the page grows rather
    // than letting a long column run under the bottom full-width band. flexGrow
    // (not flex: 1, whose 0 basis ignores the content) keeps the columns at their
    // real height, so the bottom band always sits below the longest column.
    <View style={[ui.miniPage, grow ? {width, minHeight: height} : {width, height}]}>
      <Text style={ui.miniPageTitle}>SuperDashboard</Text>
      {zones.length === 0 && <Text style={{fontSize: 9, color: '#999', marginTop: 6}}>empty: add sections</Text>}
      {band('top')}
      <View style={{flexDirection: 'row', flexGrow: 1}}>
        {columns.map((col, ci) => (
          <View key={ci} style={{flex: 1, marginRight: ci < cols - 1 ? 4 : 0}}>
            {col.map((z, zi) => (
              <MiniZone key={zi} theme={theme} label={z.title || z.type} corners={corners} />
            ))}
          </View>
        ))}
      </View>
      {band('bottom')}
    </View>
  );
}

// Thumbnails draw at ~0.6x the dashboard's corner radius (boxed 8→5, card 12→6).
const miniRadius = (corners: number | undefined, fallback: number) => (corners === undefined ? fallback : Math.round(corners * 0.6));

function MiniZone({theme, label, corners}: {theme: Theme; label: string; corners?: number}) {
  const lines = (
    <>
      <View style={ui.mzLine} />
      <View style={[ui.mzLine, {width: '65%'}]} />
    </>
  );
  if (theme === 'boxed') {
    return (
      <View style={[ui.mzBoxed, {borderRadius: miniRadius(corners, 5)}]}>
        <View style={ui.mzCap}>
          <Text style={ui.mzCapText} numberOfLines={1}>{label}</Text>
        </View>
        <View style={ui.mzBody}>{lines}</View>
      </View>
    );
  }
  if (theme === 'ledger') {
    return (
      <View style={ui.mzLedger}>
        <View style={ui.mzRule} />
        <Text style={ui.mzLabelText} numberOfLines={1}>{label.toUpperCase()}</Text>
        {lines}
      </View>
    );
  }
  if (theme === 'grid' || theme === 'gridgray') {
    const line = theme === 'gridgray' ? '#888888' : '#000000';
    return (
      <View style={{borderWidth: StyleSheet.hairlineWidth, borderColor: line, borderRadius: miniRadius(corners, 3), marginBottom: 6}}>
        <View style={{borderBottomWidth: StyleSheet.hairlineWidth, borderColor: line, paddingHorizontal: 4, paddingVertical: 2}}>
          <Text style={{fontSize: 8, fontWeight: '700', color: line}} numberOfLines={1}>{label.toUpperCase()}</Text>
        </View>
        <View style={{padding: 4}}>{lines}</View>
      </View>
    );
  }
  if (theme === 'compact') {
    return (
      <View style={{marginBottom: 6}}>
        <Text style={[ui.mzLabelText, {borderBottomWidth: 1, borderColor: '#000', paddingBottom: 1, marginBottom: 3}]} numberOfLines={1}>{label}</Text>
        {lines}
      </View>
    );
  }
  if (theme === 'card') {
    return (
      <View style={{borderWidth: 1, borderColor: '#000', borderRadius: miniRadius(corners, 6), backgroundColor: '#eeeeec', padding: 5, marginBottom: 6}}>
        <Text style={ui.mzLabelText} numberOfLines={1}>{label}</Text>
        {lines}
      </View>
    );
  }
  if (theme === 'minimal') {
    return (
      <View style={{marginBottom: 9}}>
        <Text style={[ui.mzLabelText, {color: '#aaaaaa', fontWeight: '400'}]} numberOfLines={1}>{label}</Text>
        {lines}
      </View>
    );
  }
  if (theme === 'underline') {
    return (
      <View style={{marginBottom: 8}}>
        <Text style={[ui.mzLabelText, {borderBottomWidth: 2.5, borderColor: '#000', paddingBottom: 2, marginBottom: 4}]} numberOfLines={1}>{label.toUpperCase()}</Text>
        {lines}
      </View>
    );
  }
  return (
    <View style={ui.mzAiry}>
      <Text style={[ui.mzLabelText, {color: '#666666'}]} numberOfLines={1}>{label.toUpperCase()}</Text>
      {lines}
    </View>
  );
}

// ===== segmented control ===================================================
function Seg({options, value, onChange}: {options: {v: string; label: string}[]; value: string; onChange: (v: string) => void}) {
  return (
    <View style={ui.row}>
      {options.map(o => (
        <TouchableOpacity key={o.v} style={[ui.choice, {marginRight: 6, marginBottom: 6, paddingVertical: 7, paddingHorizontal: 11}, value === o.v && ui.choiceOn]} onPress={() => onChange(o.v)}>
          <Text style={[ui.choiceText, {fontSize: 13}, value === o.v && ui.choiceTextOn]}>{o.label}</Text>
        </TouchableOpacity>
      ))}
    </View>
  );
}

/** Narrowest room (dp) a block's name may get beside its controls before the
 *  name moves to its own line: enough for an icon and ~8 characters. */
const NAME_MIN_W = 110;

/** One Look → Spacing line: "Default" (the design's or the plugin's), or a px
 *  value set with − / ＋ (4 px steps). */
/** A text size: S / M / L / XL, or a size typed in px (− / ＋ by 1 px, or the
 *  field: saved on Done or when it loses focus). A typed size unselects the
 *  letters; a letter clears the typed size. */
function SizeRow({
  scale,
  px,
  base,
  range,
  onScale,
  onPx,
}: {
  scale: TextScale;
  px?: number;
  base: number;
  range: readonly [number, number];
  onScale: (s: TextScale) => void;
  onPx: (v: number) => void;
}) {
  const shown = px ?? Math.round(base * TEXT_SCALE[scale]);
  const [t, setT] = useState(String(shown));
  const focused = useRef(false);
  useEffect(() => {
    if (!focused.current) setT(String(shown));
  }, [shown]);
  const commit = (v: number) => {
    if (!isFinite(v)) return setT(String(shown));
    const c = Math.max(range[0], Math.min(range[1], Math.round(v)));
    setT(String(c));
    if (c !== shown || px === undefined) onPx(c);
  };
  return (
    <View style={[ui.row, {alignItems: 'center', flexWrap: 'wrap'}]}>
      {(['S', 'M', 'L', 'XL'] as TextScale[]).map(sz => {
        const on = px === undefined && scale === sz;
        return (
          <TouchableOpacity key={sz} style={[ui.choice, on && ui.choiceOn]} onPress={() => onScale(sz)}>
            <Text style={[ui.choiceText, {fontSize: sz === 'S' ? 13 : sz === 'M' ? 15 : sz === 'L' ? 18 : 22}, on && ui.choiceTextOn]}>{sz}</Text>
          </TouchableOpacity>
        );
      })}
      <View style={{flexDirection: 'row', alignItems: 'center', marginLeft: 10}}>
        <Mini label="−" onPress={() => commit(shown - 1)} />
        <TextInput
          style={[ui.titleInput, {width: 64, textAlign: 'center', marginHorizontal: 6, paddingVertical: 4}, px !== undefined && {borderWidth: 2}]}
          value={t}
          keyboardType="numeric"
          onChangeText={setT}
          onFocus={() => (focused.current = true)}
          onEndEditing={() => {
            focused.current = false;
            commit(parseInt(t, 10));
          }}
          onSubmitEditing={() => commit(parseInt(t, 10))}
        />
        <Text style={ui.itemText}>px</Text>
        <Mini label="＋" onPress={() => commit(shown + 1)} />
      </View>
    </View>
  );
}

function SpacingRow({label, value, fallback, start, onChange}: {label: string; value?: number; fallback: string; start: number; onChange: (v: number | undefined) => void}) {
  const step = (d: number) => onChange(Math.max(0, Math.min(MAX_SPACING, (value ?? start) + d)));
  return (
    <View style={[ui.row, {alignItems: 'center', flexWrap: 'wrap', marginTop: 6}]}>
      <Text style={[ui.itemText, {width: 150}]}>{label}</Text>
      <Mini label="−" onPress={() => step(-4)} />
      <Text style={[ui.itemText, {marginHorizontal: 10, minWidth: 60, textAlign: 'center'}]}>{value === undefined ? 'default' : `${value} px`}</Text>
      <Mini label="＋" onPress={() => step(4)} />
      {value !== undefined ? (
        <Mini label="Default" onPress={() => onChange(undefined)} />
      ) : (
        <Text style={[ui.subLabel, {marginLeft: 10}]}>({fallback})</Text>
      )}
    </View>
  );
}

const Mini = ({label, onPress, big}: {label: string; onPress: () => void; big?: boolean}) => (
  <TouchableOpacity style={[ui.miniBtn, big && ui.miniBtnBig]} onPress={onPress}>
    <Text style={[ui.miniBtnText, big && ui.miniBtnTextBig]}>{label}</Text>
  </TouchableOpacity>
);

/**
 * Inline title editor. ✎ turns the title into a field; committing happens on the
 * keyboard's Done key OR when the field loses focus; NOT via a button (on the
 * Supernote the on-screen keyboard covers an inline button, which looked frozen).
 * It ALSO auto-saves (debounced) on every change: handwriting a name and letting
 * the Supernote convert it to text does not always fire Done or a clean blur, so
 * without this the converted name would silently be lost.
 */
// Keyboard trace: a user reported the keyboard only "flashing" when renaming a
// block (v2.1.9, fine on v2.1.3). Logs focus/blur and keyboard show/hide so the
// order against [state]/[bub] lines shows what takes the focus away.
function kbLog(m: string) {
  DashboardNative?.appendLog?.('[kb] ' + m).catch(() => {});
}
Keyboard.addListener('keyboardDidShow', () => kbLog('keyboard shown'));
Keyboard.addListener('keyboardDidHide', () => kbLog('keyboard hidden'));

function EditableTitle({value, onSave}: {value: string; onSave: (t: string) => void}) {
  const [editing, setEditing] = useState(false);
  useEffect(() => kbLog(`title editor ${editing ? 'opened' : 'closed'}`), [editing]);
  const [t, setT] = useState(value);
  useEffect(() => setT(value), [value]);

  const saveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const clearTimer = () => {
    if (saveTimer.current) {
      clearTimeout(saveTimer.current);
      saveTimer.current = null;
    }
  };
  useEffect(() => clearTimer, []); // clear on unmount

  const onChange = (next: string) => {
    setT(next);
    clearTimer();
    saveTimer.current = setTimeout(() => onSave(next.trim()), 700); // keep editing open; just persist
  };

  const commit = () => {
    clearTimer();
    onSave(t.trim());
    setEditing(false);
  };

  if (!editing) {
    return (
      <View style={[ui.row, {alignItems: 'center', marginTop: 2, marginBottom: 4}]}>
        <Text style={ui.subLabel}>Title to display: </Text>
        <Text style={[ui.itemText, {fontWeight: '600', marginRight: 6, color: value ? '#000000' : '#999999'}]}>
          {value || '(no title: hidden)'}
        </Text>
        <Mini label="✎ edit" onPress={() => {setT(value); setEditing(true);}} />
      </View>
    );
  }
  return (
    <View style={{marginTop: 2, marginBottom: 4}}>
      <Text style={ui.subLabel}>Title (saves as you type; Done or tap away also saves)</Text>
      <TextInput
        style={ui.titleInput}
        value={t}
        onChangeText={onChange}
        autoFocus
        autoCapitalize="none"
        autoCorrect={false}
        returnKeyType="done"
        blurOnSubmit
        onSubmitEditing={commit}
        onEndEditing={() => {
          kbLog('title input: end editing');
          commit();
        }}
        onFocus={() => kbLog('title input: focus')}
        onBlur={() => kbLog('title input: blur')}
      />
    </View>
  );
}


// ===== modals ==============================================================
function ModalHost({modal, close}: {modal: NonNullable<Modal>; close: () => void}) {
  if (modal.kind === 'shortcuts') return <ShortcutBrowser foldersOnly={modal.foldersOnly} onDone={p => {modal.onDone(p); close();}} onClose={close} />;
  if (modal.kind === 'folder') return <FolderPicker start={modal.start} onPick={f => {modal.onPick(f); close();}} onClose={close} />;
  if (modal.kind === 'apps') return <AppPickerModal onDone={as => {modal.onDone(as); close();}} onClose={close} />;
  if (modal.kind === 'kw') return <KeywordPicker folders={modal.folders} onPick={k => {modal.onPick(k); close();}} onClose={close} />;
  return <ProfilesModal cfg={modal.cfg} onLoad={c => {modal.onLoad(c); close();}} onClose={close} />;
}

/** Save the current config under a name, or reload a saved one. Guards against
 *  an accidental Reset wiping a setup you liked. */
function ProfilesModal({cfg, onLoad, onClose}: {cfg: DashboardConfig; onLoad: (c: DashboardConfig) => void; onClose: () => void}) {
  const [names, setNames] = useState<string[]>([]);
  const [newName, setNewName] = useState('');
  const [status, setStatus] = useState('');
  const reload = () => listProfiles().then(setNames);
  useEffect(() => {reload();}, []);

  const doSave = async () => {
    const n = newName.trim();
    if (!n) return;
    await saveProfile(n, cfg);
    setNewName('');
    setStatus(`saved “${n}”`);
    reload();
  };
  const doLoad = async (n: string) => {
    const c = await loadProfile(n);
    if (c) onLoad(c);
  };
  const doDelete = async (n: string) => {
    await deleteProfile(n);
    setStatus(`deleted “${n}”`);
    reload();
  };

  return (
    <View style={ui.container}>
      <View style={ui.header}>
        <Text style={ui.wizTitle}>Save / load configuration</Text>
        <TouchableOpacity style={ui.iconBtn} onPress={onClose}>
          <Text style={ui.iconText}>✕</Text>
        </TouchableOpacity>
      </View>
      <Text style={ui.hint}>Save the current dashboard under a name, then reload it anytime (e.g. after a Reset).</Text>

      <Text style={ui.subLabel}>Save current as…</Text>
      <View style={ui.row}>
        <TextInput
          style={[ui.titleInput, {flex: 1, minWidth: 160}]}
          value={newName}
          placeholder="profile name"
          placeholderTextColor="#999999"
          onChangeText={setNewName}
          onSubmitEditing={doSave}
          returnKeyType="done"
        />
        <Btn label="Save" onPress={doSave} small />
      </View>

      <Text style={ui.subLabel}>Saved profiles</Text>
      {names.length === 0 && <Text style={ui.empty}>(none yet)</Text>}
      <ScrollView style={ui.pickerFull}>
        {names.map(n => (
          <View key={n} style={ui.pickerRow}>
            <Text style={ui.pickerRowText}>{n}</Text>
            <View style={ui.zoneRowBtns}>
              <Mini label="Load" onPress={() => doLoad(n)} />
              <Mini label="✕" onPress={() => doDelete(n)} />
            </View>
          </View>
        ))}
      </ScrollView>
      {status ? <Text style={ui.status}>{status}</Text> : null}
    </View>
  );
}

const STORAGE_ROOT = '/storage/emulated/0';
const NOTE_START = STORAGE_ROOT + '/Note';

async function listDirSorted(d: string): Promise<any[]> {
  try {
    let list: any[] = (await DashboardNative.listDir(d)) ?? [];
    if (!d.startsWith(STORAGE_ROOT)) list = list.filter(e => !(e.isDir && SD_SYSTEM_DIR.test(e.name)));
    list.sort((a, b) => (a.isDir === b.isDir ? a.name.localeCompare(b.name) : a.isDir ? -1 : 1));
    return list;
  } catch {
    return [];
  }
}
const isOpenableFile = (name: string) => /\.(note|pdf|epub|docx)$/i.test(name);
const fileGlyph = (name: string) =>
  /\.pdf$/i.test(name) ? '📕 ' : /\.epub$/i.test(name) ? '📗 ' : /\.docx$/i.test(name) ? '📝 ' : /\.note$/i.test(name) ? '📄 ' : '   ';

/** Directory-navigation state for the browser modal: stays within the storage
 *  volume it is on (internal or an SD card); `roots` lets the UI switch volume. */
function useDirBrowser(start = NOTE_START) {
  const [dir, setDir] = useState(start);
  const [entries, setEntries] = useState<any[]>([]);
  const [roots, setRoots] = useState<StorageRoot[]>([{label: 'Internal', root: STORAGE_ROOT}]);
  const load = async (d: string) => {setEntries(await listDirSorted(d)); setDir(d);};
  useEffect(() => {
    // A folder that doesn't exist yet (a month folder, say) opens on its parent.
    DashboardNative.fileExists(start)
      .catch(() => false)
      .then((ok: boolean) => load(ok ? start : start === NOTE_START ? NOTE_START : start.substring(0, start.lastIndexOf('/')) || NOTE_START));
    storageRoots().then(setRoots);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const root = roots.find(r => dir === r.root || dir.startsWith(r.root + '/'))?.root ?? STORAGE_ROOT;
  const parent = dir.substring(0, dir.lastIndexOf('/'));
  const up = () => load(parent.length >= root.length ? parent : root);
  return {dir, entries, load, up, atRoot: dir === root, roots, root};
}

/**
 * Multi-select browser for shortcuts and scan folders. Navigate anywhere; tap
 * notes/PDFs/EPUBs to (de)select (foldersOnly greys them out), tap ＋ to add a
 * folder, then Save adds them all at once.
 */
function ShortcutBrowser({foldersOnly, onDone, onClose}: {foldersOnly?: boolean; onDone: (picks: Pick[]) => void; onClose: () => void}) {
  const {dir, entries, load, up, atRoot, roots, root} = useDirBrowser();
  const [picks, setPicks] = useState<Pick[]>([]);
  const has = (path: string) => picks.some(p => p.path === path);
  const toggle = (kind: 'folder' | 'file', path: string) =>
    setPicks(ps => (ps.some(p => p.path === path) ? ps.filter(p => p.path !== path) : [...ps, {kind, path}]));

  return (
    <View style={ui.container}>
      <View style={ui.header}>
        <Text style={ui.wizTitle}>{foldersOnly ? 'Add folders' : 'Add shortcuts'}</Text>
        <View style={ui.headerBtns}>
          <TouchableOpacity style={ui.navBtn} onPress={onClose}>
            <Text style={ui.navBtnText}>✕ Cancel</Text>
          </TouchableOpacity>
          <TouchableOpacity style={[ui.navBtn, ui.navBtnPri, {marginLeft: 8}]} onPress={() => onDone(picks)}>
            <Text style={[ui.navBtnText, ui.navBtnTextPri]}>Save ({picks.length})</Text>
          </TouchableOpacity>
        </View>
      </View>
      {roots.length > 1 && (
        <View style={ui.row}>
          {roots.map(r => (
            <Btn key={r.root} label={(r.root === root ? '● ' : '') + r.label} onPress={() => load(r.root)} small />
          ))}
        </View>
      )}
      <View style={ui.row}>
        <Btn label="⬆" onPress={up} disabled={atRoot} small />
        <Btn label={has(dir) ? '✓ this folder added' : '＋ Add this folder'} onPress={() => toggle('folder', dir)} small />
      </View>
      <Text style={ui.zoneMeta}>{dir}</Text>
      <ScrollView style={ui.pickerFull}>
        {entries.map((e, i) => {
          const selectable = !foldersOnly && !e.isDir && isOpenableFile(e.name);
          const selected = has(e.path);
          return (
            <View key={i} style={[ui.pickerRow, selected && ui.pickerRowSel]}>
              <TouchableOpacity
                style={{flex: 1}}
                onPress={() => (e.isDir ? load(e.path) : selectable ? toggle('file', e.path) : undefined)}>
                <Text style={[ui.pickerRowText, !e.isDir && !selectable && {color: '#aaa'}]}>
                  {selected ? '✓ ' : e.isDir ? '📁 ' : fileGlyph(e.name)}
                  {e.name}
                </Text>
              </TouchableOpacity>
              {e.isDir && (
                <TouchableOpacity style={ui.pickerAdd} onPress={() => toggle('folder', e.path)}>
                  <Text style={ui.miniBtnText}>{selected ? '✓' : '＋'}</Text>
                </TouchableOpacity>
              )}
            </View>
          );
        })}
      </ScrollView>
    </View>
  );
}

function AppPickerModal({onDone, onClose}: {onDone: (apps: {label: string; component: string}[]) => void; onClose: () => void}) {
  const [all, setAll] = useState<{label: string; component: string}[] | null>(null);
  const [picks, setPicks] = useState<{label: string; component: string}[]>([]);
  const has = (component: string) => picks.some(p => p.component === component);
  const toggle = (a: {label: string; component: string}) =>
    setPicks(ps => (ps.some(p => p.component === a.component) ? ps.filter(p => p.component !== a.component) : [...ps, a]));
  const showAll = async () => {
    try {
      const list: any[] = await DashboardNative.listLaunchableApps();
      const parsed = list
        .map((s: any) => ({label: s.label ?? String(s), component: s.component as string}))
        .filter(a => a.component && !APP_BLOCK.test(a.component));
      parsed.sort((a, b) => a.label.localeCompare(b.label));
      setAll(parsed);
    } catch {
      setAll([]);
    }
  };
  const appRow = (a: {label: string; component: string}, key: string) => (
    <TouchableOpacity key={key} style={has(a.component) ? ui.pickerRowSel : undefined} onPress={() => toggle(a)}>
      <Text style={ui.pickerItem}>
        {has(a.component) ? '✓ ' : '   '}
        {a.label}
      </Text>
    </TouchableOpacity>
  );
  return (
    <View style={ui.container}>
      <View style={ui.header}>
        <Text style={ui.wizTitle}>Add apps</Text>
        <View style={ui.headerBtns}>
          <TouchableOpacity style={ui.navBtn} onPress={onClose}>
            <Text style={ui.navBtnText}>✕ Cancel</Text>
          </TouchableOpacity>
          <TouchableOpacity style={[ui.navBtn, ui.navBtnPri, {marginLeft: 8}]} onPress={() => onDone(picks)}>
            <Text style={[ui.navBtnText, ui.navBtnTextPri]}>Save ({picks.length})</Text>
          </TouchableOpacity>
        </View>
      </View>
      {!all && (
        <View style={ui.row}>
          <Btn label="Show all apps" onPress={showAll} small />
        </View>
      )}
      <ScrollView style={ui.pickerFull}>
        <Text style={ui.subLabel}>Supernote apps</Text>
        {CURATED_APPS.map((a, i) => appRow(a, String(i)))}
        {all && <Text style={ui.subLabel}>All apps</Text>}
        {all?.map((a, i) => appRow(a, 'a' + i))}
      </ScrollView>
    </View>
  );
}

function KeywordPicker({folders, onPick, onClose}: {folders: string[]; onPick: (k: string) => void; onClose: () => void}) {
  const [kws, setKws] = useState<string[] | null>(null);
  useEffect(() => {
    scanKeywords(folders)
      .then(r => setKws([...new Set(r.hits.map(h => h.keyword))].sort()))
      .catch(() => setKws([]));
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <View style={ui.container}>
      <Text style={ui.wizTitle}>Pick a keyword</Text>
      <Btn label="✕ cancel" onPress={onClose} small />
      {!kws && <Text style={ui.hint}>scanning…</Text>}
      <ScrollView style={ui.pickerFull}>
        {kws?.length === 0 && <Text style={ui.empty}>No keyword found in these folders.</Text>}
        {kws?.map((k, i) => (
          <TouchableOpacity key={i} onPress={() => onPick(k)}>
            <Text style={ui.pickerItem}>#{k}</Text>
          </TouchableOpacity>
        ))}
      </ScrollView>
    </View>
  );
}

// ===== helpers =============================================================
function moveItem(arr: any[], i: number, dir: number) {
  const j = i + dir;
  if (j < 0 || j >= arr.length) return;
  const [x] = arr.splice(i, 1);
  arr.splice(j, 0, x);
}
const TITLE_STYLE_NAMES = ['black', 'gray/white', 'gray/black', 'shadow']; // Title.style 1..4
function TocEditor({i, zone, update}: {i: number; zone: Extract<Zone, {type: 'toc'}>; update: UP}) {
  const on = !!zone.indentByStyle;
  const levels = zone.titleLevels ?? [1, 2, 3, 4]; // normalizeZone guarantees length 4, values 1..4
  return (
    <View>
      <Text style={ui.subLabel}>Shows the headings of the note open behind the dashboard; tap one to jump to its page. OCR runs once per note (cached).</Text>
      <HeadingIndexPanel />
      <Text style={ui.subLabel}>Indent by title level</Text>
      <Seg
        options={[{v: 'off', label: 'Off'}, {v: 'on', label: 'On'}]}
        value={on ? 'on' : 'off'}
        onChange={v => update(c => void ((c.zones[i] as any).indentByStyle = v === 'on'))}
      />
      {on && (
        <View style={{marginTop: 4}}>
          <Text style={ui.subLabel}>Which indent level each title style means</Text>
          {TITLE_STYLE_NAMES.map((nm, k) => (
            <View key={k} style={{marginTop: 4}}>
              <Text style={ui.subLabel}>
                Style {k + 1} ({nm}) → level
              </Text>
              <Seg
                options={[{v: '1', label: '1'}, {v: '2', label: '2'}, {v: '3', label: '3'}, {v: '4', label: '4'}]}
                value={String(levels[k])}
                onChange={v =>
                  update(c => {
                    const z = c.zones[i] as any;
                    const arr = [...(z.titleLevels ?? [1, 2, 3, 4])];
                    arr[k] = Number(v);
                    z.titleLevels = arr;
                  })
                }
              />
            </View>
          ))}
        </View>
      )}
    </View>
  );
}
function RelayEditor({i, zone, update}: {i: number; zone: Extract<Zone, {type: 'relay'}>; update: UP}) {
  return (
    <View>
      <Text style={ui.subLabel}>
        Shows your Supernote to-dos as exported by the Relay app (macOS) to MyStyle/Plugins/Relay/relay-tasks.json. Read-only; nothing leaves the
        device. Needs MyStyle ticked in the Supernote's sync folders.
      </Text>
      <Text style={ui.subLabel}>Group open tasks by</Text>
      <Seg
        options={[{v: 'due', label: 'Due date'}, {v: 'list', label: 'List'}]}
        value={zone.groupBy ?? 'due'}
        onChange={v => update(c => void ((c.zones[i] as any).groupBy = v))}
      />
      <Text style={ui.subLabel}>Task notes (details)</Text>
      <Seg
        options={[{v: 'off', label: 'Hide'}, {v: 'on', label: 'Show'}]}
        value={zone.showDetail ? 'on' : 'off'}
        onChange={v => update(c => void ((c.zones[i] as any).showDetail = v === 'on'))}
      />
    </View>
  );
}
/** Default Recent titles, in the order all / notes / docs. */
const RECENT_TITLES = ['Recent', 'Recent notes', 'Recent documents'];

function RecentEditor({i, zone, update}: {i: number; zone: Extract<Zone, {type: 'recent'}>; update: UP}) {
  return (
    <View>
      <Text style={ui.subLabel}>Show</Text>
      <Seg
        options={[{v: 'all', label: 'All'}, {v: 'notes', label: 'Notes'}, {v: 'docs', label: 'Documents'}]}
        value={zone.show ?? 'all'}
        onChange={v =>
          update(c => {
            const z = c.zones[i] as Extract<Zone, {type: 'recent'}>;
            z.show = v === 'all' ? undefined : (v as RecentShow);
            // A title still at a default follows the choice; a custom one is kept.
            if (z.title === undefined || RECENT_TITLES.includes(z.title)) z.title = RECENT_TITLES[['all', 'notes', 'docs'].indexOf(v)];
          })
        }
      />
      <Text style={ui.subLabel}>How many recent files to show (up to {RECENT_MAX}; some firmware only tracks the last 8 opened)</Text>
      <Seg
        options={[{v: '4', label: '4'}, {v: '8', label: '8'}, {v: '12', label: '12'}, {v: '16', label: '16'}, {v: '20', label: '20'}]}
        value={String(zone.count ?? RECENT_DEFAULT)}
        onChange={v => update(c => void ((c.zones[i] as any).count = Number(v)))}
      />
      <Text style={ui.subLabel}>Layout</Text>
      <Seg
        options={[{v: 'list', label: 'List'}, {v: 'grid', label: 'Grid'}, {v: 'inline', label: 'Inline'}]}
        value={zone.display ?? 'list'}
        onChange={v => update(c => void ((c.zones[i] as any).display = v))}
      />
    </View>
  );
}

/** Pick ONE folder: browse into it, then "Use this folder" (the folder shown). */
function FolderPicker({start, onPick, onClose}: {start?: string; onPick: (path: string) => void; onClose: () => void}) {
  const {dir, entries, load, up, atRoot, roots, root} = useDirBrowser(start || NOTE_START);
  const folders = entries.filter(e => e.isDir);
  return (
    <View style={ui.container}>
      <View style={ui.header}>
        <Text style={ui.wizTitle}>Choose a folder</Text>
        <View style={ui.headerBtns}>
          <TouchableOpacity style={ui.navBtn} onPress={onClose}>
            <Text style={ui.navBtnText}>✕ Cancel</Text>
          </TouchableOpacity>
          <TouchableOpacity style={[ui.navBtn, ui.navBtnPri, {marginLeft: 8}]} onPress={() => onPick(dir.replace(/\/+$/, ''))}>
            <Text style={[ui.navBtnText, ui.navBtnTextPri]}>✓ Use this folder</Text>
          </TouchableOpacity>
        </View>
      </View>
      {roots.length > 1 && (
        <View style={ui.row}>
          {roots.map(r => (
            <Btn key={r.root} label={(r.root === root ? '● ' : '') + r.label} onPress={() => load(r.root)} small />
          ))}
        </View>
      )}
      <View style={ui.row}>
        <Btn label="⬆ Up" onPress={up} disabled={atRoot} small />
      </View>
      <Text style={[ui.itemText, {fontWeight: '600'}]}>📁 {dir.replace(STORAGE_ROOT + '/', '') || 'Internal storage'}</Text>
      <ScrollView style={ui.pickerFull}>
        {folders.length === 0 && <Text style={[ui.empty, {padding: 10}]}>(no sub-folder)</Text>}
        {folders.map((e, i) => (
          <TouchableOpacity key={i} style={ui.pickerRow} onPress={() => load(e.path)}>
            <Text style={ui.pickerRowText}>📁 {e.name}</Text>
          </TouchableOpacity>
        ))}
      </ScrollView>
    </View>
  );
}

function newZone(type: Zone['type']): Zone {
  if (type === 'shortcuts') return {type, title: 'Shortcuts', items: []};
  if (type === 'stars') return {type, title: 'Stars', folders: [], noteSort: 'recent'};
  if (type === 'keywords') return {type, title: 'Keywords', folders: [], sort: 'keyword', display: 'list', noteSort: 'recent'};
  if (type === 'recent') return {type, title: 'Recent', count: RECENT_DEFAULT, display: 'list'};
  if (type === 'clock') return {type, title: 'Clock', style: 'large', hour24: true};
  if (type === 'search') return {type, title: 'Search'};
  if (type === 'status') return {type, title: 'Device', battery: true, storage: true, stats: true};
  if (type === 'nav') return {type, title: 'Files', root: '/storage/emulated/0/Note'};
  if (type === 'clips') return {type, title: 'Clips', folders: [], labels: [], display: 'grid'};
  if (type === 'todo') return {type, title: 'To-do', folders: [], labels: [], display: 'list'};
  if (type === 'toc') return {type, title: 'Contents', indentByStyle: false, titleLevels: [1, 2, 3, 4]};
  if (type === 'relay') return {type, title: 'Relay tasks', groupBy: 'due', showDetail: false};
  if (type === 'calendar') return {type, title: 'Calendar', weekStart: 'auto', weekNum: 'off', dayNames: 'letter', today: 'fill', weekendGrey: true, otherMonths: true};
  if (type === 'calc') return {type, title: 'Calculator', decimal: 'auto'};
  if (type === 'quick') return {type, title: 'Quick create', display: 'icons', presets: [newPreset('note')]};
  return {type: 'apps', title: 'Apps', apps: []};
}

/** Signed hour offset → a readable label, e.g. "+5:30" / "-4" / "0". */
function offsetLabel(offset: number): string {
  if (!offset) return '0';
  const sign = offset > 0 ? '+' : '-';
  const a = Math.abs(offset);
  const h = Math.floor(a);
  const m = Math.round((a - h) * 60);
  return `${sign}${h}${m ? ':' + String(m).padStart(2, '0') : ''}`;
}

function ClockEditor({i, zone, update}: {i: number; zone: Extract<Zone, {type: 'clock'}>; update: UP}) {
  const extras = zone.extras ?? [];
  const fonts = useMyFonts();
  const setZ = (k: 'font' | 'weight', v: any) => update(c => void (v === undefined ? delete (c.zones[i] as any)[k] : ((c.zones[i] as any)[k] = v)));
  const patchExtras = (fn: (arr: {label: string; offset: number}[]) => void) =>
    update(c => {
      const z = c.zones[i] as any;
      const arr = Array.isArray(z.extras) ? z.extras.slice() : [];
      fn(arr);
      z.extras = arr;
    });
  const clampOff = (n: number) => Math.max(-23.5, Math.min(23.5, Math.round(n * 2) / 2));
  return (
    <View style={{flexDirection: 'row', alignItems: 'flex-start', flexWrap: 'wrap'}}>
      <View style={{flex: 1, minWidth: 220}}>
        <Text style={ui.subLabel}>Style</Text>
        <View style={ui.row}>
          {CLOCK_STYLES.map(o => {
            const on = (zone.style ?? 'large') === o.v;
            return (
              <TouchableOpacity
                key={o.v}
                style={[ui.choice, {marginRight: 6, marginBottom: 6, paddingVertical: 6, paddingHorizontal: 10}, on && ui.choiceOn]}
                onPress={() => update(c => void ((c.zones[i] as any).style = o.v))}>
                <Text style={[ui.choiceText, {fontSize: 13}, on && ui.choiceTextOn]}>{o.label}</Text>
              </TouchableOpacity>
            );
          })}
        </View>
        <Text style={ui.subLabel}>Font</Text>
        <View style={ui.row}>
          <TouchableOpacity style={[ui.choice, !zone.font && ui.choiceOn]} onPress={() => setZ('font', undefined)}>
            <Text style={[ui.choiceText, !zone.font && ui.choiceTextOn]}>Dashboard font</Text>
          </TouchableOpacity>
          {fonts.map(f => (
            <TouchableOpacity key={f.path} style={[ui.choice, zone.font === f.path && ui.choiceOn]} onPress={() => setZ('font', f.path)}>
              <Text style={[ui.choiceText, {fontFamily: fontFam(f.path)}, zone.font === f.path && ui.choiceTextOn]}>{f.name.replace(/\.(ttf|otf)$/i, '')}</Text>
            </TouchableOpacity>
          ))}
        </View>
        {fonts.length === 0 && <Text style={ui.itemText}>Drop .ttf / .otf files into MyStyle/fonts to choose one here.</Text>}
        <Text style={ui.subLabel}>Time weight</Text>
        <Seg options={WEIGHT_OPTIONS} value={zone.weight ?? 'bold'} onChange={v => setZ('weight', v === 'bold' ? undefined : v)} />
        {(zone.style ?? 'large') === 'mono' && (
          <Text style={ui.itemText}>The Digital style draws the time in its own 7-segment face: the font and weight apply to the date.</Text>
        )}
        <Text style={ui.subLabel}>Time format</Text>
        <Seg
          options={[{v: '24', label: '24-hour'}, {v: '12', label: '12-hour'}]}
          value={zone.hour24 === false ? '12' : '24'}
          onChange={v => update(c => void ((c.zones[i] as any).hour24 = v === '24'))}
        />
        <Text style={ui.subLabel}>Date</Text>
        <Seg
          options={[{v: 'on', label: 'Show'}, {v: 'off', label: 'Hide'}]}
          value={zone.showDate === false ? 'off' : 'on'}
          onChange={v => update(c => void ((c.zones[i] as any).showDate = v === 'on'))}
        />
        <Text style={ui.subLabel}>Week number</Text>
        <Seg
          options={[{v: 'off', label: 'Off'}, {v: 'iso', label: 'ISO (Mon)'}, {v: 'us', label: 'US (Sun)'}]}
          value={zone.weekNum ?? 'off'}
          onChange={v => update(c => void ((c.zones[i] as any).weekNum = v))}
        />
        <Text style={ui.subLabel}>Region format (date order &amp; month/day names)</Text>
        <View style={ui.row}>
          {CLOCK_LOCALES.map(l => {
            const on = (zone.locale ?? '') === l.v;
            return (
              <TouchableOpacity
                key={l.v || 'sys'}
                style={[ui.choice, {marginRight: 6, marginBottom: 6, paddingVertical: 6, paddingHorizontal: 10}, on && ui.choiceOn]}
                onPress={() => update(c => void ((c.zones[i] as any).locale = l.v || undefined))}>
                <Text style={[ui.choiceText, {fontSize: 13}, on && ui.choiceTextOn]}>{l.label}</Text>
              </TouchableOpacity>
            );
          })}
        </View>

        <Text style={ui.subLabel}>Extra time zones: offset from this device's local time (± hours; ½ adds 30 min)</Text>
        {extras.map((e, idx) => (
          <View key={idx} style={{flexDirection: 'row', alignItems: 'center', marginBottom: 6}}>
            <TextInput
              style={[ui.clipInput, {flex: 1, marginTop: 0, marginRight: 6}]}
              value={e.label}
              onChangeText={t => patchExtras(a => void (a[idx] = {...a[idx], label: t}))}
              autoCapitalize="none"
              placeholder="e.g. New York"
              placeholderTextColor="#9a9a9a"
            />
            <Mini big label="-" onPress={() => patchExtras(a => void (a[idx] = {...a[idx], offset: clampOff(a[idx].offset - 1)}))} />
            <Text style={{minWidth: 44, textAlign: 'center', fontSize: 14, fontWeight: '700', color: '#000000', fontVariant: ['tabular-nums']}}>{offsetLabel(e.offset)}</Text>
            <Mini big label="+" onPress={() => patchExtras(a => void (a[idx] = {...a[idx], offset: clampOff(a[idx].offset + 1)}))} />
            <Mini big label="½" onPress={() => patchExtras(a => void (a[idx] = {...a[idx], offset: clampOff((a[idx].offset % 1 ? Math.trunc(a[idx].offset) : a[idx].offset + (a[idx].offset < 0 ? -0.5 : 0.5)))}))} />
            <Mini big label="✕" onPress={() => patchExtras(a => void a.splice(idx, 1))} />
          </View>
        ))}
        {extras.length < 6 && (
          <Mini big label="＋ add time zone" onPress={() => patchExtras(a => void a.push({label: '', offset: 1}))} />
        )}
      </View>
      <View style={ui.clockPreview}>
        <Text style={[ui.subLabel, {marginTop: 0}]}>Preview</Text>
        <ClockFace
          style={zone.style ?? 'large'}
          hour24={zone.hour24 !== false}
          s={0.85}
          font={zone.font ? fontFam(zone.font) : undefined}
          weight={FONT_WEIGHT[zone.weight ?? 'bold']}
          locale={zone.locale}
          showDate={zone.showDate !== false}
          weekNum={zone.weekNum ?? 'off'}
          extras={extras}
        />
      </View>
    </View>
  );
}

const CALENDAR_APP = CURATED_APPS.find(a => a.label === 'Calendar')!;

/** Calendar daily / weekly / monthly notes: the same note options as a Quick create note (one
 *  editor for both), with a name built only from the day's tags. */
function PeriodNotesEditor({i, zone, update, openModal, period = 'day'}: EditorProps<'calendar'> & {period?: NotePeriod}) {
  const key = PERIOD_KEY[period];
  const d = zone[key] ?? PERIOD_DEFAULT[period];
  const setD = (patch: Partial<DailyNotes>) =>
    update(c => {
      const z = c.zones[i] as Extract<Zone, {type: 'calendar'}>;
      const next: any = {...(z[key] ?? d), ...patch};
      for (const k of Object.keys(patch)) if ((patch as any)[k] === undefined) delete next[k];
      z[key] = next;
    });
  return (
    <View style={{marginTop: 4}}>
      {PERIOD_HELP[period] ? <Text style={[ui.itemText, {marginBottom: 6}]}>{PERIOD_HELP[period]}</Text> : null}
      <NoteOptionsEditor o={d} set={setD} openModal={openModal} locale={zone.locale} period={period} />
    </View>
  );
}

const PERIOD_KEY = {day: 'daily', week: 'weekly', month: 'monthly'} as const;
const PERIOD_LABEL: Record<NotePeriod, string> = {
  day: 'Daily notes (tap a day)',
  week: 'Weekly notes (tap a week number)',
  month: 'Monthly notes (tap the month name)',
};
const PERIOD_DEFAULT: Record<NotePeriod, NoteOptions> = {day: DAILY_DEFAULT, week: WEEKLY_DEFAULT, month: MONTHLY_DEFAULT};
const PERIOD_HELP: Record<NotePeriod, string> = {
  day: '',
  week:
    'The week numbers show even when "Week numbers" is Off. {week} is the ISO week number and {yyyy} its year (30 Dec 2024 is in 2025-W01).',
  month: 'The month name no longer goes back to this month: the ↺ next to it does.',
};
/** The date that stands for the current day / week / month in a name preview
 *  (a week by its Thursday, a month by its 1st, as the calendar passes them). */
function periodDate(period: NotePeriod, now: Date): Date {
  if (period === 'month') return new Date(now.getFullYear(), now.getMonth(), 1);
  if (period === 'week') return new Date(now.getFullYear(), now.getMonth(), now.getDate() - ((now.getDay() + 6) % 7) + 3);
  return now;
}

/**
 * How a new note is made, for daily notes and Quick create alike: folder (and
 * the month sub-folder), name, then for a note its template, recognition and
 * orientation. `daily`: the name may only use the day's tags, since a day's
 * note is found again by its name. `kind` hides what a drawing or a document
 * doesn't have.
 */
function NoteOptionsEditor({
  o,
  set,
  openModal,
  locale,
  period,
  kind = 'note',
}: {
  o: NoteOptions;
  set: (patch: Partial<NoteOptions>) => void;
  openModal: (m: Modal) => void;
  locale?: string;
  /** The calendar's day / week / month notes (found again by name). */
  period?: NotePeriod;
  kind?: CreateKind;
}) {
  const daily = !!period;
  const now = period ? periodDate(period, new Date()) : new Date();
  const fallback = PERIOD_DEFAULT[period ?? 'day'].name;
  // Sub-folders offered: per month (daily notes, Quick create), per month or per
  // year (weekly notes), per year (monthly notes).
  const subs: ('month' | 'year')[] = period === 'month' ? ['year'] : period === 'week' ? ['month', 'year'] : ['month'];
  const where = (o.byMonth ? monthFolder(o.folder, now) : o.byYear ? yearFolder(o.folder, now) : o.folder).replace('/storage/emulated/0/', '');
  return (
    <View>
      <Text style={ui.subLabel}>Folder</Text>
      <Text style={[ui.itemText, {marginBottom: 6}]}>📁 {where}</Text>
      <View style={ui.row}>
        <Btn small label="Choose a folder…" onPress={() => openModal({kind: 'folder', start: o.folder, onPick: f => set({folder: f})})} />
      </View>
      <Seg
        options={[
          {v: 'off', label: 'In this folder'},
          ...subs.map(k =>
            k === 'year'
              ? {v: 'year', label: `In a folder per year (${now.getFullYear()})`}
              : {v: 'month', label: `In a folder per month (${monthFolder('', now).substring(1)})`},
          ),
        ]}
        value={o.byMonth ? 'month' : o.byYear ? 'year' : 'off'}
        onChange={v => set({byMonth: v === 'month' ? true : undefined, byYear: v === 'year' ? true : undefined})}
      />
      {daily && (
        <Text style={[ui.itemText, {marginTop: 4}]}>
          A {period}'s note is only looked for where a new one would go: after changing the folder or this option, the notes
          already made elsewhere lose their dot (move them to see them again).
        </Text>
      )}
      {kind === 'drawing' ? (
        <Text style={[ui.itemText, {marginTop: 6}]}>
          A tap opens Atelier's “new drawing” screen in this folder: Atelier asks for the name and the canvas size.
        </Text>
      ) : (
        <View>
          <Text style={ui.subLabel}>{daily ? "Name (changing it doesn't rename the notes already made)" : 'Name'}</Text>
          <TextField
            value={o.name}
            onSave={t => set({name: daily ? dayOnlyName(t, fallback) : t.trim() || '{stamp}'})}
            tags={daily ? DAY_TAGS : [...TIME_TAGS, ...DAY_TAGS]}
          />
          <Text style={[ui.itemText, {marginBottom: 6}]}>
            {period === 'week' ? 'This week: ' : period === 'month' ? 'This month: ' : daily ? 'Today: ' : 'Now: '}
            {fillName(o.name, now, locale, o.folder)}
            {kind === 'doc' ? '.docx' : '.note'}
          </Text>
        </View>
      )}
      {kind === 'note' && (
        <View>
          <StylePicker value={o.template} onChange={t => set({template: t})} />
          <Text style={ui.subLabel}>Handwriting recognition</Text>
          <Seg
            options={[{v: 'off', label: 'Off'}, {v: 'on', label: 'Real-time'}]}
            value={o.recognition ? 'on' : 'off'}
            onChange={v => set({recognition: v === 'on' ? true : undefined})}
          />
          <Text style={ui.subLabel}>Orientation</Text>
          <Seg
            options={[{v: 'p', label: 'Portrait'}, {v: 'l', label: 'Landscape'}]}
            value={o.landscape ? 'l' : 'p'}
            onChange={v => set({landscape: v === 'l' ? true : undefined})}
          />
        </View>
      )}
    </View>
  );
}

/** Template of a new note: the Supernote's styles, then the user's own
 *  templates (images in MyStyle), listed only when opened (it reads folders). */
function StylePicker({value, onChange}: {value?: string; onChange: (t: string | undefined) => void}) {
  const [styles, setStyles] = useState<{system: string[]; mine: string[]} | null>(null);
  const [picking, setPicking] = useState(false);
  useEffect(() => {
    if (picking && !styles) Promise.all([systemTemplates(), myTemplates()]).then(([system, mine]) => setStyles({system, mine}));
  }, [picking, styles]);
  const chip = (t: string, label: string) => {
    const on = (value ?? 'style_white') === t;
    return (
      <TouchableOpacity
        key={t}
        style={[ui.choice, {marginRight: 6, marginBottom: 6, paddingVertical: 6, paddingHorizontal: 10}, on && ui.choiceOn]}
        onPress={() => {
          onChange(t !== 'style_white' ? t : undefined);
          setPicking(false);
        }}>
        <Text style={[ui.choiceText, {fontSize: 13}, on && ui.choiceTextOn]}>{label}</Text>
      </TouchableOpacity>
    );
  };
  return (
    <View>
      <Text style={ui.subLabel}>Template of a new note</Text>
      <Text style={[ui.itemText, {marginBottom: 6}]}>{templateLabel(value)}</Text>
      <View style={ui.row}>
        <Btn small label={picking ? 'Close the list' : 'Choose a template…'} onPress={() => setPicking(x => !x)} />
      </View>
      {picking && !styles && <Text style={ui.empty}>loading…</Text>}
      {picking && styles && (
        <View>
          <Text style={ui.subLabel}>Supernote templates</Text>
          <View style={ui.row}>{styles.system.map(t => chip(t, templateLabel(t)))}</View>
          {styles.mine.length > 0 && <Text style={ui.subLabel}>Your templates (images in MyStyle)</Text>}
          {styles.mine.length > 0 && <View style={ui.row}>{styles.mine.map(t => chip(t, templateLabel(t)))}</View>}
        </View>
      )}
    </View>
  );
}

/** A one-line text setting: saves as you type (debounced) and on Done / tap
 *  away, like the block title (handwriting converted to text may not fire Done). */
function TextField({value, onSave, tags}: {value: string; onSave: (t: string) => void; tags?: string[]}) {
  const [t, setT] = useState(value);
  const focused = useRef(false);
  useEffect(() => {
    if (!focused.current) setT(value);
  }, [value]);
  // A typed value not saved yet: saved when the debounce fires, on Done / blur,
  // and also if the field goes away first (closing 🔧 must not lose it).
  const pending = useRef<string | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const save = useRef(onSave);
  save.current = onSave;
  const flush = () => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
    if (pending.current !== null) {
      const v = pending.current;
      pending.current = null;
      save.current(v);
    }
  };
  useEffect(() => flush, []); // eslint-disable-line react-hooks/exhaustive-deps
  const change = (n: string, now = false) => {
    setT(n);
    pending.current = n;
    if (timer.current) clearTimeout(timer.current);
    timer.current = now ? null : setTimeout(flush, 700);
    if (now) flush();
  };
  return (
    <View>
      <TextInput
        style={[ui.titleInput, {marginBottom: 6}]}
        value={t}
        onChangeText={n => change(n)}
        onFocus={() => {
          focused.current = true;
        }}
        onEndEditing={() => {
          focused.current = false;
          flush();
        }}
        autoCapitalize="none"
        autoCorrect={false}
        returnKeyType="done"
        blurOnSubmit
      />
      {tags && (
        <View style={ui.row}>
          {tags.map(tag => (
            // Added to what is in the field now, typed or not, and saved at once.
            <Mini key={tag} label={tag} onPress={() => change(`${t}${t === '' || t.endsWith(' ') ? '' : ' '}${tag}`, true)} />
          ))}
        </View>
      )}
    </View>
  );
}

const KIND_NAMES: Record<CreateKind, string> = {note: 'Note', drawing: 'Drawing (Atelier)', doc: 'Document (.docx)'};
/** Symbols offered for a Quick create button (from the block-icon catalogue). */
/** Quick create icons by theme: black symbols (crisp) and emoji (drawn in grey on
 *  e-ink), all present in the Manta's fonts (checked against its font files). */
const CREATE_ICON_GROUPS: [string, string[]][] = [
  ['Writing', ['✎', '✏', '✒', '▤', '📝', '🗒', '☰', '📚', '📎', '🗂', '✉']],
  ['Work', ['💼', '👥', '🤝', '📞', '💬', '📋', '📊', '📈', '🎯', '📌', '⚙']],
  ['Time & tasks', ['🗓', '◷', '⏰', '⏳', '⏱', '☐', '☑', '✔', '⚑', '⚐']],
  ['Ideas & learning', ['💡', '🧠', '🎓', '🔬', '🧪', '🧮', '⚛', '📐', '∑', 'π']],
  ['Home & life', ['⌂', '🏠', '🍽', '☕', '💰', '👶', '🐾', '🌱', '✿']],
  ['Health & sport', ['🩺', '💊', '🏋', '🧘', '🚲', '🍎']],
  ['Out & about', ['🗺', '🧭', '🏖', '⚓']],
  ['Creative', ['🎨', '🎵', '📷', '★']],
  ['Markers', ['●', '◆', '◎', '✚', '✱', '➤']],
];

/** The icon of a Quick create button: the current one and Change…, which opens
 *  the icons by theme (closed again by a pick, to keep the editor short). */
function IconPicker({value, onChange}: {value: string; onChange: (icon: string) => void}) {
  const [open, setOpen] = useState(false);
  const cell = (icon: string, label = icon) => (
    <TouchableOpacity
      key={icon || 'none'}
      onPress={() => {
        onChange(icon);
        setOpen(false);
      }}
      style={[ui.choice, {minWidth: 46, minHeight: 46, marginRight: 6, marginBottom: 6, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 6}, value === icon && ui.choiceOn]}>
      <Text style={[ui.choiceText, {fontSize: icon ? 22 : 13}, value === icon && ui.choiceTextOn]}>{label}</Text>
    </TouchableOpacity>
  );
  return (
    <View>
      <View style={[ui.row, {alignItems: 'center'}]}>
        <Text style={{fontSize: 28, color: '#000000', minWidth: 40}}>{value || '—'}</Text>
        <Btn small label={open ? 'Close' : 'Change…'} onPress={() => setOpen(!open)} />
      </View>
      {open && (
        <View style={{marginTop: 6}}>
          {CREATE_ICON_GROUPS.map(([title, icons]) => (
            <View key={title}>
              <Text style={ui.subLabel}>{title}</Text>
              <View style={ui.row}>{icons.map(i => cell(i))}</View>
            </View>
          ))}
          <View style={[ui.row, {marginTop: 4}]}>{cell('', 'No icon')}</View>
        </View>
      )}
    </View>
  );
}

/** Quick create: the block's buttons (＋ ▲ ▼ ✕ 🔧) and their layout. */
function QuickCreateEditor({i, zone, update, openModal}: EditorProps<'quick'>) {
  const [open, setOpen] = useState<number | null>(null);
  const setP = (j: number, patch: Partial<CreatePreset>) =>
    update(c => {
      const z = c.zones[i] as Extract<Zone, {type: 'quick'}>;
      const p: any = {...z.presets[j], ...patch};
      for (const k of Object.keys(patch)) if ((patch as any)[k] === undefined) delete p[k];
      z.presets[j] = p;
    });
  return (
    <View>
      <Text style={ui.subLabel}>Layout</Text>
      <Seg
        options={[{v: 'icons', label: 'Icons'}, {v: 'list', label: 'List'}, {v: 'inline', label: 'Inline'}]}
        value={zone.display ?? 'icons'}
        onChange={v => update(c => void ((c.zones[i] as any).display = v))}
      />
      <Text style={ui.subLabel}>Buttons (🔧 to set one up)</Text>
      {zone.presets.map((p, j) => (
        <View key={j}>
          <View style={ui.itemRow}>
            <Text style={ui.itemText}>
              {p.icon ? p.icon + ' ' : ''}
              {p.label} <Text style={ui.zoneMeta}>· {KIND_NAMES[p.kind]}</Text>
            </Text>
            <View style={ui.zoneRowBtns}>
              <Mini label={open === j ? '▴' : '🔧'} onPress={() => setOpen(o => (o === j ? null : j))} />
              <Mini
                label="▲"
                onPress={() => {
                  setOpen(null);
                  update(c => moveItem((c.zones[i] as any).presets, j, -1));
                }}
              />
              <Mini
                label="▼"
                onPress={() => {
                  setOpen(null);
                  update(c => moveItem((c.zones[i] as any).presets, j, 1));
                }}
              />
              <Mini
                label="✕"
                onPress={() => {
                  setOpen(null);
                  update(c => void (c.zones[i] as any).presets.splice(j, 1));
                }}
              />
            </View>
          </View>
          {open === j && <PresetEditor p={p} set={patch => setP(j, patch)} openModal={openModal} />}
        </View>
      ))}
      <View style={[ui.row, {marginTop: 6}]}>
        {(['note', 'drawing', 'doc'] as CreateKind[]).map(k => (
          <Btn
            key={k}
            small
            label={`＋ ${k === 'note' ? 'Note' : k === 'drawing' ? 'Drawing' : 'Document'}`}
            onPress={() => {
              setOpen(zone.presets.length);
              update(c => void (c.zones[i] as any).presets.push(newPreset(k)));
            }}
          />
        ))}
      </View>
    </View>
  );
}

/** One Quick create button's settings: its own (label, icon, kind, on tap, name
 *  taken), then the note options shared with daily notes. */
function PresetEditor({p, set, openModal}: {p: CreatePreset; set: (patch: Partial<CreatePreset>) => void; openModal: (m: Modal) => void}) {
  return (
    <View style={{borderWidth: 2, borderColor: '#000000', borderRadius: 6, padding: 10, marginTop: 4, marginBottom: 12}}>
      <Text style={ui.subLabel}>Label</Text>
      <TextField value={p.label} onSave={t => set({label: t.trim()})} />
      <Text style={ui.subLabel}>Icon</Text>
      <IconPicker value={p.icon} onChange={v => set({icon: v})} />
      <Text style={ui.subLabel}>Makes</Text>
      <Seg
        options={(['note', 'drawing', 'doc'] as CreateKind[]).map(k => ({v: k, label: KIND_NAMES[k]}))}
        value={p.kind}
        onChange={v => {
          // The label, icon and folder follow the new kind while they are still
          // the old kind's defaults; anything the user set stays.
          const k = v as CreateKind;
          const patch: Partial<CreatePreset> = {kind: k};
          if (p.label === CREATE_LABELS[p.kind]) patch.label = CREATE_LABELS[k];
          if (p.icon === CREATE_ICONS[p.kind]) patch.icon = CREATE_ICONS[k];
          if (p.folder === CREATE_FOLDERS[p.kind]) patch.folder = CREATE_FOLDERS[k];
          set(patch);
        }}
      />
      <NoteOptionsEditor o={p} set={set} openModal={openModal} kind={p.kind} />
      {p.kind !== 'drawing' && (
        <View>
          <Text style={ui.subLabel}>On tap</Text>
          <Seg
            options={[{v: 'ask', label: 'Confirm the name and folder'}, {v: 'direct', label: 'Create right away'}]}
            value={p.ask === false ? 'direct' : 'ask'}
            onChange={v => set({ask: v === 'direct' ? false : undefined})}
          />
          <Text style={ui.subLabel}>If the name is already taken</Text>
          <Seg
            options={[{v: 'open', label: 'Open that file'}, {v: 'another', label: 'Make another, “(2)”'}]}
            value={p.ifExists ?? 'open'}
            onChange={v => set({ifExists: v === 'another' ? 'another' : undefined})}
          />
        </View>
      )}
    </View>
  );
}

function CalendarEditor({i, zone, update, openModal}: EditorProps<'calendar'>) {
  const set = (k: string, v: any) => update(c => void ((c.zones[i] as any)[k] = v));
  const link = zone.link;
  const tap = calendarTap(zone);
  const linkText = !link
    ? 'No shortcut chosen yet'
    : link.kind === 'app'
      ? `▦ ${link.label || link.component} (app)`
      : `${link.kind === 'folder' ? '📁' : fileKindGlyph(link.path)} ${link.label || basename(link.path)}`;
  return (
    <View style={{flexDirection: 'row', alignItems: 'flex-start', flexWrap: 'wrap'}}>
      <View style={{flex: 1, minWidth: 220}}>
        <Text style={ui.subLabel}>Week starts on</Text>
        <Seg
          options={[
            {v: 'auto', label: 'Auto (region)'},
            {v: 'mon', label: 'Monday'},
            {v: 'sun', label: 'Sunday'},
            {v: 'sat', label: 'Saturday'},
          ]}
          value={zone.weekStart ?? 'auto'}
          onChange={v => set('weekStart', v)}
        />
        <Text style={ui.subLabel}>Week numbers</Text>
        <Seg
          options={[{v: 'off', label: 'Off'}, {v: 'iso', label: 'ISO (Europe)'}, {v: 'us', label: 'US'}]}
          value={zone.weekNum ?? 'off'}
          onChange={v => set('weekNum', v)}
        />
        <Text style={ui.subLabel}>Day names</Text>
        <Seg
          options={[{v: 'letter', label: 'One letter'}, {v: 'short', label: 'Short name'}]}
          value={zone.dayNames ?? 'letter'}
          onChange={v => set('dayNames', v)}
        />
        <Text style={ui.subLabel}>Today</Text>
        <Seg
          options={[{v: 'fill', label: '● Filled'}, {v: 'ring', label: '○ Circle'}, {v: 'underline', label: 'Underlined'}]}
          value={zone.today ?? 'fill'}
          onChange={v => set('today', v)}
        />
        <Text style={ui.subLabel}>Weekends</Text>
        <Seg
          options={[{v: 'on', label: 'Grey'}, {v: 'off', label: 'Like other days'}]}
          value={zone.weekendGrey === false ? 'off' : 'on'}
          onChange={v => set('weekendGrey', v === 'on')}
        />
        <Text style={ui.subLabel}>Days of the previous / next month</Text>
        <Seg
          options={[{v: 'on', label: 'Show (grey)'}, {v: 'off', label: 'Hide'}]}
          value={zone.otherMonths === false ? 'off' : 'on'}
          onChange={v => set('otherMonths', v === 'on')}
        />
        <Text style={ui.subLabel}>Region format (month &amp; day names; "Auto" week start)</Text>
        <View style={ui.row}>
          {CLOCK_LOCALES.map(l => {
            const on = (zone.locale ?? '') === l.v;
            return (
              <TouchableOpacity
                key={l.v || 'sys'}
                style={[ui.choice, {marginRight: 6, marginBottom: 6, paddingVertical: 6, paddingHorizontal: 10}, on && ui.choiceOn]}
                onPress={() => set('locale', l.v || undefined)}>
                <Text style={[ui.choiceText, {fontSize: 13}, on && ui.choiceTextOn]}>{l.label}</Text>
              </TouchableOpacity>
            );
          })}
        </View>
        <Text style={ui.wizStepTag}>Notes from the calendar</Text>
        <Text style={[ui.itemText, {marginBottom: 2}]}>
          Tap a day, a week number or the month name to open its note. When it has none yet, one is made with the
          settings below. A dot shows the days, weeks and months that have a note.
        </Text>
        {(['day', 'week', 'month'] as const).map(period => {
          const key = PERIOD_KEY[period];
          const on = period === 'day' ? tap === 'daily' : !!zone[key];
          return (
            <View key={period}>
              <Text style={ui.subLabel}>{PERIOD_LABEL[period]}</Text>
              <Seg
                options={[{v: 'off', label: 'Off'}, {v: 'on', label: 'On'}]}
                value={on ? 'on' : 'off'}
                onChange={v =>
                  update(c => {
                    const z = c.zones[i] as Extract<Zone, {type: 'calendar'}>;
                    if (period === 'day') {
                      // Off keeps the daily settings for next time.
                      z.tap = v === 'on' ? 'daily' : z.link ? 'link' : 'none';
                      if (v === 'on' && !z.daily) z.daily = {...DAILY_DEFAULT};
                    } else if (v === 'on') z[key] = {...PERIOD_DEFAULT[period]};
                    else delete z[key];
                  })
                }
              />
              {on && <PeriodNotesEditor i={i} zone={zone} update={update} openModal={openModal} period={period} />}
            </View>
          );
        })}
        {tap !== 'daily' && (
          <View>
            <Text style={ui.wizStepTag}>Tap on the days</Text>
            <Text style={[ui.itemText, {marginBottom: 2}]}>With daily notes off, a tap on the days can open a shortcut.</Text>
            <Seg
              options={[
                {v: 'none', label: 'Nothing'},
                {v: 'link', label: 'Open a shortcut'},
              ]}
              value={tap}
              onChange={v => set('tap', v as CalendarTap)}
            />
          </View>
        )}
        {tap === 'link' && <Text style={[ui.itemText, {marginBottom: 6}]}>{linkText}</Text>}
        {tap === 'link' && (
        <View style={ui.row}>
          <Btn small label="📅 Calendar app" onPress={() => set('link', {kind: 'app', label: CALENDAR_APP.label, component: CALENDAR_APP.component})} />
          <Btn
            small
            label="▦ Another app…"
            onPress={() => openModal({kind: 'apps', onDone: as => as[0] && set('link', {kind: 'app', label: as[0].label, component: as[0].component})})}
          />
          <Btn
            small
            label="📄 A note / folder…"
            onPress={() =>
              openModal({
                kind: 'shortcuts',
                onDone: picks => {
                  const p = picks[0];
                  if (!p) return;
                  set('link', p.kind === 'folder' ? {kind: 'folder', label: basename(p.path), path: p.path} : {kind: 'note-last', label: noteTitle(p.path), path: p.path});
                },
              })
            }
          />
        </View>
        )}
      </View>
      <View style={[ui.clockPreview, {minWidth: 260}]}>
        <Text style={[ui.subLabel, {marginTop: 0}]}>Preview</Text>
        <View style={{width: 250}}>
          <MonthView
            weekStart={zone.weekStart ?? 'auto'}
            weekNum={zone.weekly && (zone.weekNum ?? 'off') === 'off' ? 'iso' : zone.weekNum ?? 'off'}
            onWeek={zone.weekly ? () => {} : undefined}
            onMonthName={zone.monthly ? () => {} : undefined}
            locale={zone.locale}
            dayNames={zone.dayNames ?? 'letter'}
            today={zone.today ?? 'fill'}
            weekendGrey={zone.weekendGrey !== false}
            otherMonths={zone.otherMonths !== false}
            s={0.85}
          />
        </View>
      </View>
    </View>
  );
}

function CalcEditor({i, zone, update}: {i: number; zone: Extract<Zone, {type: 'calc'}>; update: UP}) {
  return (
    <View>
      <Text style={ui.subLabel}>Decimal separator</Text>
      <Seg
        options={[{v: 'auto', label: 'Auto (region)'}, {v: 'comma', label: 'Comma 3,5'}, {v: 'dot', label: 'Dot 3.5'}]}
        value={zone.decimal ?? 'auto'}
        onChange={v => update(c => void ((c.zones[i] as any).decimal = v))}
      />
      <Text style={ui.subLabel}>
        “→” pastes the result, or the whole calculation with its result, as a text box on the note open behind the dashboard. Its size and font are the
        ones set for pasted text in Look → Note capture.
      </Text>
    </View>
  );
}

/** Clock face presets (item labels shown in Settings). */
const CLOCK_STYLES: {v: ClockStyle; label: string}[] = [
  {v: 'large', label: 'Large'},
  {v: 'compact', label: 'Compact'},
  {v: 'weekday', label: 'Weekday'},
  {v: 'jumbo', label: 'Jumbo'},
  {v: 'mono', label: 'Digital'},
  {v: 'stamp', label: 'Stamp'},
];

/** Region presets for the clock (BCP-47). '' = follow the device. */
const CLOCK_LOCALES: {v: string; label: string}[] = [
  {v: '', label: 'System'},
  {v: 'en-US', label: 'US'},
  {v: 'en-GB', label: 'UK'},
  {v: 'fr-FR', label: 'FR'},
  {v: 'de-DE', label: 'DE'},
  {v: 'es-ES', label: 'ES'},
  {v: 'it-IT', label: 'IT'},
  {v: 'pt-BR', label: 'BR'},
  {v: 'nl-NL', label: 'NL'},
  {v: 'ja-JP', label: 'JP'},
  {v: 'zh-CN', label: 'CN'},
  {v: 'ko-KR', label: 'KR'},
];

/**
 * The shared heading database (Contents block + note-title search use the same
 * one). Two ways to (re)build it library-wide:
 *  - Update: incremental — only pages whose fingerprint changed are re-read.
 *  - Re-index all: re-reads EVERY page of every note, ignoring the cache (the
 *    first full index; or to recover from a wrong cached heading). Slow.
 */
// One library-wide index run at a time, across both panels (Contents + Search):
// with no visible progress the user tapped again and two runs overlapped.
let indexRun: {force: boolean; p: IndexProgress | null} | null = null;
const indexListeners = new Set<() => void>();
const notifyIndex = () => indexListeners.forEach(f => f());
// Every progress repaint is an e-ink refresh; repainting per note/page slowed the
// whole index several-fold (the original code only updated every 10 notes). The
// progress is recorded on every step but painted at most once per interval.
const INDEX_PAINT_MS = 3000;
let lastIndexPaint = 0;
const paintIndexThrottled = () => {
  const now = Date.now();
  if (now - lastIndexPaint < INDEX_PAINT_MS) return;
  lastIndexPaint = now;
  notifyIndex();
};

function noteName(path?: string): string {
  return path ? (path.split('/').pop() || path).replace(/\.note$/i, '') : '';
}

function HeadingIndexPanel() {
  const [, setTick] = useState(0);
  const [status, setStatus] = useState('');
  const [stats, setStats] = useState<{notes: number; titles: number; lastIndexAt?: number; lastFullIndexAt?: number} | null>(null);
  const refreshStats = () => titleIndexStats().then(setStats).catch(() => {});
  useEffect(() => {
    refreshStats();
    const f = () => setTick(t => t + 1);
    indexListeners.add(f);
    return () => void indexListeners.delete(f);
  }, []);
  const run = async (force: boolean) => {
    if (indexRun) return;
    indexRun = {force, p: null};
    setStatus('');
    notifyIndex();
    try {
      // A fresh walk: loadIndex() can hand back a stale snapshot, and the purge
      // below deletes cached notes that aren't in this list.
      const idx = await buildIndex();
      const mounted = await sdRoots();
      const notes = idx.entries.filter(e => !e.isDir && /\.note$/i.test(e.name)).map(e => e.path);
      if (!notes.length) {
        setStatus('No notes found to index.');
      } else {
        const t0 = Date.now();
        const r = await indexTitles(
          notes,
          p => {
            if (indexRun) indexRun.p = p;
            paintIndexThrottled();
          },
          // Only forget notes this walk could have seen: a capped walk isn't proof a
          // note is gone, and a card that is unplugged (or not opted in) keeps its
          // cached headings for when it comes back.
          idx.truncated ? false : p => !isSdPath(p) || (!!idx.sd && mounted.some(r => p.startsWith(r + '/'))),
          force,
        );
        setStatus(`Done: ${r.titles} headings in ${r.notes} notes (${Math.round((Date.now() - t0) / 1000)} s).`);
      }
    } catch (e: any) {
      setStatus('Indexing failed' + (e && e.message ? `: ${e.message}` : '') + '.');
    }
    indexRun = null;
    notifyIndex();
    refreshStats();
  };
  const r = indexRun;
  const p = r?.p;
  const count = p ? ` (${Math.min(p.done + 1, p.total)}/${p.total})` : '';
  const label = (force: boolean, idle: string) => (r ? (r.force === force ? `Working${count}…` : 'Busy…') : idle);
  const live = r
    ? p?.path
      ? `${r.force ? 'Re-indexing' : 'Updating'} ${noteName(p.path)}${p.page ? ` · page ${p.page}/${p.pages}` : ''}`
      : 'Listing notes…'
    : '';
  return (
    <View style={{marginTop: 4}}>
      <Text style={ui.subLabel}>
        Heading index (shared by Contents and title search): {stats ? `${stats.titles} headings in ${stats.notes} notes` : '…'}
        {stats ? ` · last library index ${formatScanTime(stats.lastFullIndexAt)}` : ''}
      </Text>
      <Text style={ui.subLabel}>
        Headings carry no text, so each one is read by handwriting recognition and cached. Notes you edit are
        refreshed automatically when the dashboard opens (up to 8 per open).
      </Text>
      <Text style={ui.subLabel}>Update: re-reads only the pages that changed since they were last read. Fast.</Text>
      <Mini label={label(false, '↻ Update heading index')} onPress={() => run(false)} />
      <Text style={ui.subLabel}>Re-index all: re-reads every page of every note, ignoring the cache. Can take several minutes.</Text>
      <Mini label={label(true, '⟲ Re-index all')} onPress={() => run(true)} />
      {live ? <Text style={ui.subLabel}>{live}</Text> : null}
      {!r && status ? <Text style={ui.subLabel}>{status}</Text> : null}
    </View>
  );
}

function SearchEditor({i, zone, update, openModal}: EditorProps<'search'>) {
  const on = !!zone.searchTitles;
  const sdOn = !!zone.searchSd;
  const [cards, setCards] = useState<number | null>(null);
  useEffect(() => {
    sdRoots().then(r => setCards(r.length)).catch(() => setCards(0));
  }, []);
  return (
    <View>
      <Text style={ui.subLabel}>
        Searches file &amp; folder names + keywords from scanned notes. Grammar: "phrase" · =exact · a|b · !exclude ·
        f:folder · kw:only · {on ? 'title:only · ' : ''}star: · type:note|pdf|doc|folder · approx:
      </Text>
      <Text style={ui.subLabel}>Also search note titles (headings)</Text>
      <Seg
        options={[{v: 'off', label: 'Off'}, {v: 'on', label: 'On'}]}
        value={on ? 'on' : 'off'}
        onChange={v => update(c => void ((c.zones[i] as any).searchTitles = v === 'on'))}
      />
      {on && <HeadingIndexPanel />}
      <Text style={ui.subLabel}>Scope: folders to include (leave empty to search the whole device)</Text>
      <FoldersEditor i={i} folders={zone.folders ?? []} update={update} openModal={openModal} what="search" />
      <Text style={ui.subLabel}>Also search the SD card</Text>
      <Seg
        options={[{v: 'off', label: 'Off'}, {v: 'on', label: 'On'}]}
        value={sdOn ? 'on' : 'off'}
        onChange={v => update(c => void ((c.zones[i] as any).searchSd = v === 'on'))}
      />
      <Text style={ui.subLabel}>
        {cards === null ? '' : cards === 0 ? 'No SD card detected right now. ' : `${cards} SD card${cards > 1 ? 's' : ''} detected. `}
        When on, file and folder names on the card are searchable{on ? ', and its notes’ headings once you update the heading index' : ''}. A card is
        slower to scan; off by default.
      </Text>
    </View>
  );
}

function StatusEditor({i, zone, update}: {i: number; zone: Extract<Zone, {type: 'status'}>; update: UP}) {
  const toggle = (key: 'battery' | 'storage' | 'stats', label: string) => (
    <View>
      <Text style={ui.subLabel}>{label}</Text>
      <Seg
        options={[{v: 'on', label: 'Show'}, {v: 'off', label: 'Hide'}]}
        value={zone[key] ? 'on' : 'off'}
        onChange={v => update(c => void ((c.zones[i] as any)[key] = v === 'on'))}
      />
    </View>
  );
  return (
    <View>
      {toggle('battery', 'Battery')}
      {toggle('storage', 'Free storage (internal + SD card)')}
      {toggle('stats', 'Stats (notes · stars · keywords)')}
    </View>
  );
}

function NavEditor({i, zone, update, openModal}: EditorProps<'nav'>) {
  return (
    <View>
      <Text style={ui.subLabel}>Root folder: the browser starts here</Text>
      <View style={ui.itemRow}>
        <Text style={ui.itemText} numberOfLines={1}>{zone.root || '/storage/emulated/0'}</Text>
        <Mini
          label="✎ set"
          onPress={() =>
            openModal({
              kind: 'shortcuts',
              foldersOnly: true,
              onDone: picks => {
                const p = picks[0];
                if (p) update(c => void ((c.zones[i] as any).root = p.path));
              },
            })
          }
        />
      </View>
    </View>
  );
}

function ClipsEditor({i, zone, update, openModal, ocrGlobal}: (EditorProps<'clips'> | EditorProps<'todo'>) & {ocrGlobal: boolean}) {
  const [labels, setLabels] = useState<string[]>([]);
  useEffect(() => {
    allClipLabels().then(setLabels).catch(() => {});
  }, []);
  const sel = zone.labels ?? [];
  const toggleLabel = (l: string) =>
    update(c => {
      const z = c.zones[i] as any;
      const set = new Set<string>(z.labels ?? []);
      if (set.has(l)) set.delete(l);
      else set.add(l);
      z.labels = [...set];
    });
  return (
    <View>
      <Text style={ui.subLabel}>Layout</Text>
      <Seg
        options={[{v: 'grid', label: 'Grid'}, {v: 'list', label: 'List'}]}
        value={zone.display ?? 'grid'}
        onChange={v => update(c => void ((c.zones[i] as any).display = v))}
      />
      <Text style={ui.subLabel}>Thumbnail size</Text>
      <Seg
        options={[{v: 'S', label: 'Small'}, {v: 'M', label: 'Medium'}, {v: 'L', label: 'Large'}]}
        value={zone.size ?? 'M'}
        onChange={v => update(c => void ((c.zones[i] as any).size = v))}
      />
      <Text style={ui.subLabel}>Sort</Text>
      <Seg
        options={[{v: 'new', label: 'Newest'}, {v: 'old', label: 'Oldest'}, {v: 'label', label: 'Label'}, {v: 'note', label: 'Note'}]}
        value={zone.sort ?? 'new'}
        onChange={v => update(c => void ((c.zones[i] as any).sort = v))}
      />
      <Text style={ui.subLabel}>Display</Text>
      <Seg
        options={[{v: 'hand', label: 'Handwriting'}, {v: 'ocr', label: 'OCR text'}, {v: 'both', label: 'Both'}]}
        value={zone.textMode ?? 'hand'}
        onChange={v => update(c => void ((c.zones[i] as any).textMode = v))}
      />
      {(zone.textMode ?? 'hand') !== 'hand' && !ocrGlobal && (
        <Text style={[ui.subLabel, {color: '#b00000'}]}>
          ⚠ Turn on “OCR text” in Look : Note clips so clips actually get text; otherwise this block just shows the handwriting image.
        </Text>
      )}
      <Text style={ui.subLabel}>Filter: source folders (empty = all)</Text>
      <FoldersEditor i={i} folders={zone.folders ?? []} update={update} openModal={openModal} what="clips" />
      <Text style={ui.subLabel}>Filter: labels (empty = all)</Text>
      {labels.length === 0 ? (
        <Text style={ui.subLabel}>No labels yet: add labels to clips on the dashboard.</Text>
      ) : (
        <View style={ui.row}>
          {labels.map(l => {
            const on = sel.includes(l);
            return (
              <TouchableOpacity
                key={l}
                style={[ui.choice, {marginRight: 6, marginBottom: 6, paddingVertical: 6, paddingHorizontal: 10}, on && ui.choiceOn]}
                onPress={() => toggleLabel(l)}>
                <Text style={[ui.choiceText, {fontSize: 13}, on && ui.choiceTextOn]}>{l}</Text>
              </TouchableOpacity>
            );
          })}
        </View>
      )}
    </View>
  );
}
