import {NativeModules} from 'react-native';

const listDir = jest.fn();
NativeModules.DashboardNative = {listDir};

const {listDirCached, invalidateDirs, invalidateAllListings, parentDir, LIST_TTL} = require('../src/dirlist');

const entries = name => [{name, path: `/x/${name}`, isDir: false, mtime: 1}];

beforeEach(() => {
  listDir.mockReset();
  jest.spyOn(Date, 'now').mockReturnValue(999_999);
  invalidateAllListings(); // freshAfter = 999 999, before every listing below
  Date.now.mockReturnValue(1_000_000);
});
afterEach(() => jest.restoreAllMocks());

test('one native call per directory, shared by every walker', async () => {
  listDir.mockResolvedValue(entries('a.note'));
  const [a, b] = await Promise.all([listDirCached('/x'), listDirCached('/x')]);
  expect(a).toEqual(entries('a.note'));
  expect(b).toBe(a);
  await listDirCached('/x');
  expect(listDir).toHaveBeenCalledTimes(1);
});

test('expires after LIST_TTL, or sooner when the caller asks for a shorter max age', async () => {
  listDir.mockResolvedValue([]);
  await listDirCached('/x');
  Date.now.mockReturnValue(1_000_000 + 60_000);
  await listDirCached('/x');
  expect(listDir).toHaveBeenCalledTimes(1);
  await listDirCached('/x', 30_000);
  expect(listDir).toHaveBeenCalledTimes(2);
  Date.now.mockReturnValue(1_000_000 + 60_000 + LIST_TTL);
  await listDirCached('/x');
  expect(listDir).toHaveBeenCalledTimes(3);
});

test('invalidateDirs re-lists only the named folder', async () => {
  listDir.mockResolvedValue([]);
  await listDirCached('/x');
  await listDirCached('/y');
  invalidateDirs(['/x']);
  await listDirCached('/x');
  await listDirCached('/y');
  expect(listDir.mock.calls.map(c => c[0])).toEqual(['/x', '/y', '/x']);
});

test('a manual refresh never reuses a listing started before it', async () => {
  let release;
  listDir.mockReturnValueOnce(new Promise(r => (release = r))).mockResolvedValue(entries('new.note'));
  const old = listDirCached('/x');
  Date.now.mockReturnValue(1_000_001);
  invalidateAllListings();
  const fresh = listDirCached('/x');
  release(entries('old.note'));
  expect(await old).toEqual(entries('old.note'));
  expect(await fresh).toEqual(entries('new.note'));
  expect(await listDirCached('/x')).toEqual(entries('new.note'));
  expect(listDir).toHaveBeenCalledTimes(2);
});

test('a failed listing resolves to [] and is not retried on every open', async () => {
  listDir.mockRejectedValue(new Error('denied'));
  expect(await listDirCached('/locked')).toEqual([]);
  expect(await listDirCached('/locked')).toEqual([]);
  expect(listDir).toHaveBeenCalledTimes(1);
});

test('parentDir', () => {
  expect(parentDir('/storage/emulated/0/Note/a.note')).toBe('/storage/emulated/0/Note');
  expect(parentDir('')).toBe('');
});
