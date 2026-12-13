/**
 * The Calendar block's month view: shared by the dashboard block and the live
 * preview in Settings (like ClockFace). Always 6 rows, so the block keeps its
 * height from month to month. ◀ ▶ browse months; the title jumps back to today.
 * When `onOpen` is set (the block has a link), tapping the grid calls it. With
 * `onDay` (Daily notes), each day is its own tap target, and `hasNote` puts a
 * dot under the days that already have a note. `onWeek` / `onMonthName` do the
 * same for the week numbers and the month name (weekly / monthly notes); the
 * month name then no longer jumps back to today: a separate ↺ does.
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
  /** Daily notes: each day is its own tap target (overrides onOpen). */
  onDay?: (d: Date) => void;
  /** Daily notes: days that already have a note get a dot under the number. */
  hasNote?: (d: Date) => boolean;
  /** Weekly notes: a tap on a week number, with that row's Thursday (the day
   *  that decides its ISO week and year). */
  onWeek?: (thursday: Date) => void;
  hasWeekNote?: (thursday: Date) => boolean;
  /** Monthly notes: a tap on the month name, with the month's 1st. */
  onMonthName?: (first: Date) => void;
  hasMonthNote?: (first: Date) => boolean;
  /** Called with the first day of the month shown, on mount and on ◀ ▶ (Daily
   *  notes by month read that month's folder). */
  onMonth?: (first: Date) => void;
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
  const onMonth = p.onMonth;
  useEffect(() => {
    onMonth?.(new Date(y, m, 1));
  }, [y, m, onMonth]);

  const s = p.s;
  const ff = p.font ? {fontFamily: p.font} : null;
  const cellH = Math.round(30 * s);
  const dayFs = 15 * s;
  const wkW = p.weekNum !== 'off' ? Math.round(26 * s) : 0;
  const mark = Math.round(26 * s); // today's circle diameter
  const noteDot = (on: boolean, color = INK) => (
    <View
      style={{
        position: 'absolute',
        bottom: 0,
        width: Math.round(4 * s),
        height: Math.round(4 * s),
        borderRadius: 3 * s,
        backgroundColor: on ? color : 'transparent',
      }}
    />
  );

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
          {wkW > 0 &&
            (p.onWeek ? (
              (() => {
                const thu = r.days.find(d => d.date.getDay() === 4)!.date;
                return (
                  <TouchableOpacity
                    style={{width: wkW, height: cellH, justifyContent: 'center'}}
                    activeOpacity={0.5}
                    onPress={() => p.onWeek!(thu)}>
                    <Text style={[{textAlign: 'left', fontSize: 10 * s, color: INK, textDecorationLine: 'underline', fontVariant: ['tabular-nums']}, ff]}>
                      {r.week}
                    </Text>
                    {p.hasWeekNote?.(thu) ? noteDot(true) : null}
                  </TouchableOpacity>
                );
              })()
            ) : (
              <Text style={[{width: wkW, textAlign: 'left', fontSize: 10 * s, color: GREY, fontVariant: ['tabular-nums']}, ff]}>{r.week}</Text>
            ))}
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
            const dot = p.hasNote?.(d.date) ? noteDot(true, d.inMonth ? INK : FAINT) : null;
            const cell = (
              <>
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
                {dot}
              </>
            );
            const cellStyle = {flex: 1, height: cellH, alignItems: 'center', justifyContent: 'center'} as const;
            return p.onDay ? (
              <TouchableOpacity key={ci} style={cellStyle} activeOpacity={0.5} onPress={() => p.onDay!(d.date)}>
                {cell}
              </TouchableOpacity>
            ) : (
              <View key={ci} style={cellStyle}>
                {cell}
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
        {p.onMonthName ? (
          <View style={{flexDirection: 'row', alignItems: 'center', flexShrink: 1}}>
            <TouchableOpacity
              onPress={() => p.onMonthName!(new Date(y, m, 1))}
              activeOpacity={0.5}
              style={{flexShrink: 1, alignItems: 'center', paddingBottom: Math.round(6 * s)}}>
              <Text numberOfLines={1} style={[{fontSize: 15 * s, fontWeight: '700', color: INK, textAlign: 'center', textDecorationLine: 'underline'}, ff]}>
                {title}
              </Text>
              {noteDot(!!p.hasMonthNote?.(new Date(y, m, 1)))}
            </TouchableOpacity>
            {offset !== 0 && (
              <TouchableOpacity onPress={() => setOffset(0)} hitSlop={{top: 8, bottom: 8, left: 8, right: 8}} style={{paddingHorizontal: 8}}>
                <Text style={{fontSize: 15 * s, color: INK}}>↺</Text>
              </TouchableOpacity>
            )}
          </View>
        ) : (
          <TouchableOpacity onPress={() => setOffset(0)} disabled={offset === 0} style={{flexShrink: 1}}>
            <Text numberOfLines={1} style={[{fontSize: 15 * s, fontWeight: '700', color: INK, textAlign: 'center'}, ff]}>
              {title}
              {offset !== 0 ? '  ↺' : ''}
            </Text>
          </TouchableOpacity>
        )}
        {arrow('▶', 1)}
      </View>
      {p.onOpen && !p.onDay ? (
        <TouchableOpacity onPress={p.onOpen} activeOpacity={0.6}>
          {grid}
        </TouchableOpacity>
      ) : (
        grid
      )}
    </View>
  );
}
