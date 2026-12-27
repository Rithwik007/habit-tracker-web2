import { describe, it, expect } from 'vitest';
import * as L from '../shared/habitLogic.js';

const TZ = 'Asia/Kolkata';
const run = (from, n, extra = {}) => Array.from({ length: n }, (_, i) => ({ date: L.addDays(from, i), status: 'completed', value: 1, ...extra }));
const habit = (o = {}) => ({ _id: 'h', profileId: 'p', createdAt: '2026-11-01T06:00:00Z', frequency: { type: 'daily' }, completions: [], ...o });
const ctx = (o = {}) => ({ today: '2026-12-15', tz: TZ, profileHistory: [{ profileId: 'p', activatedAt: '2026-11-01', deactivatedAt: null }], ...o });
const cur = (h, c) => L.calculateStreak(h, c).current;

describe('days', () => {
  it('rejects impossible dates', () => {
    for (const d of ['banana', '2026-02-31', '2026-1-1', '', null, {}, '2026-13-01']) expect(L.isValidDay(d)).toBe(false);
    expect(L.isValidDay('2028-02-29')).toBe(true);
  });
  it('resolves the local day at the same instant per timezone', () => {
    const t = '2026-12-10T18:31:00Z';
    expect(L.localDay(t, 'Asia/Kolkata')).toBe('2026-12-11');
    expect(L.localDay(t, 'America/Los_Angeles')).toBe('2026-12-10');
    expect(L.localClock('2026-12-10T18:30:00Z', 'Asia/Kolkata')).toEqual({ day: '2026-12-11', minutes: 0 });
  });
});

