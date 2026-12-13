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

test('typed text sizes: clamped, rounded, and they win over S/M/L/XL', () => {
  const {normalize, textScaleOf, headingScaleOf} = require('../src/config');
  const c = normalize({textScale: 'S', textPx: 21.4, headingPx: 99});
  expect(c.textPx).toBe(21);
  expect(c.headingPx).toBe(40);
  expect(textScaleOf(c)).toBeCloseTo(1.5);
  expect(headingScaleOf({headingScale: 'L'})).toBeCloseTo(1.4);
  expect(normalize({textPx: 'big'}).textPx).toBeUndefined();
});

test('font weights and title alignment: kept when valid, dropped at their default', () => {
  const {normalize} = require('../src/config');
  const c = normalize({
    textWeight: 'medium',
    titleWeight: 'normal',
    titleAlign: 'center',
    zones: [{type: 'clock', font: '/storage/emulated/0/MyStyle/fonts/a.ttf', weight: 'light'}, {type: 'clock', weight: 'bold'}],
  });
  expect(c.textWeight).toBe('medium');
  expect(c.titleWeight).toBe('normal');
  expect(c.titleAlign).toBe('center');
  expect(c.zones[0]).toMatchObject({font: '/storage/emulated/0/MyStyle/fonts/a.ttf', weight: 'light'});
  expect(c.zones[1].weight).toBeUndefined();
  const d = normalize({textWeight: 'normal', titleWeight: 'heavy', titleAlign: 'right'});
  expect(d.textWeight).toBeUndefined();
  expect(d.titleWeight).toBeUndefined();
  expect(d.titleAlign).toBeUndefined();
});
