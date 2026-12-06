/**
 * The Calculator block's body: display, keypad, short history, and two paste
 * buttons (the result alone, or the whole calculation "12 × 3,5 = 42") that put
 * the text on the note open behind the dashboard. Engine in calc.ts.
 *
 * e-ink: only the display and history re-render on a key press; no animation.
 */
import React, {useState} from 'react';
import {Text, TouchableOpacity, View} from 'react-native';

import {formatExpr, formatNumber, pressKey, tryEvaluate} from './calc';
import type {Theme} from './config';
import {pasteText} from './paste';
import {themedBtnStyle} from './ui';

/** Keypad rows (5 columns); '' = an empty cell. '=' is two cells wide. */
const KEYS: string[][] = [
  ['C', '(', ')', '⌫', '÷'],
  ['√', '7', '8', '9', '×'],
  ['^', '4', '5', '6', '−'],
  ['%', '1', '2', '3', '+'],
  ['', '0', '.', '='],
];
/** Digits and the decimal point stay white; every function/operator key is light grey. */
const isEntryKey = (k: string) => (k >= '0' && k <= '9') || k === '.';
const KEY_GREY = '#e4e4e4';

interface Done {
  expr: string;
  value: number;
}

// Session memory (module-level): the calculation survives the dashboard closing
// to paste, and the history survives re-renders, until the plugin is reloaded.
let memExpr = '';
let memFresh = false;
let memLast: Done | null = null;
let memHistory: Done[] = [];
const HISTORY_MAX = 5;

export function deviceDecimal(): '.' | ',' {
  try {
    return (1.5).toLocaleString().includes(',') ? ',' : '.';
  } catch {
    return '.';
  }
}