describe('streaks', () => {
  it('does not break mid-morning in Los Angeles (was 0 after 10:30 AM)', () => {
    const h = habit({ completions: run('2026-12-01', 9) });
    for (const t of ['2026-12-10T18:29:00Z', '2026-12-10T18:31:00Z', '2026-12-11T07:55:00Z']) {
      const tz = 'America/Los_Angeles';
      expect(cur(h, ctx({ tz, today: L.localDay(t, tz) }))).toBe(9);
    }
  });
  it('counts a check-in just after midnight in Sydney', () => {
    const tz = 'Australia/Sydney';
    expect(cur(habit({ completions: run('2026-12-01', 10) }), ctx({ tz, today: L.localDay('2026-12-09T13:30:00Z', tz) }))).toBe(10);
  });
  it('survives both US daylight-saving changes', () => {
    const tz = 'America/New_York';
    for (const [from, today] of [['2026-03-01', '2026-03-15'], ['2026-10-25', '2026-11-08']]) {
      expect(cur(habit({ createdAt: from + 'T15:00:00Z', completions: run(from, 15) }), { tz, today })).toBe(15);
    }
  });
  it('resets on a miss but leaves today open', () => {
    expect(cur(habit({ completions: run('2026-12-10', 5) }), ctx())).toBe(5);
    expect(L.calculateStreak(habit({ completions: run('2026-12-01', 10) }), ctx())).toMatchObject({ current: 0, longest: 10 });
  });
  it('skip is neutral', () => {
    const completions = [...run('2026-12-09', 5), { date: '2026-12-14', status: 'skipped' }, ...run('2026-12-15', 1)];
    expect(cur(habit({ completions }), ctx())).toBe(6);
  });
  it('partial neither extends nor breaks', () => {
    const completions = [...run('2026-12-11', 3), { date: '2026-12-14', status: 'partial', value: 1 }, ...run('2026-12-15', 1)];
    expect(cur(habit({ completions }), ctx())).toBe(4);
    expect(cur(habit({ completions: run('2026-12-01', 15, { status: 'partial' }) }), ctx())).toBe(0);
  });
  it('ignores duplicates and accepts old records without a status', () => {
    const r = run('2026-12-14', 2).map(({ date }) => ({ date }));
    expect(cur(habit({ completions: [...r, ...r] }), ctx())).toBe(2);
  });
  it('counts days backfilled before the account existed', () => {
    const h = habit({ createdAt: '2026-12-14T06:00:00Z', completions: run('2026-11-25', 21) });
    expect(cur(h, ctx({ profileHistory: [{ profileId: 'p', activatedAt: '2026-12-14', deactivatedAt: null }] }))).toBe(21);
  });
  it('editing Mon/Wed/Fri to daily keeps the streak', () => {
    const completions = run('2026-11-02', 43).filter(c => [1, 3, 5].includes(L.dayOfWeek(c.date))); // to Dec 14 (Mon)
    const frequency = { type: 'specific_days', days: [1, 3, 5] };
    const h = habit({ frequency, completions });
    const before = cur(h, ctx());
    const next = { ...h, frequency: { type: 'daily' }, ruleHistory: L.changeRule(h, { type: 'daily' }, '2026-12-15', '2026-11-01') };
    expect(before).toBe(19);
    expect(cur(next, ctx())).toBe(19);
    expect(cur(next, ctx({ today: '2026-12-17' }))).toBe(19); // the 15th and 16th were missed; two freezes cover them
    expect(cur(next, ctx({ today: '2026-12-18' }))).toBe(0);
  });
  it('keeps the check-in made on the morning of a profile switch', () => {
    const profileHistory = [
      { profileId: 'p', activatedAt: '2026-12-01', deactivatedAt: '2026-12-10' },
      { profileId: 'q', activatedAt: '2026-12-10', deactivatedAt: '2026-12-12' },
      { profileId: 'p', activatedAt: '2026-12-12', deactivatedAt: null }];
    expect(cur(habit({ createdAt: '2026-12-01T06:00:00Z', completions: [...run('2026-12-01', 10), ...run('2026-12-12', 4)] }), ctx({ profileHistory }))).toBe(14);
  });
  it('weekly quotas count weeks and allow for skips', () => {
    const frequency = { type: 'times_per_week', timesPerWeek: 3 };
    const wk = (mon, n) => run(mon, n);
    const h = habit({ createdAt: '2026-11-23T06:00:00Z', frequency, completions: [...wk('2026-11-23', 3), ...wk('2026-11-30', 3), ...wk('2026-12-07', 2)] });
    expect(L.calculateStreak(h, ctx())).toMatchObject({ current: 0, longest: 2, unit: 'week' });
    h.completions.push({ date: '2026-12-10', status: 'skipped' });
    expect(cur(h, ctx())).toBe(3);
  });
  it('every N days is anchored to creation', () => {
    const h = habit({ createdAt: '2026-12-01T06:00:00Z', frequency: { type: 'every_n_days', everyNDays: 3 }, completions: ['01', '04', '07', '10', '13'].map(d => ({ date: `2026-12-${d}` })) });
    expect(cur(h, ctx())).toBe(5);
  });
  it('a pause does not break the streak or lower past scores', () => {
    const paused = habit({ completions: run('2026-11-01', 20), archivedAt: '2026-11-21T06:00:00Z' });
    expect(L.endPause(paused, '2026-12-10', TZ)).toEqual([{ from: '2026-11-21', to: '2026-12-09' }]);
    const back = { ...paused, archivedAt: null, pauses: L.endPause(paused, '2026-12-10', TZ), completions: [...paused.completions, ...run('2026-12-10', 6)] };
    expect(L.calculateStreak(back, ctx())).toMatchObject({ current: 26, frozen: [] });
    expect(L.scoreDay(L.prepare([back], TZ), '2026-12-01', ctx())).toBe(null);
    expect(L.endPause({ archivedAt: '2026-12-15T06:00:00Z' }, '2026-12-15', TZ)).toEqual([]); // paused and resumed the same day
  });
  it('is fast for 15 habits over 3 years', () => {
    const start = L.addDays('2026-12-15', -1094);
    const hs = Array.from({ length: 15 }, () => habit({ createdAt: start + 'T06:00:00Z', completions: run(start, 1095) }));
    const t = performance.now();
    for (const h of hs) expect(cur(h, ctx({ profileHistory: [{ profileId: 'p', activatedAt: start, deactivatedAt: null }] }))).toBe(1095);
    expect(performance.now() - t).toBeLessThan(500);
  });
  it('a freeze is earned every 7 days, saves one miss, and two are the most you can hold', () => {
    const at = (completions) => L.calculateStreak(habit({ createdAt: '2026-11-15T06:00:00Z', completions }), ctx());
    const gap = [...run('2026-12-01', 7), ...run('2026-12-09', 7)]; // missed the 8th
    expect(at(gap)).toMatchObject({ current: 14, frozen: ['2026-12-08'], freezes: 1 });
    expect(at([...run('2026-12-02', 6), ...run('2026-12-09', 7)])).toMatchObject({ current: 7, frozen: [] }); // only 6 days: none earned
    expect(at(run('2026-11-15', 31))).toMatchObject({ current: 31, freezes: 2 });
    expect(at([...gap, ...run('2026-12-08', 1)])).toMatchObject({ current: 15, frozen: [], freezes: 2 }); // filled in later: refunded
    expect(at(run('2026-11-15', 27))).toMatchObject({ current: 0, longest: 27 }); // three misses beat two freezes
  });
  it('milestones', () => {
    expect([0, 3, 6, 365, 399, 400].map(n => L.nextMilestone(n, 'day'))).toEqual([3, 7, 7, 400, 400, 500]);
    expect([0, 3, 4, 7, 365, 400].map(n => L.isMilestone(n, 'day'))).toEqual([false, true, false, true, true, true]);
    expect(L.nextMilestone(52, 'week')).toBe(78);
  });
  it('property: freezes only ever help, and are never free', () => {
    let seed = 7;
    const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    for (let n = 0; n < 200; n++) {
      const days = Array.from({ length: 40 }, () => rnd() < 0.7);
      const from = L.addDays('2026-12-15', -39);
      const completions = days.flatMap((d, i) => (d ? [{ date: L.addDays(from, i) }] : []));
      let expected = 0;
      for (let i = days.at(-1) ? 39 : 38; i >= 0 && days[i]; i--) expected++;
      const s = L.calculateStreak(habit({ createdAt: from + 'T06:00:00Z', completions }), ctx());
      expect(s.current).toBeGreaterThanOrEqual(expected);
      expect(s.current).toBeLessThanOrEqual(s.longest);
      expect(s.frozen.length + s.freezes).toBeLessThanOrEqual(Math.floor(completions.length / 7));
      if (s.frozen.length === 0) expect(s.current).toBe(expected);
    }
  });
});

