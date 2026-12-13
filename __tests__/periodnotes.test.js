import {normalize} from '../src/config';

jest.mock('react-native', () => ({NativeModules: {DashboardNative: {}}}));
jest.mock('sn-plugin-lib', () => ({NativeUIUtils: {}}));
jest.mock('../src/bubble', () => ({leavePlugin: () => {}}));
jest.mock('../src/open', () => ({openFile: () => {}}));
jest.mock('../src/dirlist', () => ({invalidateDirs: () => {}, parentDir: () => '', listDirCached: async () => []}));
jest.mock('../src/perf', () => ({setPerfEnabled: () => {}}));

const {dailyKey} = require('../src/create');

const weekly = {folder: '/n/Weekly', name: '{yyyy}-{week}'};
const monthly = {folder: '/n/Monthly', name: '{yyyy}-{mm}', byMonth: true}; // by month still works in the files

test('a week is named by its Thursday: ISO week and ISO year', () => {
  expect(dailyKey(new Date(2026, 11, 10), weekly)).toBe('2026-W50.note');
  // Mon 30 Dec 2024 is in week 1 of 2025: its Thursday is 2 Jan 2025.
  expect(dailyKey(new Date(2025, 0, 2), weekly)).toBe('2025-W01.note');
});

test('a month note, by month', () => {
  expect(dailyKey(new Date(2026, 11, 1), monthly)).toBe('2026_12/2026-12.note');
});

test('monthly notes by year', () => {
  expect(dailyKey(new Date(2026, 11, 1), {folder: '/n/Monthly', name: '{yyyy}-{mm}', byYear: true})).toBe('2026/2026-12.note');
  // a "by month" from 2.5.11-2.5.15 becomes "by year"
  const c = normalize({zones: [{type: 'calendar', monthly: {folder: '/n/M', name: '{yyyy}-{mm}', byMonth: true}}]});
  expect(c.zones[0].monthly).toEqual({folder: '/n/M', name: '{yyyy}-{mm}', byYear: true});
});

test('weekly / monthly settings are checked; time tags dropped, empty names get their default', () => {
  const cfg = normalize({zones: [{type: 'calendar', weekly: {name: '{stamp}'}, monthly: {folder: '/x/', name: 'M {mm} {time}'}}]});
  expect(cfg.zones[0].weekly).toEqual({folder: '/storage/emulated/0/Note/Weekly', name: '{yyyy}-{week}'});
  expect(cfg.zones[0].monthly).toEqual({folder: '/x', name: 'M {mm}'});
  expect(normalize({zones: [{type: 'calendar', weekly: 'yes'}]}).zones[0].weekly).toBeUndefined();
});

test('weekly notes by year: the folder is the ISO year (its Thursday)', () => {
  expect(dailyKey(new Date(2025, 0, 2), {folder: '/n/Weekly', name: '{yyyy}-{week}', byYear: true})).toBe('2025/2025-W01.note');
});
