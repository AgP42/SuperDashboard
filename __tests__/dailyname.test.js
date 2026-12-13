import {fillName, LEGACY_DAILY_NAMES} from '../src/dates';

jest.mock('react-native', () => ({NativeModules: {DashboardNative: {}}}));
jest.mock('../src/perf', () => ({setPerfEnabled: () => {}}));
const {dayOnlyName} = require('../src/config');

// The 2.5.1-2.5.3 choices, as name formats, must give the very names those
// versions gave: existing daily notes are found by name.
const old = (d, fmt, locale) => fillName(LEGACY_DAILY_NAMES[fmt], d, locale);

test('the three old daily names, unchanged', () => {
  const d = new Date(2026, 11, 14); // Monday 14 December 2026
  expect(old(d, 'iso')).toBe('2026-12-14');
  expect(old(d, 'dmy')).toBe('14-12-2026');
  expect(old(d, 'iso-day', 'en-US')).toBe('2026-12-14 Mon');
});

test('padding, month ends and leap day', () => {
  expect(old(new Date(2026, 0, 5), 'iso')).toBe('2026-01-05');
  expect(old(new Date(2028, 1, 29), 'iso')).toBe('2028-02-29');
  expect(old(new Date(2026, 11, 31), 'dmy')).toBe('31-12-2026');
});

test('the weekday follows the locale, without a trailing dot', () => {
  const name = old(new Date(2026, 11, 14), 'iso-day', 'fr-FR');
  expect(name.startsWith('2026-12-14 ')).toBe(true);
  expect(name.endsWith('.')).toBe(false);
});

test('a daily name loses the tags that change during the day', () => {
  expect(dayOnlyName('{date} {time}')).toBe('{date}');
  expect(dayOnlyName('Journal {stamp} {day}')).toBe('Journal {day}');
  expect(dayOnlyName('{time}')).toBe('{date}');
  expect(dayOnlyName('Daily {dd}-{mm}')).toBe('Daily {dd}-{mm}');
});