describe('perfect days', () => {
  it('counts complete days in a row, ignoring rest days and an unfinished today', () => {
    const weekdays = habit({ createdAt: '2026-12-01T06:00:00Z', frequency: { type: 'specific_days', days: [1, 2, 3, 4, 5] }, completions: run('2026-12-03', 12).filter(c => ![0, 6].includes(L.dayOfWeek(c.date))) });
    expect(L.perfectDays(L.prepare([weekdays], TZ), ctx())).toBe(8);
  });
});

describe('scores', () => {
  const score = (hs, day, c = ctx()) => L.scoreDay(L.prepare(hs, TZ), day, c);
  it('adding a habit does not lower past days', () => {
    const a = habit({ completions: run('2026-12-01', 14) });
    const b = habit({ _id: 'n', createdAt: '2026-12-15T06:00:00Z' });
    expect(score([a, b], '2026-12-05').rate).toBe(1);
    expect(score([a, b], '2026-12-15').total).toBe(2);
  });
  it('a perfectly kept Mon/Wed/Fri habit never scores a miss', () => {
    const h = habit({ frequency: { type: 'specific_days', days: [1, 3, 5] }, completions: run('2026-11-02', 43).filter(c => [1, 3, 5].includes(L.dayOfWeek(c.date))) });
    for (let d = '2026-11-02'; d <= '2026-12-14'; d = L.addDays(d, 1)) expect(score([h], d)?.rate ?? 1).toBe(1);
  });
  it('charges a weekly shortfall exactly once', () => {
    const h = habit({ createdAt: '2026-11-30T06:00:00Z', frequency: { type: 'times_per_week', timesPerWeek: 3 }, completions: run('2026-11-30', 2) });
    const week = Array.from({ length: 7 }, (_, i) => score([h], L.addDays('2026-11-30', i))).filter(Boolean);
    expect(week.length).toBe(3);
    expect(week.filter(s => s.rate === 1).length).toBe(2);
  });
  it('gives partial credit and excludes skips', () => {
    const w = habit({ tracksValue: true, valueTarget: 2000, completions: [{ date: '2026-12-05', status: 'partial', value: 500 }] });
    const s = habit({ _id: 's', completions: [{ date: '2026-12-05', status: 'skipped' }] });
    expect(score([w, s], '2026-12-05')).toMatchObject({ rate: 0.25, completed: 0, total: 1 });
  });
  it('archived habits keep their history but stop counting', () => {
    const h = habit({ completions: run('2026-12-01', 5), archivedAt: '2026-12-05T10:00:00Z' });
    expect(score([h], '2026-12-05').rate).toBe(1);
    expect(score([h], '2026-12-06')).toBe(null);
  });
});

describe('profile prediction', () => {
  it('shows a scheduled profile in the future, then the default', () => {
    const profiles = [{ _id: 'p', isDefault: true }, { _id: 't', startDate: '2026-12-20', endDate: '2026-12-22' }];
    const on = d => L.profileOnDay(d, ctx().profileHistory, profiles, '2026-12-15');
    expect([on('2026-12-15'), on('2026-12-19'), on('2026-12-21'), on('2026-12-23')]).toEqual(['p', 'p', 't', 'p']);
  });
});
