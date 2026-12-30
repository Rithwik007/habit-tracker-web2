import { useState } from 'react';
import { Ban, Flame, Snowflake } from 'lucide-react';
import Glyph from './Glyph';
import { hueOf } from '../habitLook';
import { nextMilestone } from '../../shared/habitLogic';

/** One habit on Today. Its colour floods out from the finger when done. `checkin` is today's record, if any. */
export default function HabitTile({ habit, checkin, streak, optional, shortcut, index, onSet }) {
  const status = checkin?.status || (checkin ? 'completed' : null);
  const [draft, setDraft] = useState(null); // null = show the saved value
  const [justDone, setJustDone] = useState(false); // animate on a tap, not on page load
  const [origin, setOrigin] = useState(null); // where the flood starts
  const toGo = nextMilestone(streak.current, streak.unit) - streak.current;
  const logged = status && status !== 'skipped' ? checkin.value ?? 0 : 0;
  const target = habit.valueTarget;
  const unit = habit.valueUnit ? ` ${habit.valueUnit}` : '';
  const step = target >= 4 ? Math.round(target / 4) : 1;
  const measured = habit.tracksValue && status !== 'skipped';

  const setValue = (value) => {
    setDraft(null);
    if (value > 0 && status !== 'completed' && value >= (target ?? 0)) setJustDone(true);
    onSet(habit, value > 0 || target === 0 ? { value } : null);
  };
  const submit = (e) => {
    e.preventDefault();
    if (draft !== null && draft.trim() !== '' && Number(draft) >= 0) setValue(Number(draft));
  };
  const toggle = (e) => {
    if (e.detail > 0) { // a real tap, not the keyboard
      const box = e.currentTarget.parentElement.getBoundingClientRect();
      setOrigin({ '--x': `${e.clientX - box.left}px`, '--y': `${e.clientY - box.top}px` });
    }
    if (status === 'completed') onSet(habit, null);
    else if (habit.tracksValue) setValue(target || logged || 1);
    else {
      setJustDone(true);
      onSet(habit, { value: 1 });
    }
  };

  return (
    <li className={`tile ${hueOf(habit)} ${status || ''}${habit.tracksValue ? ' measured' : ''}${justDone && status === 'completed' ? ' just-done' : ''}`} style={{ '--n': index, ...origin }} onAnimationEnd={e => e.animationName === 'burst' && setJustDone(false)}>
      {measured && target > 0 && <span className="tile-level" style={{ '--level': Math.min(1, logged / target) }} />}
      <span className="tile-flood" />
      <button type="button" className="tile-hit" aria-pressed={status === 'completed'} onClick={toggle}>
        <Glyph habit={habit} />
        <span className="tile-name">{habit.name}</span>
        <span className="tile-meta">
          {measured && <span>{logged}{target ? ` / ${target}` : ''}{unit}</span>}
          {status === 'skipped' && <span>Skipped, streak is safe</span>}
          {streak.current > 0 && status !== 'skipped' && <span className="tile-streak"><Flame size={15} strokeWidth={2.5} aria-hidden="true" />{streak.current} {streak.unit}{streak.current === 1 ? '' : 's'}</span>}
          {streak.current > 0 && toGo <= 3 && status !== 'skipped' && <span>{toGo} to {streak.current + toGo}</span>}
          {streak.freezes > 0 && <span className="tile-freeze" title="Streak freezes: each one covers a missed day"><Snowflake size={14} strokeWidth={2.5} aria-hidden="true" />{streak.freezes}<span className="sr-only"> streak freeze{streak.freezes === 1 ? '' : 's'}</span></span>}
          {optional && !status && <span>Optional today</span>}
        </span>
        <span className="tile-tick" aria-hidden="true"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round"><path d="M4 13 L10 19 L20 6" /></svg></span>
        {shortcut && <kbd aria-hidden="true">{shortcut}</kbd>}
      </button>
      <button type="button" className="icon-btn tile-skip" aria-pressed={status === 'skipped'} aria-label={status === 'skipped' ? `Undo skip for ${habit.name}` : `Skip ${habit.name} today`} title={status === 'skipped' ? 'Undo skip' : 'Skip today'} onClick={() => onSet(habit, status === 'skipped' ? null : { status: 'skipped' })}>
        <Ban size={19} />
      </button>
      {measured && (
        <form className="tile-amount" onSubmit={submit}>
          <button type="button" onClick={() => setValue(logged + step)}>+{step}{unit}</button>
          <input type="number" min="0" step="any" inputMode="decimal" aria-label={`${habit.name} amount`} placeholder="Amount" value={draft ?? (status ? String(logged) : '')} onChange={e => setDraft(e.target.value)} onBlur={submit} />
        </form>
      )}
    </li>
  );
}
