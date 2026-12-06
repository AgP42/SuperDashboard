/**
 * The Calendar block's month view: shared by the dashboard block and the live
 * preview in Settings (like ClockFace). Always 6 rows, so the block keeps its
 * height from month to month. ◀ ▶ browse months; the title jumps back to today.
 * When `onOpen` is set (the block has a link), tapping the grid calls it.
 *
 * e-ink: no per-minute tick; it only re-renders when the day changes (checked on
 * each dashboard open via `nonce`) or when the user browses.
 */
import React, {useEffect, useMemo, useState} from 'react';
import {Text, TouchableOpacity, View} from 'react-native';

import {deviceLocale, localeWeekStart, monthGrid, monthTitle, sameDay, WeekNum, weekdayHeaders, WeekStartDay} from './dates';
import type {WeekStart} from './config';

const INK = '#000000';
const GREY = '#8a8a8a';
const FAINT = '#c4c4c4';

export interface MonthViewProps {
  weekStart: WeekStart;
  weekNum: WeekNum;
  locale?: string;
  dayNames: 'letter' | 'short';
  today: 'fill' | 'ring' | 'underline';
  weekendGrey: boolean;
  otherMonths: boolean;
  /** Text scale (the dashboard text size). */
  s: number;
  font?: string;
  /** Tap on the grid → open the block's link. */
  onOpen?: () => void;
  /** Changes on each dashboard (re)open: re-reads "today" so a view left open overnight moves on. */
  nonce?: number;
}

function resolveStart(ws: WeekStart, locale?: string): WeekStartDay {
  if (ws === 'mon') return 1;
  if (ws === 'sun') return 0;
  if (ws === 'sat') return 6;
  return localeWeekStart(locale || deviceLocale());
}

export function MonthView(p: MonthViewProps): React.JSX.Element {
  const [now, setNow] = useState(() => new Date());
  const [offset, setOffset] = useState(0); // months away from the current one
  useEffect(() => {
    const d = new Date();
    if (!sameDay(d, now)) setNow(d);
    setOffset(0); // a reopened dashboard shows this month again
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [p.nonce]);

  const start = resolveStart(p.weekStart, p.locale);
  const shown = new Date(now.getFullYear(), now.getMonth() + offset, 1);
  const y = shown.getFullYear();
  const m = shown.getMonth();
  const rows = useMemo(() => monthGrid(y, m, start, p.weekNum), [y, m, start, p.weekNum]);
  const heads = useMemo(() => weekdayHeaders(p.locale, start, p.dayNames), [p.locale, start, p.dayNames]);
  const title = monthTitle(y, m, p.locale);

  const s = p.s;
  const ff = p.font ? {fontFamily: p.font} : null;
  const cellH = Math.round(30 * s);
  const dayFs = 15 * s;
  const wkW = p.weekNum !== 'off' ? Math.round(26 * s) : 0;
  const mark = Math.round(26 * s); // today's circle diameter

  const grid = (
    <View>
      <View style={{flexDirection: 'row', marginBottom: 2}}>
        {wkW > 0 && <View style={{width: wkW}} />}
        {heads.map((h, i) => {
          const dow = (start + i) % 7;
          const weekend = dow === 0 || dow === 6;
          return (
            <Text
              key={i}
              numberOfLines={1}
              style={[{flex: 1, textAlign: 'center', fontSize: 11 * s, fontWeight: '600', color: weekend && p.weekendGrey ? GREY : INK}, ff]}>
              {h}
            </Text>
          );
        })}
      </View>
      {rows.map((r, ri) => (
        <View key={ri} style={{flexDirection: 'row', alignItems: 'center', height: cellH}}>
          {wkW > 0 && (
            <Text style={[{width: wkW, textAlign: 'left', fontSize: 10 * s, color: GREY, fontVariant: ['tabular-nums']}, ff]}>{r.week}</Text>
          )}
          {r.days.map((d, ci) => {
            const dow = d.date.getDay();
            const isToday = d.inMonth && sameDay(d.date, now);
            if (!d.inMonth && !p.otherMonths) return <View key={ci} style={{flex: 1}} />;
            const color = !d.inMonth ? FAINT : (dow === 0 || dow === 6) && p.weekendGrey ? GREY : INK;
            const txt = (
              <Text
                style={[
                  {fontSize: dayFs, textAlign: 'center', color: isToday && p.today === 'fill' ? '#ffffff' : color, fontVariant: ['tabular-nums']},
                  isToday && {fontWeight: '700'},
                  isToday && p.today === 'underline' && {textDecorationLine: 'underline'},
                  ff,
                ]}>
                {d.date.getDate()}
              </Text>
            );
            return (
              <View key={ci} style={{flex: 1, alignItems: 'center', justifyContent: 'center'}}>
                {isToday && p.today !== 'underline' ? (
                  <View
                    style={{
                      width: mark,
                      height: mark,
                      borderRadius: mark / 2,
                      alignItems: 'center',
                      justifyContent: 'center',
                      backgroundColor: p.today === 'fill' ? INK : 'transparent',
                      borderWidth: p.today === 'ring' ? 1.5 : 0,
                      borderColor: INK,
                    }}>
                    {txt}
                  </View>
                ) : (
                  txt
                )}
              </View>
            );
          })}
        </View>
      ))}
    </View>
  );

  const arrow = (label: string, d: number) => (
    <TouchableOpacity onPress={() => setOffset(o => o + d)} hitSlop={{top: 8, bottom: 8, left: 8, right: 8}} style={{paddingHorizontal: 8}}>
      <Text style={{fontSize: 15 * s, color: INK}}>{label}</Text>
    </TouchableOpacity>
  );

  return (
    <View>
      <View style={{flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 4}}>
        {arrow('◀', -1)}
        <TouchableOpacity onPress={() => setOffset(0)} disabled={offset === 0} style={{flexShrink: 1}}>
          <Text numberOfLines={1} style={[{fontSize: 15 * s, fontWeight: '700', color: INK, textAlign: 'center'}, ff]}>
            {title}
            {offset !== 0 ? '  ↺' : ''}
          </Text>
        </TouchableOpacity>
        {arrow('▶', 1)}
      </View>
      {p.onOpen ? (
        <TouchableOpacity onPress={p.onOpen} activeOpacity={0.6}>
          {grid}
        </TouchableOpacity>
      ) : (
        grid
      )}
    </View>
  );
}
