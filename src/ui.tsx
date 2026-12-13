/** Shared e-ink UI primitives (high contrast, no animation). */
import React from 'react';
import {StyleSheet, Text, TouchableOpacity} from 'react-native';

import {Theme} from './config';

/** Glyph for a file target (📕 pdf / 📄 note). */
export const fileGlyph = (path: string) =>
  /\.pdf$/i.test(path) ? '📕' : /\.epub$/i.test(path) ? '📗' : /\.docx$/i.test(path) ? '📝' : '📄';

/** A button that adopts the chosen design (border weight/colour), font and text
 *  size: used by the dashboard header and the in-card Refresh buttons so they
 *  match instead of being heavy black boxes on the lighter themes. */
// The user's corner radius (config.corners), overriding the design's own rounding
// on block frames and dashboard buttons. undefined = the design decides. Set from
// the loaded config before each dashboard render (see App) and by the Settings
// preview; module-level so every frame/button reads it without prop-drilling.
let cornerOverride: number | undefined;
export function setCornerRadius(r: number | undefined): void {
  cornerOverride = r;
}
export function cornerRadius(): number | undefined {
  return cornerOverride;
}

// The user's space between blocks (config.spacing.blocks), overriding the design's
// own margins; set alongside the corner radius, for the same reason.
let blockGapOverride: number | undefined;
export function setBlockGap(px: number | undefined): void {
  blockGapOverride = px;
}
export function blockGap(): number | undefined {
  return blockGapOverride;
}

// Look → Lines (a factor on every border width), Look → Spacing → inside blocks
// (px), Look → List rows (a factor on row padding); set like the corner radius.
let lineK = 1;
let innerOverride: number | undefined;
let rowK = 1;
export function setLook(lines: number, inner: number | undefined, rows: number): void {
  lineK = lines;
  innerOverride = inner;
  rowK = rows;
}
// Look → Text & font: block-title weight and alignment, set like the corner radius.
let titleFx: {fontWeight?: any; flex?: number; textAlign?: 'center'} | null = null;
export function setTitleLook(weight: string | undefined, center: boolean): void {
  titleFx = weight || center ? {...(weight ? {fontWeight: weight} : {}), ...(center ? {flex: 1, textAlign: 'center' as const} : {})} : null;
}
export const titleLook = () => titleFx;

/** Stable RN fontFamily name for a MyStyle font path (registered natively). */
export function fontFamilyFor(path: string): string {
  let h = 0;
  for (let i = 0; i < path.length; i++) h = (h * 31 + path.charCodeAt(i)) | 0;
  return 'udf' + (h >>> 0).toString(36);
}

export const lineFactor = () => lineK;
export const innerPad = () => innerOverride;
export const rowFactor = () => rowK;

/** `style` with every border width times the Lines factor (never under a hairline). */
export function weighLines(style: any): any {
  if (lineK === 1 || !style) return style;
  const flat: any = StyleSheet.flatten(style);
  const out: any = {...flat};
  for (const k of Object.keys(flat)) {
    if (/^border(Top|Bottom|Left|Right)?Width$/.test(k) && typeof flat[k] === 'number' && flat[k] > 0) {
      out[k] = Math.max(StyleSheet.hairlineWidth, flat[k] * lineK);
    }
  }
  return out;
}

export function themedBtnStyle(theme: Theme, s: number, font?: string) {
  const line = theme === 'gridgray' ? '#888888' : '#000000';
  const border =
    theme === 'minimal' || theme === 'airy' ? 0 : theme === 'grid' || theme === 'gridgray' ? StyleSheet.hairlineWidth : 1.5;
  const radius = cornerOverride ?? (theme === 'card' ? 12 : theme === 'ledger' || theme === 'underline' ? 0 : 8);
  const weighed = border > 0 ? Math.max(StyleSheet.hairlineWidth, border * lineK) : 0;
  const hs = Math.min(s, 1.35); // stay compact even at XL text size
  return {line, radius, border: weighed, fontSize: 14 * hs, ff: font ? {fontFamily: font} : null};
}

