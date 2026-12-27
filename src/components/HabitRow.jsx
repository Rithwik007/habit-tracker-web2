import { useState } from 'react';
import { Ban, Check, Flame, Snowflake } from 'lucide-react';
import { nextMilestone } from '../../shared/habitLogic';

/** One habit on the Today list. `checkin` is today's record, if any. */
export default function HabitRow({ habit, checkin, streak, optional, shortcut, onSet }) {
  const status = checkin?.status || (checkin ? 'completed' : null);
  const [draft, setDraft] = useState(null); // null = show the saved value
  const [justDone, setJustDone] = useState(false); // animate on a tap, not on page load
  const toGo = nextMilestone(streak.current, streak.unit) - streak.current;
  const logged = status && status !== 'skipped' ? checkin.value ?? 0 : 0;
  const target = habit.valueTarget;
  const unit = habit.valueUnit ? ` ${habit.valueUnit}` : '';
  const step = target >= 4 ? Math.round(target / 4) : 1;

  const setValue = (value) => {
    setDraft(null);
    if (value > 0 && status !== 'completed' && value >= (target ?? 0)) setJustDone(true);
    onSet(habit, value > 0 || target === 0 ? { value } : null);
  };
  const submit = (e) => {
    e.preventDefault();
    if (draft !== null && draft.trim() !== '' && Number(draft) >= 0) setValue(Number(draft));
  };
  const toggle = () => {
    if (status === 'completed') onSet(habit, null);
    else if (habit.tracksValue) setValue(target || logged || 1);
    else {
      setJustDone(true);
      onSet(habit, { value: 1 });
    }
  };

  return (
    <li className={`habit-row ${status || ''}${justDone && status === 'completed' ? ' just-done' : ''}`} onAnimationEnd={e => e.animationName === 'burst' && setJustDone(false)}>
      <div className="habit-main">
        <button type="button" className="habit-check" aria-pressed={status === 'completed'} onClick={toggle}>
          <span className="check-box" aria-hidden="true">{status === 'completed' && <Check size={18} strokeWidth={3} />}</span>
          <span className="habit-text">
            <span className="habit-name">{habit.icon && habit.icon !== 'Star' && <span aria-hidden="true">{habit.icon} </span>}{habit.name}</span>
            <span className="habit-meta">
              {streak.current > 0 && <span className="habit-streak"><Flame size={13} aria-hidden="true" />{streak.current} {streak.unit}{streak.current === 1 ? '' : 's'}</span>}
              {streak.current > 0 && toGo <= 3 && <span>{toGo} to {streak.current + toGo}</span>}
              {streak.freezes > 0 && <span className="habit-freezes" title="Streak freezes: each one covers a missed day"><Snowflake size={13} aria-hidden="true" />{streak.freezes}<span className="sr-only"> streak freeze{streak.freezes === 1 ? '' : 's'}</span></span>}
              {habit.tracksValue && status !== 'skipped' && <span>{logged}{target ? ` / ${target}` : ''}{unit}</span>}
              {status === 'skipped' && <span>Skipped, streak is safe</span>}
              {optional && !status && <span>Optional today</span>}
            </span>
          </span>
          {shortcut && <kbd aria-hidden="true">{shortcut}</kbd>}
        </button>
        <button type="button" className="icon-btn skip-btn" aria-pressed={status === 'skipped'} aria-label={status === 'skipped' ? `Undo skip for ${habit.name}` : `Skip ${habit.name} today`} title={status === 'skipped' ? 'Undo skip' : 'Skip today'} onClick={() => onSet(habit, status === 'skipped' ? null : { status: 'skipped' })}>
          <Ban size={18} />
        </button>
      </div>
      {habit.tracksValue && status !== 'skipped' && (
        <form className="habit-value" onSubmit={submit}>
          {target > 0 && <progress max={target} value={Math.min(logged, target)} aria-label={`${habit.name} progress`} />}
          <button type="button" className="chip" onClick={() => setValue(logged + step)}>+{step}{unit}</button>
          <input type="number" min="0" step="any" inputMode="decimal" aria-label={`${habit.name} amount`} placeholder="Amount" value={draft ?? (status ? String(logged) : '')} onChange={e => setDraft(e.target.value)} onBlur={submit} />
        </form>
      )}
    </li>
  );
}
