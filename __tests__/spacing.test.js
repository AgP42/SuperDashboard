jest.mock('react-native', () => ({NativeModules: {DashboardNative: {}}}));
jest.mock('../src/perf', () => ({setPerfEnabled: () => {}}));
const {normalize} = require('../src/config');

test('spacing: only sane numbers are kept, clamped to 0-80 px', () => {
  expect(normalize({zones: []}).spacing).toBeUndefined();
  expect(normalize({zones: [], spacing: {blocks: 20, columns: -5, page: 500}}).spacing).toEqual({blocks: 20, columns: 0, page: 80});
  expect(normalize({zones: [], spacing: {blocks: 'x', page: 13.6}}).spacing).toEqual({page: 14});
  expect(normalize({zones: [], spacing: {inner: 6}}).spacing).toEqual({inner: 6});
});

test('lines and list rows: known values only, normal left out', () => {
  const c = normalize({zones: [], lines: 'bold', rows: 'airy'});
  expect(c.lines).toBe('bold');
  expect(c.rows).toBe('airy');
  const d = normalize({zones: [], lines: 'huge', rows: 'normal'});
  expect(d.lines).toBeUndefined();
  expect(d.rows).toBeUndefined();
});
