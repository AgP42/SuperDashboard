jest.mock('react-native', () => ({NativeModules: {DashboardNative: {}}}));
jest.mock('../src/perf', () => ({setPerfEnabled: () => {}}));
const {normalize} = require('../src/config');

// A saved config (Save/load config, profiles.json) is the config written as JSON,
// read back through normalize(): every setting must come back unchanged.
test('a config with every recent setting survives save and load', () => {
  const cfg = normalize({
    theme: 'card',
    layout: {columns: 2, vmode: 'masonry'},
    corners: 6,
    spacing: {blocks: 24, columns: 16, page: 20, inner: 12},
    lines: 'bold',
    rows: 'airy',
    textPx: 21,
    textWeight: 'bold',
    titleWeight: 'light',
    titleAlign: 'center',
    headingPx: 16,
    zones: [
      {
        type: 'calendar',
        tap: 'daily',
        daily: {folder: '/storage/emulated/0/Note/Journal', byMonth: true, name: '{date} {day}', template: 'style_8mm_lines', recognition: true, landscape: true},
        weekly: {folder: '/storage/emulated/0/Note/Weekly', name: '{yyyy}-{week}', template: 'style_weekly_calendar'},
        monthly: {folder: '/storage/emulated/0/Note/Monthly', byMonth: true, name: '{yyyy}-{mm}'},
      },
      {
        type: 'quick',
        title: 'Create',
        display: 'list',
        presets: [
          {label: 'Meeting', icon: '👥', kind: 'note', folder: '/storage/emulated/0/Note/Meetings', byMonth: true, name: '{date} {folder}', template: 'style_white', recognition: true, landscape: true, ask: false, ifExists: 'another'},
          {label: 'Sketch', icon: '🎨', kind: 'drawing', folder: '/storage/emulated/0/Drawings', name: '{stamp}'},
          {label: 'Doc', icon: '', kind: 'doc', folder: '/storage/emulated/0/Document', name: '{stamp}'},
        ],
      },
    ],
  });
  const back = normalize(JSON.parse(JSON.stringify(cfg)));
  expect(back).toEqual(cfg);
  expect(back.spacing).toEqual({blocks: 24, columns: 16, page: 20, inner: 12});
  expect(back.lines).toBe('bold');
  expect(back.rows).toBe('airy');
  expect(back.zones[0].daily).toEqual({folder: '/storage/emulated/0/Note/Journal', byMonth: true, name: '{date} {day}', template: 'style_8mm_lines', recognition: true, landscape: true});
  expect(back.zones[0].weekly).toEqual({folder: '/storage/emulated/0/Note/Weekly', name: '{yyyy}-{week}', template: 'style_weekly_calendar'});
  expect(back.zones[0].monthly).toEqual({folder: '/storage/emulated/0/Note/Monthly', byMonth: true, name: '{yyyy}-{mm}'});
  expect(back.zones[1].presets[0]).toMatchObject({icon: '👥', byMonth: true, ask: false, ifExists: 'another', landscape: true, recognition: true});
  expect(back.zones[1].display).toBe('list');
});
