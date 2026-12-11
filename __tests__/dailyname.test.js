import {dailyName} from '../src/dates';

test('daily note names, three formats', () => {
  const d = new Date(2026, 11, 14); // Monday 14 December 2026
  expect(dailyName(d, 'iso')).toBe('2026-12-14');
  expect(dailyName(d, 'dmy')).toBe('14-12-2026');
  expect(dailyName(d, 'iso-day', 'en-US')).toBe('2026-12-14 Mon');
});

test('padding, month ends and leap day', () => {
  expect(dailyName(new Date(2026, 0, 5), 'iso')).toBe('2026-01-05');
  expect(dailyName(new Date(2028, 1, 29), 'iso')).toBe('2028-02-29');
  expect(dailyName(new Date(2026, 11, 31), 'dmy')).toBe('31-12-2026');
});

test('the weekday follows the locale, without a trailing dot', () => {
  const name = dailyName(new Date(2026, 11, 14), 'iso-day', 'fr-FR');
  expect(name.startsWith('2026-12-14 ')).toBe(true);
  expect(name.endsWith('.')).toBe(false);
});
