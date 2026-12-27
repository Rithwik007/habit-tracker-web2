import { describe, expect, it } from 'vitest';
import { addDays, dayOfWeek } from '../shared/habitLogic.js';
import { findPatterns, weekdayRates } from '../shared/insights.js';

const today = '2026-12-15';
const from = addDays(today, -120);
const ctx = { today, tz: 'UTC', profileHistory: [] };
const make = (id, done) => ({ _id: id, name: id, createdAt: from + 'T00:00:00Z', completions: Array.from({ length: 120 }, (_, i) => addDays(from, i)).filter(done).map(date => ({ date, status: 'completed' })) });
const random = (seed) => () => (seed = (seed * 16807) % 2147483647) / 2147483647;

describe('patterns', () => {
  it('finds a bad weekday', () => {
    const h = make('Gym', d => dayOfWeek(d) !== 5);
    expect(findPatterns([h], ctx)[0]).toMatchObject({ type: 'weekday', rate: 1 });
    expect(findPatterns([h], ctx)[0].text).toContain('Fridays');
    expect(weekdayRates([h], ctx)[5].rate).toBe(0);
  });
  it('finds two habits that fail together, reported once', () => {
    const r = random(3);
    const bad = new Set(Array.from({ length: 120 }, (_, i) => addDays(from, i)).filter(() => r() < 0.35));
    const found = findPatterns([make('Sleep', d => !bad.has(d)), make('Gym', d => !bad.has(d))], ctx).filter(p => p.type === 'pair');
    expect(found).toHaveLength(1);
  });
  it('rarely reports anything for pure noise', () => {
    let falseAlarms = 0;
    for (let s = 1; s <= 200; s++) {
      const r = random(s * 7919);
      if (findPatterns(['a', 'b', 'c', 'd', 'e'].map(n => make(n, () => r() < 0.6)), ctx).length) falseAlarms++;
    }
    expect(falseAlarms).toBeLessThanOrEqual(10);
  });
  it('says nothing with too little data', () => {
    const h = { ...make('Gym', d => dayOfWeek(d) !== 5), createdAt: '2026-12-05T00:00:00Z', completions: [] };
    expect(findPatterns([h], ctx)).toEqual([]);
  });
});
