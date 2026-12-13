import {fillName, monthFolder} from '../src/dates';

jest.mock('react-native', () => ({NativeModules: {DashboardNative: {}}}));
jest.mock('sn-plugin-lib', () => ({NativeUIUtils: {}}));
jest.mock('../src/bubble', () => ({leavePlugin: () => {}}));
jest.mock('../src/open', () => ({openFile: () => {}}));
jest.mock('../src/dirlist', () => ({invalidateDirs: () => {}, parentDir: () => '', listDirCached: async () => []}));
jest.mock('../src/perf', () => ({setPerfEnabled: () => {}}));

const {uniqueName, presetFolder, presetName, extOf} = require('../src/create');

const d = new Date(2026, 11, 11, 22, 0, 39); // Friday 11 December 2026, 22:00:39

test('every tag, as the spec gives them', () => {
  expect(fillName('{stamp}', d)).toBe('20261211_220039');
  expect(fillName('{date}', d)).toBe('2026-12-11');
  expect(fillName('{date} {time}', d)).toBe('2026-12-11 2200');
  expect(fillName('{day}', d, 'en-US')).toBe('Fri');
  expect(fillName('Weekly {week}', d)).toBe('Weekly W50');
  expect(fillName('{folder} {date}', d, undefined, '/storage/emulated/0/Note/Meetings management')).toBe('Meetings management 2026-12-11');
});

test('an unknown tag stays as typed; bad characters become _; empty falls back to the stamp', () => {
  expect(fillName('Note {dat}', d)).toBe('Note {dat}');
  expect(fillName('a/b:c?', d)).toBe('a_b_c_');
  expect(fillName('   ', d)).toBe('20261211_220039');
});

test('month folders are year_month, one level only', () => {
  expect(monthFolder('/storage/emulated/0/Note/Daily', d)).toBe('/storage/emulated/0/Note/Daily/2026_12');
  expect(monthFolder('/x/', new Date(2027, 0, 3))).toBe('/x/2027_01');
});

test('a preset by month files into the month folder, but {folder} stays its own folder', () => {
  const p = {label: 'Meeting', icon: '', kind: 'note', folder: '/n/Meetings management', name: '{folder} {date}', byMonth: true};
  expect(presetFolder(p, d)).toBe('/n/Meetings management/2026_12');
  expect(presetName(p, d)).toBe('Meetings management 2026-12-11');
  expect(extOf(p)).toBe('.note');
  expect(extOf({...p, kind: 'doc'})).toBe('.docx');
});

test('uniqueName counts up from (2)', async () => {
  const taken = new Set(['Meeting', 'Meeting (2)']);
  expect(await uniqueName('Meeting', async n => taken.has(n))).toBe('Meeting (3)');
  expect(await uniqueName('Free', async n => taken.has(n))).toBe('Free');
});