export function ThemedButton({
  theme,
  s,
  font,
  label,
  onPress,
  disabled,
}: {
  theme: Theme;
  s: number;
  font?: string;
  label: string;
  onPress: () => void;
  disabled?: boolean;
}): React.JSX.Element {
  const t = themedBtnStyle(theme, s, font);
  return (
    <TouchableOpacity
      style={{borderWidth: t.border, borderColor: t.line, borderRadius: t.radius, paddingVertical: 5, paddingHorizontal: 11, marginRight: 6, marginBottom: 4, opacity: disabled ? 0.5 : 1}}
      onPress={onPress}
      disabled={disabled}>
      <Text style={[{fontSize: t.fontSize, fontWeight: '600', color: t.line}, t.ff]}>{label}</Text>
    </TouchableOpacity>
  );
}

export function Btn({
  label,
  onPress,
  disabled,
  small,
}: {
  label: string;
  onPress: () => void;
  disabled?: boolean;
  small?: boolean;
}): React.JSX.Element {
  return (
    <TouchableOpacity
      style={[ui.btn, small && ui.btnSmall, disabled && ui.btnDisabled]}
      onPress={onPress}
      disabled={disabled}>
      <Text style={[ui.btnText, small && ui.btnTextSmall]}>{label}</Text>
    </TouchableOpacity>
  );
}

