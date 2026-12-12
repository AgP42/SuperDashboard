import {NativeModules} from 'react-native';

const readTextFile = jest.fn();
NativeModules.DashboardNative = {readTextFile, appendLog: jest.fn(() => Promise.resolve())};
jest.mock('../src/scanner', () => ({recentModifiedFiles: jest.fn(async () => [])}));

const {recentMatches, readRecentFor} = require('../src/recent');

test('recentMatches sorts files by kind', () => {
  expect(recentMatches('/Note/a.note', 'notes')).toBe(true);
  expect(recentMatches('/Document/b.PDF', 'notes')).toBe(false);
  expect(recentMatches('/Document/b.PDF', 'docs')).toBe(true);
  expect(recentMatches('/Document/c.epub', 'docs')).toBe(true);
  expect(recentMatches('/Document/d.docx', 'docs')).toBe(true);
  expect(recentMatches('/Note/a.note', 'docs')).toBe(false);
  expect(recentMatches('/Note/a.note')).toBe(true);
});

test('filters the whole list before capping, so a documents block still fills up', async () => {
  const notes = Array.from({length: 25}, (_, i) => `/Note/n${i}.note`);
  readTextFile.mockResolvedValue([...notes, '/Document/x.pdf', '/Document/y.epub'].join('\n'));
  expect(await readRecentFor('docs')).toEqual(['/Document/x.pdf', '/Document/y.epub']);
  expect(await readRecentFor('notes')).toHaveLength(20); // RECENT_MAX
  expect(await readRecentFor()).toHaveLength(20);
});
