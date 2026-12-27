import { describe, expect, it } from 'vitest';
import { addDays, calculateStreak, prepare, scoreDay } from '../shared/habitLogic.js';
import { bestToRestart, forgottenYesterday, headline, needsFreshStart, rewardFor } from '../shared/rewards.js';

const ctx = { today: '2026-12-15', tz: 'UTC', profileHistory: [] };
const habit = (id, days, o = {}) => ({
  _id: id, name: id, createdAt: '2026-12-01T00:00:00Z', frequency: { type: 'daily' },
  completions: days.map(n => ({ date: addDays(ctx.today, -n), status: 'completed', value: 1 })), ...o
});
const last = (n) => Array.from({ length: n }, (_, i) => i + 1);
const say = (hs) => headline(hs.map(h => ({ habit: h, checkin: h.completions.find(c => c.date === ctx.today), streak: calculateStreak(h, ctx) })), scoreDay(prepare(hs, 'UTC'), ctx.today, ctx), ctx);

describe('rewards', () => {
  it('celebrates a milestone, and mentions the freeze it earned', () => {
    const [gym, read] = [habit('Gym', last(6)), habit('Read', [])];
    expect(rewardFor([gym, read], gym, { value: 1 }, ctx)).toMatchObject({ kind: 'milestone', number: 7, text: 'You earned a streak freeze.' });
  });
  it('celebrates a perfect day only when the last habit is done', () => {
    const [a, b] = [habit('A', [1]), habit('B', [0, 1])];
    expect(rewardFor([a, b], a, { value: 1 }, ctx)).toMatchObject({ kind: 'perfect', text: 'Everything done, 2 days in a row.' });
    expect(rewardFor([a, habit('C', [])], a, { value: 1 }, ctx)).toBe(null);
  });
  it('gives nothing for clearing, skipping or a partly done amount', () => {
    const water = habit('Water', last(6), { tracksValue: true, valueTarget: 2000 });
    for (const entry of [null, { status: 'skipped' }, { value: 500 }]) expect(rewardFor([water], water, entry, ctx)).toBe(null);
    expect(rewardFor([water], water, { value: 2000 }, ctx).kind).toBe('milestone');
  });
  it('says the most useful thing', () => {
    expect(say([habit('Gym', last(6)), habit('Read', [0])])).toBe('One more and Gym reaches 7 days.');
    expect(say([habit('Gym', [2, 3, 4, 5, 6, 7, 8])])).toBe('A freeze saved your 7-day Gym streak yesterday.');
    expect(say([habit('Gym', [9])])).toContain('Yesterday slipped');
    expect(say([habit('Gym', [0])])).toContain('All done');
    expect(say([habit('Gym', [0, 1]), habit('Read', [1]), habit('Walk', [1])])).toBe('2 to go.');
  });
  it('offers a fresh start only after a week away with a long list', () => {
    const list = (days) => ['A', 'B', 'C', 'D'].map((n, i) => habit(n, i ? [] : days));
    expect(needsFreshStart(list([7, 8]), ctx)).toBe(true);
    expect(needsFreshStart(list([6]), ctx)).toBe(false);
    expect(needsFreshStart(list([7]).slice(0, 3), ctx)).toBe(false);
    expect(needsFreshStart(list([]).map(h => ({ ...h, createdAt: '2026-12-14T00:00:00Z' })), ctx)).toBe(false); // brand new
    expect(bestToRestart([habit('few', [1]), habit('most', [1, 2, 3])], 1)).toEqual(['most']);
  });
  it('offers only what was really forgotten yesterday', () => {
    const skipped = habit('S', [], { completions: [{ date: '2026-12-14', status: 'skipped' }] });
    const fresh = habit('New', [], { createdAt: '2026-12-15T00:00:00Z' });
    const mondayOff = habit('T', [], { frequency: { type: 'specific_days', days: [2] } });
    expect(forgottenYesterday([habit('Gym', [2]), habit('Read', [1]), skipped, fresh, mondayOff], ctx).map(h => h._id)).toEqual(['Gym']);
  });
});