export function Calculator({theme, s, font, decimal}: {theme: Theme; s: number; font?: string; decimal: '.' | ','}): React.JSX.Element {
  const [expr, setExpr] = useState(memExpr);
  const [fresh, setFresh] = useState(memFresh); // expr is a just-computed result
  const [last, setLast] = useState<Done | null>(memLast);
  const [history, setHistory] = useState<Done[]>(memHistory);
  const [error, setError] = useState(false);
  const [busy, setBusy] = useState(false);

  const put = (e: string, f: boolean) => {
    memExpr = e;
    memFresh = f;
    setExpr(e);
    setFresh(f);
    setError(false);
  };

  const press = (k: string) => {
    if (k === '=') {
      if (!expr || fresh) return;
      const v = tryEvaluate(expr);
      if (v === null) {
        setError(true);
        return;
      }
      const done = {expr, value: v};
      memLast = done;
      setLast(done);
      memHistory = [done, ...memHistory.filter(h => h.expr !== expr)].slice(0, HISTORY_MAX);
      setHistory(memHistory);
      // The result becomes the new expression (internal '.' decimal), so an
      // operator continues from it. An exponent result ("1e+18") can't be typed
      // on: the next key starts a new calculation.
      const r = formatNumber(v, '.');
      put(/e/.test(r) ? '' : r.replace(/^-/, '−'), true);
      return;
    }
    put(pressKey(expr, k, fresh), false);
  };

  // What the paste buttons would put on the note: the last "=" while its result
  // is still displayed, else the live value of the expression being typed.
  const source: Done | null = fresh && last ? last : (() => {
    const v = expr ? tryEvaluate(expr) : null;
    return v === null ? null : {expr, value: v};
  })();
  const preview = !fresh && expr ? tryEvaluate(expr) : null;

  const doPaste = async (full: boolean) => {
    if (!source || busy) return;
    const res = formatNumber(source.value, decimal);
    const text = full ? `${formatExpr(source.expr, decimal)} = ${res}` : res;
    setBusy(true);
    try {
      await pasteText(text);
    } finally {
      setBusy(false);
    }
  };

  const t = themedBtnStyle(theme, s, font);
  const ff = font ? {fontFamily: font} : null;
  const keyH = Math.round(40 * Math.min(s, 1.4));
  const keyFs = 18 * Math.min(s, 1.4);
  const shownExpr = fresh && last ? formatNumber(last.value, decimal) : expr ? formatExpr(expr, decimal) : '0';
  const resLine = fresh && last ? `${formatExpr(last.expr, decimal)} =` : preview !== null ? `= ${formatNumber(preview, decimal)}` : ' ';
  const pasteRes = source ? formatNumber(source.value, decimal) : '';
  const pasteFull = source ? `${formatExpr(source.expr, decimal)} = ${pasteRes}` : '';

  return (
    <View>
      {/* Display: the secondary line on top (previous calc or live result), the entry below. */}
      <View style={{borderWidth: t.border || 1, borderColor: t.line, borderRadius: t.radius, paddingHorizontal: 10, paddingVertical: 6, marginBottom: 8}}>
        <Text numberOfLines={1} style={[{fontSize: 13 * s, color: '#666666', textAlign: 'right'}, ff]}>
          {error ? 'Error' : resLine}
        </Text>
        <Text numberOfLines={1} adjustsFontSizeToFit style={[{fontSize: 24 * s, fontWeight: '700', color: '#000000', textAlign: 'right', fontVariant: ['tabular-nums']}, ff]}>
          {shownExpr}
        </Text>
      </View>

      {KEYS.map((row, ri) => (
        <View key={ri} style={{flexDirection: 'row', marginBottom: 5}}>
          {/* Each key sits in a cell padded by 2.5 px: the padding is inside the flex
              item, so a 2-wide '=' lines up exactly with the two columns above it. */}
          {row.map((k, ci) => (
            <View key={ci} style={{flex: k === '=' ? 2 : 1, paddingHorizontal: 2.5}}>
              {k !== '' && (
                <TouchableOpacity
                  onPress={() => press(k)}
                  activeOpacity={0.5}
                  style={{
                    height: keyH,
                    alignItems: 'center',
                    justifyContent: 'center',
                    borderWidth: k === '=' ? 0 : t.border || 1,
                    borderColor: t.line,
                    borderRadius: t.radius,
                    backgroundColor: k === '=' ? '#000000' : isEntryKey(k) ? '#ffffff' : KEY_GREY,
                  }}>
                  <Text style={[{fontSize: keyFs, fontWeight: '600', color: k === '=' ? '#ffffff' : '#000000'}, ff]}>{k === '.' ? decimal : k}</Text>
                </TouchableOpacity>
              )}
            </View>
          ))}
        </View>
      ))}

      {/* Paste onto the note behind the dashboard. */}
      <View style={{flexDirection: 'row', flexWrap: 'wrap', marginTop: 4}}>
        <PasteBtn t={t} ff={ff} s={s} disabled={!source || busy} label={source ? `→ ${pasteRes}` : '→ result'} onPress={() => doPaste(false)} />
        <PasteBtn t={t} ff={ff} s={s} disabled={!source || busy} label={source ? `→ ${pasteFull}` : '→ calculation = result'} onPress={() => doPaste(true)} />
      </View>

      {history.length > 0 && (
        <View style={{marginTop: 6}}>
          {history.map((h, i) => (
            <TouchableOpacity key={i} onPress={() => put(h.expr, false)}>
              <Text numberOfLines={1} style={[{fontSize: 12 * s, color: '#555555', paddingVertical: 3}, ff]}>
                {formatExpr(h.expr, decimal)} = {formatNumber(h.value, decimal)}
              </Text>
            </TouchableOpacity>
          ))}
        </View>
      )}
    </View>
  );
}

function PasteBtn({t, ff, s, label, onPress, disabled}: {t: ReturnType<typeof themedBtnStyle>; ff: any; s: number; label: string; onPress: () => void; disabled: boolean}) {
  return (
    <TouchableOpacity
      onPress={onPress}
      disabled={disabled}
      style={{borderWidth: t.border || 1, borderColor: t.line, borderRadius: t.radius, paddingVertical: 5, paddingHorizontal: 10, marginRight: 6, marginBottom: 5, opacity: disabled ? 0.4 : 1, maxWidth: '100%'}}>
      <Text numberOfLines={1} style={[{fontSize: 13 * Math.min(s, 1.35), fontWeight: '600', color: '#000000'}, ff]}>
        {label}
      </Text>
    </TouchableOpacity>
  );
}
