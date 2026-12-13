import {normalize} from '../src/config';

jest.mock('react-native', () => ({NativeModules: {DashboardNative: {}}}));
jest.mock('sn-plugin-lib', () => ({NativeUIUtils: {}}));
jest.mock('../src/bubble', () => ({leavePlugin: () => {}}));
jest.mock('../src/open', () => ({openFile: () => {}}));
jest.mock('../src/dirlist', () => ({invalidateDirs: () => {}, parentDir: () => '', listDirCached: async () => []}));
jest.mock('../src/perf', () => ({setPerfEnabled: () => {}}));

const {dailyKey, isCurrent} = require('../src/create');

const weekly = {folder: '/n/Weekly', name: '{yyyy}-{week}'};
const monthly = {folder: '/n/Monthly', name: '{yyyy}-{mm}', byMonth: true};

test('a week is named by its Thursday: ISO week and ISO year', () => {
  expect(dailyKey(new Date(2026, 11, 10), weekly)).toBe('2026-W50.note');
  // Mon 30 Dec 2024 is in week 1 of 2025: its Thursday is 2 Jan 2025.
  expect(dailyKey(new Date(2025, 0, 2), weekly)).toBe('2025-W01.note');
});

test('a month note, by month', () => {
  expect(dailyKey(new Date(2026, 11, 1), monthly)).toBe('2026_12/2026-12.note');
});

test('current day / week / month', () => {
  const now = new Date(2026, 11, 13); // Sunday 13 Dec 2026, ISO week 50
  expect(isCurrent(new Date(2026, 11, 10), 'week', now)).toBe(true);
  expect(isCurrent(new Date(2026, 11, 17), 'week', now)).toBe(false);
  expect(isCurrent(new Date(2025, 11, 11), 'week', now)).toBe(false); // week 50 a year before
  expect(isCurrent(new Date(2026, 11, 1), 'month', now)).toBe(true);
  expect(isCurrent(new Date(2025, 11, 1), 'month', now)).toBe(false);
  expect(isCurrent(new Date(2026, 11, 13), 'day', now)).toBe(true);
});

test('weekly / monthly settings are checked; time tags dropped, empty names get their default', () => {
  const cfg = normalize({zones: [{type: 'calendar', weekly: {name: '{stamp}'}, monthly: {folder: '/x/', name: 'M {mm} {time}'}}]});
  expect(cfg.zones[0].weekly).toEqual({folder: '/storage/emulated/0/Note/Weekly', name: '{yyyy}-{week}'});
  expect(cfg.zones[0].monthly).toEqual({folder: '/x', name: 'M {mm}'});
  expect(normalize({zones: [{type: 'calendar', weekly: 'yes'}]}).zones[0].weekly).toBeUndefined();
});
