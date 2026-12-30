import { describe, expect, it } from 'vitest';
import { leftovers, soundsLikePlanning } from '../shared/dayPlan';

describe('day plan', () => {
  it.each(['plan your day', 'Planned my day', 'Plan tomorrow', 'planning the day', 'Daily planning', 'Day plan', 'I plan my day'])('“%s” is planning', (name) => expect(soundsLikePlanning(name)).toBe(true));
  it.each(['Follow my diet plan every day', 'Workout plan', 'Water plants daily', 'Plan a trip', 'Birthday planning', 'planet day', ''])('“%s” is not', (name) => expect(soundsLikePlanning(name)).toBe(false));
  it('offers unfinished to-dos from the last week only', () => {
    const t = (date, completed = false) => ({ date, completed });
    expect(leftovers([t('2026-12-23'), t('2026-12-24'), t('2026-12-30', true), t('2026-12-30'), t('2026-12-31')], '2026-12-31').map(x => x.date)).toEqual(['2026-12-24', '2026-12-30']);
  });
});