export const ui = StyleSheet.create({
  container: {flex: 1, backgroundColor: '#ffffff', padding: 14},
  header: {flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center'},
  title: {fontSize: 24, fontWeight: '700', color: '#000000', flexShrink: 1},
  row: {flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center'},
  headerBtns: {flexDirection: 'row', flexWrap: 'nowrap', alignItems: 'center', flexShrink: 0},
  iconBtn: {flexDirection: 'row', alignItems: 'center', borderWidth: 2, borderColor: '#000000', paddingVertical: 4, paddingHorizontal: 12, marginLeft: 6},
  iconText: {fontSize: 18, fontWeight: '700', color: '#000000'},
  hint: {fontSize: 12, color: '#000000', marginTop: 6, marginBottom: 8},
  zoneGrid: {flexDirection: 'row', alignItems: 'flex-start'},
  zoneCol: {flex: 1, paddingHorizontal: 4},
  itemsWrap: {flexDirection: 'row', flexWrap: 'wrap'},
  gridCell: {width: '50%'},
  btn: {borderWidth: 2, borderColor: '#000000', paddingVertical: 9, paddingHorizontal: 14, marginRight: 8, marginBottom: 8},
  btnSmall: {paddingVertical: 5, paddingHorizontal: 9, marginRight: 6, marginBottom: 6},
  btnDisabled: {borderColor: '#999999'},
  btnText: {fontSize: 15, fontWeight: '600', color: '#000000'},
  btnTextSmall: {fontSize: 13},
  // zones: shared
  zoneMeta: {fontSize: 11, color: '#444444'},
  metaMono: {fontFamily: 'monospace', fontSize: 10, color: '#777777'},
  listItem: {fontSize: 14, color: '#000000', paddingVertical: 6},
  noteHead: {fontSize: 14, fontWeight: '600', color: '#000000', marginTop: 6},
  pageLine: {fontSize: 13, color: '#000000', paddingVertical: 3, paddingLeft: 14},
  pageNum: {fontFamily: 'monospace', fontSize: 12, color: '#333333'},
  empty: {fontSize: 13, color: '#666666', paddingVertical: 6},
  // clips zone
  clipChip: {fontSize: 11, color: '#000000', borderWidth: 1, borderColor: '#000000', borderRadius: 999, paddingHorizontal: 7, paddingVertical: 1, marginRight: 5, marginBottom: 3},
  clipAdd: {fontSize: 11, color: '#37568a', fontWeight: '600', marginRight: 8, marginBottom: 3},
  // Clip action buttons (Label / Paste): bordered black pills, high contrast and
  // a real tap target for e-ink (the old muted-blue 11px glyphs were too small).
  clipBtn: {fontSize: 14, color: '#000000', fontWeight: '700', borderWidth: 1.5, borderColor: '#000000', borderRadius: 7, paddingHorizontal: 10, paddingVertical: 4, marginRight: 7, marginBottom: 3, overflow: 'hidden'},
  clipDel: {fontSize: 20, color: '#000000', fontWeight: '700', marginLeft: 'auto', paddingHorizontal: 4},
  // To-do mode. Monochrome by necessity (1-bit e-ink): state reads as fill,
  // outline and strike-through, never colour.
  clipCheck: {width: 20, height: 20, borderWidth: 1.5, borderColor: '#000000', borderRadius: 4, alignItems: 'center', justifyContent: 'center', marginRight: 7},
  clipCheckOn: {width: 20, height: 20, borderWidth: 1.5, borderColor: '#000000', backgroundColor: '#000000', borderRadius: 4, alignItems: 'center', justifyContent: 'center', marginRight: 7},
  clipCheckMark: {fontSize: 13, lineHeight: 15, color: '#ffffff', fontWeight: '700'},
  clipDoneText: {textDecorationLine: 'line-through', color: '#8a8a8a'},
  clipTab: {fontSize: 12, color: '#000000', borderWidth: 1.2, borderColor: '#000000', paddingHorizontal: 11, paddingVertical: 3, marginRight: 6, marginBottom: 4, borderRadius: 999},
  clipTabOn: {fontSize: 12, color: '#ffffff', backgroundColor: '#000000', borderWidth: 1.2, borderColor: '#000000', paddingHorizontal: 11, paddingVertical: 3, marginRight: 6, marginBottom: 4, borderRadius: 999, overflow: 'hidden'},
  clipChipAdd: {fontSize: 11, color: '#000000', borderWidth: 1, borderStyle: 'dashed', borderColor: '#000000', borderRadius: 999, paddingHorizontal: 8, paddingVertical: 1, marginRight: 5, marginBottom: 3},
  clipStrikeBar: {position: 'absolute', left: '-4%', right: '-4%', top: '50%', height: 2, backgroundColor: '#000000', transform: [{rotate: '-14deg'}]},
  clipClear: {fontSize: 11.5, color: '#000000', borderWidth: 1, borderColor: '#000000', borderRadius: 999, paddingHorizontal: 10, paddingVertical: 2, marginBottom: 4},
  // Recognized text of an OCR clip, shown in place of the thumbnail.
  clipText: {fontSize: 15, color: '#000000', lineHeight: 20},
  clipTextBox: {borderWidth: 1, borderColor: '#000000', borderRadius: 6, backgroundColor: '#ffffff', padding: 8},
  // Per-clip card: a header band (source + labels, tap to collapse) + body.
  clipCard: {borderWidth: 1, borderColor: '#000000', borderRadius: 8, backgroundColor: '#ffffff', overflow: 'hidden'},
  clipCardHead: {flexDirection: 'row', alignItems: 'center', paddingHorizontal: 8, paddingVertical: 6, backgroundColor: '#f2f2f2', borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: '#000000'},
  clipCardBody: {padding: 8},
  clipChevron: {fontSize: 15, color: '#000000', fontWeight: '700', paddingLeft: 8},
  // In-module label filter: "no label" chip (grey to set it apart from labels).
  clipNoLabel: {fontSize: 11, color: '#666666', borderWidth: 1, borderColor: '#999999', borderRadius: 999, paddingHorizontal: 7, paddingVertical: 1, marginRight: 5, marginBottom: 3},
  clipNoLabelOn: {fontSize: 11, color: '#ffffff', backgroundColor: '#777777', borderWidth: 1, borderColor: '#777777', borderRadius: 999, paddingHorizontal: 7, paddingVertical: 1, marginRight: 5, marginBottom: 3, overflow: 'hidden'},
  clipInput: {borderWidth: 1, borderColor: '#000000', borderRadius: 6, paddingHorizontal: 8, paddingVertical: 4, fontSize: 13, color: '#000000', marginTop: 3, backgroundColor: '#ffffff'},
  clipChipOn: {fontSize: 11, color: '#ffffff', backgroundColor: '#000000', borderWidth: 1, borderColor: '#000000', borderRadius: 999, paddingHorizontal: 7, paddingVertical: 1, marginRight: 5, marginBottom: 3, overflow: 'hidden'},
  modalScrim: {flex: 1, backgroundColor: 'rgba(0,0,0,0.35)', justifyContent: 'center', alignItems: 'center', padding: 24},
  modalCard: {width: '100%', maxWidth: 460, backgroundColor: '#ffffff', borderWidth: 1, borderColor: '#000000', borderRadius: 10, padding: 16},
  modalTitle: {fontSize: 15, fontWeight: '700', color: '#000000', marginBottom: 10},
  // search zone
  searchBar: {flexDirection: 'row', alignItems: 'center', borderWidth: 1.5, borderColor: '#000000', borderRadius: 8, paddingHorizontal: 10, paddingVertical: 4, marginBottom: 8},
  searchInput: {flex: 1, color: '#000000', paddingVertical: 6, paddingHorizontal: 8, margin: 0},
  searchClear: {paddingHorizontal: 6, paddingVertical: 2},
  searchGroup: {marginBottom: 6},
  searchGroupLabel: {fontFamily: 'monospace', letterSpacing: 1, color: '#777777', textTransform: 'uppercase', marginTop: 4, marginBottom: 2},
  searchRow: {flexDirection: 'row', alignItems: 'center', paddingVertical: 6, paddingHorizontal: 2},
  searchIcon: {width: 22, textAlign: 'center', color: '#000000'},
  searchName: {flexShrink: 1, color: '#000000', fontWeight: '500', marginLeft: 4},
  searchPath: {fontFamily: 'monospace', color: '#888888', marginLeft: 'auto', paddingLeft: 8},
  refreshRow: {flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', marginBottom: 4},
  // theme: ledger
  ledgerZone: {borderTopWidth: 1, borderColor: '#000000', paddingTop: 8, marginTop: 12},
  ledgerHead: {flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between'},
  ledgerLabel: {fontSize: 11, letterSpacing: 1.6, fontWeight: '700', color: '#000000', textTransform: 'uppercase'},
  // theme: boxed
  boxFrame: {borderWidth: 1.5, borderColor: '#000000', borderRadius: 8, overflow: 'hidden', marginBottom: 10},
  boxCap: {backgroundColor: '#000000', paddingVertical: 4, paddingHorizontal: 10, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center'},
  boxCapText: {color: '#ffffff', fontWeight: '700', fontSize: 13},
  boxCapMeta: {color: '#cccccc', fontFamily: 'monospace', fontSize: 10},
  boxBody: {paddingVertical: 7, paddingHorizontal: 10},
  // theme: airy
  airyZone: {marginTop: 20},
  airyLabel: {fontSize: 12, letterSpacing: 1.3, fontWeight: '700', color: '#666666', textTransform: 'uppercase', marginBottom: 5},
  // theme: compact (dense, hairline underline header)
  cmpZone: {marginBottom: 8},
  cmpHead: {flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', borderBottomWidth: 1, borderColor: '#000000', paddingBottom: 2, marginBottom: 4},
  cmpLabel: {fontWeight: '700', color: '#000000'},
  // theme: card (rounded, lightly filled)
  cardZone: {borderWidth: 1.5, borderColor: '#000000', borderRadius: 12, backgroundColor: '#f5f5f3', padding: 11, marginBottom: 10},
  cardHead: {flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', marginBottom: 5},
  cardLabel: {fontWeight: '700', color: '#000000'},
  // theme: minimal (no frame, tiny grey title)
  minZone: {marginBottom: 16},
  minHead: {flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', marginBottom: 3},
  minLabel: {color: '#999999', letterSpacing: 0.5},
  // theme: underline (headline rule)
  undZone: {marginBottom: 14},
  undHead: {flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', borderBottomWidth: 3, borderColor: '#000000', paddingBottom: 3, marginBottom: 6},
  undLabel: {fontWeight: '800', color: '#000000'},
  // apps variants
  appUnderline: {fontSize: 13, color: '#000000', borderBottomWidth: 1.5, borderColor: '#000000', marginRight: 14, marginBottom: 4, paddingBottom: 1},
  appTile: {borderWidth: 1.5, borderColor: '#000000', borderRadius: 7, paddingVertical: 6, paddingHorizontal: 12, marginRight: 6, marginBottom: 6, fontSize: 13, fontWeight: '600', color: '#000000'},
  appPlain: {fontSize: 14, fontWeight: '600', color: '#000000', marginRight: 18, marginBottom: 4},
  chip: {borderWidth: 1.2, borderColor: '#000000', borderRadius: 999, paddingVertical: 3, paddingHorizontal: 10, marginRight: 6, marginBottom: 6, fontSize: 13, color: '#000000'},
  inlineKw: {fontWeight: '700', color: '#000000'},
  // config
  titleInput: {borderWidth: 1.5, borderColor: '#000000', borderRadius: 6, paddingHorizontal: 10, paddingVertical: 8, fontSize: 15, color: '#000000', backgroundColor: '#ffffff'},
  status: {fontSize: 12, color: '#000000', marginBottom: 6},
  pickerFull: {flex: 1, borderWidth: 1, borderColor: '#000000', marginTop: 6},
  pickerItem: {fontSize: 15, color: '#000000', padding: 11, borderBottomWidth: 1, borderColor: '#cccccc'},
  pickerRow: {flexDirection: 'row', alignItems: 'center', borderBottomWidth: 1, borderColor: '#cccccc'},
  pickerRowText: {flex: 1, fontSize: 15, color: '#000000', padding: 11},
  pickerRowSel: {backgroundColor: '#efefef'},
  pickerAdd: {borderWidth: 1.5, borderColor: '#000000', borderRadius: 6, paddingVertical: 3, paddingHorizontal: 9, marginRight: 8},
  // stepper / structured settings
  subLabel: {fontSize: 11, color: '#666666', marginTop: 8, marginBottom: 4},
  clockPreview: {borderWidth: 1.5, borderColor: '#000000', borderRadius: 8, padding: 12, marginLeft: 12, marginTop: 4, minWidth: 170, backgroundColor: '#ffffff', alignItems: 'flex-start'},
  choice: {borderWidth: 1.5, borderColor: '#000000', borderRadius: 8, paddingVertical: 10, paddingHorizontal: 14, marginRight: 8, marginBottom: 8},
  choiceOn: {backgroundColor: '#000000'},
  choiceText: {fontSize: 14, color: '#000000', fontWeight: '600'},
  choiceTextOn: {color: '#ffffff'},
  zoneRow: {flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', borderBottomWidth: 1, borderColor: '#dddddd', paddingVertical: 8},
  zoneRowText: {fontSize: 14, color: '#000000', flexShrink: 1},
  zoneRowBtns: {flexDirection: 'row'},
  contentCard: {borderWidth: 1, borderColor: '#000000', borderRadius: 8, padding: 10, marginTop: 10},
  // per-column placement canvas (Step 2)
  colBox: {borderWidth: 1, borderColor: '#000000', borderRadius: 8, padding: 7, marginHorizontal: 3},
  colHead: {fontFamily: 'monospace', fontSize: 10, letterSpacing: 1, textTransform: 'uppercase', color: '#666666', textAlign: 'center', marginBottom: 6},
  secItem: {marginBottom: 8, paddingBottom: 8, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: '#bbbbbb'},
  secName: {fontSize: 17, fontWeight: '700', color: '#000000', marginBottom: 4},
  secCtrls: {flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center'},
  cfgExpander: {borderTopWidth: 1, borderColor: '#cccccc', marginTop: 6, paddingTop: 6},
  itemRow: {flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: 4},
  itemText: {fontSize: 13, color: '#000000', flexShrink: 1},
  miniBtn: {borderWidth: 1.5, borderColor: '#000000', borderRadius: 6, paddingVertical: 3, paddingHorizontal: 8, marginLeft: 5},
  miniBtnText: {fontSize: 13, color: '#000000', fontWeight: '600'},
  miniBtnBig: {borderWidth: 1, borderRadius: 8, paddingVertical: 8, paddingHorizontal: 12, marginLeft: 0, marginRight: 6, marginBottom: 6},
  miniBtnTextBig: {fontSize: 19},
  // add-block dropdown menu (Step 2)
  addMenu: {borderWidth: 1, borderColor: '#000000', borderRadius: 8, marginTop: 6, marginBottom: 6, overflow: 'hidden', backgroundColor: '#ffffff'},
  addItem: {flexDirection: 'row', alignItems: 'center', paddingVertical: 9, paddingHorizontal: 11, borderBottomWidth: 1, borderColor: '#e6e6e6'},
  addItemIcon: {width: 24, fontSize: 15, textAlign: 'center'},
  addItemText: {fontSize: 14, color: '#000000', fontWeight: '600', marginLeft: 4},
  // per-module help (ⓘ)
  helpBackdrop: {flex: 1, backgroundColor: 'rgba(0,0,0,0.35)', alignItems: 'center', justifyContent: 'center', padding: 24},
  helpCard: {backgroundColor: '#ffffff', borderWidth: 2, borderColor: '#000000', borderRadius: 12, padding: 18, maxWidth: 560, width: '100%'},
  helpTitle: {fontSize: 18, fontWeight: '700', color: '#000000', marginBottom: 10},
  helpLabel: {fontSize: 11, letterSpacing: 1, textTransform: 'uppercase', fontWeight: '700', color: '#666666', marginTop: 10, marginBottom: 3},
  helpBody: {fontSize: 14, lineHeight: 21, color: '#222222'},
  helpBtn: {alignSelf: 'flex-end', marginTop: 16, borderWidth: 2, borderColor: '#000000', borderRadius: 8, paddingVertical: 7, paddingHorizontal: 16},
  helpBtnText: {fontSize: 14, fontWeight: '700', color: '#000000'},
  // wizard
  cfgGroup: {borderWidth: 2, borderColor: '#000000', borderRadius: 10, marginBottom: 12, overflow: 'hidden'},
  cfgGroupHead: {flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: 11, paddingHorizontal: 13, backgroundColor: '#eeeeee'},
  cfgGroupTitle: {fontSize: 14, fontWeight: '700', color: '#000000', letterSpacing: 0.5},
  cfgGroupChevron: {fontSize: 16, color: '#000000'},
  cfgGroupBody: {paddingHorizontal: 13, paddingBottom: 12, borderTopWidth: 2, borderColor: '#000000'},
  wizTitle: {fontSize: 22, fontWeight: '700', color: '#000000'},
  wizStepTag: {fontSize: 12, letterSpacing: 1.5, textTransform: 'uppercase', color: '#666666', fontWeight: '700', marginTop: 10, marginBottom: 8},
  navBar: {flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingTop: 10, marginTop: 6, borderTopWidth: 1, borderColor: '#dddddd'},
  navLeft: {flexDirection: 'row', alignItems: 'center', flexShrink: 1, flexWrap: 'wrap'},
  navBtn: {borderWidth: 2, borderColor: '#000000', borderRadius: 9, paddingVertical: 9, paddingHorizontal: 13, marginRight: 6, marginBottom: 4},
  navBtnPri: {backgroundColor: '#000000'},
  navBtnText: {fontSize: 14, fontWeight: '700', color: '#000000'},
  navBtnTextPri: {color: '#ffffff'},
  snapWrap: {flexDirection: 'row', flexWrap: 'wrap'},
  snap: {borderWidth: 2, borderColor: '#000000', borderRadius: 10, padding: 8, marginRight: 14, marginBottom: 14, alignItems: 'center'},
  snapOn: {borderWidth: 3},
  snapLabel: {fontSize: 14, fontWeight: '700', color: '#000000', textAlign: 'center', marginTop: 8},
  snapLabelOn: {textDecorationLine: 'underline'},
  // ko-fi footer (same look as SmartNote AI's)
  kofiRow: {flexDirection: 'row', alignItems: 'center', borderTopWidth: 1, borderColor: '#000000', paddingTop: 8, marginTop: 8},
  kofiText: {fontSize: 12, color: '#000000', lineHeight: 17},
  kofiLink: {fontSize: 12, color: '#000000', fontWeight: '700', marginTop: 2},
  kofiQr: {width: 74, height: 74, borderWidth: 1, borderColor: '#000000', marginLeft: 10},
  // schematic mini page
  miniPage: {borderWidth: 1, borderColor: '#000000', borderRadius: 8, backgroundColor: '#ffffff', padding: 7, overflow: 'hidden'},
  miniPageTitle: {fontSize: 10, fontWeight: '700', color: '#000000', marginBottom: 5},
  // mini zone (labelled, schematic)
  mzBoxed: {borderWidth: 1.3, borderColor: '#000000', borderRadius: 5, overflow: 'hidden', marginBottom: 6},
  mzCap: {backgroundColor: '#000000', paddingVertical: 2, paddingHorizontal: 5},
  mzCapText: {color: '#ffffff', fontSize: 8, fontWeight: '700'},
  mzBody: {padding: 5},
  mzLedger: {marginBottom: 9},
  mzAiry: {marginBottom: 11},
  mzLabelText: {fontSize: 8, fontWeight: '700', color: '#000000', letterSpacing: 0.5, marginBottom: 4},
  mzLine: {height: 4, backgroundColor: '#cfcfcf', borderRadius: 2, marginBottom: 3},
  mzRule: {height: 1.4, backgroundColor: '#000000', marginBottom: 4},
});
