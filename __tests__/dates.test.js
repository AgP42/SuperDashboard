import {isoWeek, usWeek, monthGrid, localeWeekStart, sameDay} from '../src/dates';

const ymd = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

describe('week numbers', () => {
  test('ISO edge cases', () => {
    expect(isoWeek(new Date(2026, 0, 1))).toBe(1); // Thu 1 Jan 2026
    expect(isoWeek(new Date(2027, 0, 1))).toBe(53); // Fri 1 Jan 2027 → week 53 of 2026
    expect(isoWeek(new Date(2024, 11, 30))).toBe(1); // Mon 30 Dec 2024 → week 1 of 2025
    expect(isoWeek(new Date(2026, 11, 6))).toBe(49);
  });
  test('US', () => {
    expect(usWeek(new Date(2026, 0, 1))).toBe(1);
    expect(usWeek(new Date(2026, 0, 4))).toBe(2); // first Sunday after a Thursday Jan 1
  });
});

describe('monthGrid', () => {
  test('always 6 rows of 7, starting on the chosen weekday', () => {
    for (const ws of [0, 1, 6]) {
      const g = monthGrid(2026, 1, ws); // Feb 2026
      expect(g).toHaveLength(6);
      g.forEach(r => expect(r.days).toHaveLength(7));
      g.forEach(r => expect(r.days[0].date.getDay()).toBe(ws));
    }
  });
  test('December 2026, Monday start', () => {
    const g = monthGrid(2026, 11, 1, 'iso');
    expect(ymd(g[0].days[0].date)).toBe('2026-11-30'); // Mon 30 Nov
    expect(g[0].days[0].inMonth).toBe(false);
    expect(ymd(g[0].days[1].date)).toBe('2026-12-01');
    expect(g[0].week).toBe(49);
    expect(g[4].week).toBe(53); // Mon 28 Dec → ISO week 53 of 2026
    expect(g[5].week).toBe(1); // the row of Mon 4 Jan 2027
  });
  test('ISO numbers stay right on a Sunday-start row', () => {
    const g = monthGrid(2026, 11, 0, 'iso'); // Sun 29 Nov … Sat 5 Dec: its Thursday is 3 Dec → week 49
    expect(ymd(g[0].days[0].date)).toBe('2026-11-29');
    expect(g[0].week).toBe(49);
  });
  test('no week numbers when off', () => {
    expect(monthGrid(2026, 11, 1).every(r => r.week === null)).toBe(true);
  });
  test('the days run consecutively (no DST skip)', () => {
    const g = monthGrid(2026, 2, 1); // March: DST change in Europe and the US
    const all = g.flatMap(r => r.days.map(d => d.date));
    for (let i = 1; i < all.length; i++) {
      const next = new Date(all[i - 1].getFullYear(), all[i - 1].getMonth(), all[i - 1].getDate() + 1);
      expect(sameDay(all[i], next)).toBe(true);
    }
  });
});

describe('localeWeekStart', () => {
  test.each([
    ['fr-FR', 1],
    ['en-GB', 1],
    ['en-US', 0],
    ['pt-BR', 0],
    ['ja-JP', 0],
    ['ar-EG', 6],
    ['de', 1],
    ['zh-Hans-CN', 1],
  ])('%s → %p', (l, d) => expect(localeWeekStart(l)).toBe(d));
});
