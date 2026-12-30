import { useState } from 'react';
import { isPlanHabit } from '../../shared/dayPlan';

/** What a habit on Today can do, whichever way it is drawn. `checkin` is today's record, if any. */
export default function useHabitCheck({ habit, checkin, onSet }) {
  const status = checkin?.status || (checkin ? 'completed' : null);
  const [draft, setDraft] = useState(null); // null = show the saved value
  const [justDone, setJustDone] = useState(false); // animate on a tap, not on page load
  const logged = status && status !== 'skipped' ? checkin.value ?? 0 : 0;
  const target = habit.valueTarget;

  const setValue = (value) => {
    setDraft(null);
    if (value > 0 && status !== 'completed' && value >= (target ?? 0)) setJustDone(true);
    onSet(habit, value > 0 || target === 0 ? { value } : null);
  };
  return {
    status, logged, target, setDraft, setValue,
    unit: habit.valueUnit ? ` ${habit.valueUnit}` : '',
    step: target >= 4 ? Math.round(target / 4) : 1,
    measured: habit.tracksValue && status !== 'skipped',
    typed: draft ?? (status ? String(logged) : ''),
    linked: isPlanHabit(habit), // ticked by writing the day's plan
    justDone: justDone && status === 'completed',
    settle: () => setJustDone(false),
    skip: () => onSet(habit, status === 'skipped' ? null : { status: 'skipped' }),
    submit(e) {
      e.preventDefault();
      if (draft !== null && draft.trim() !== '' && Number(draft) >= 0) setValue(Number(draft));
    },
    toggle() {
      if (status === 'completed') onSet(habit, null);
      else if (habit.tracksValue) setValue(target || logged || 1);
      else {
        setJustDone(true);
        onSet(habit, { value: 1 });
      }
    }
  };
}
