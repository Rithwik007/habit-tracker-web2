import { useState } from 'react';
import { Ban } from 'lucide-react';
import Glyph from './Glyph';
import HabitFacts from './HabitFacts';
import useHabitCheck from '../hooks/useHabitCheck';
import { hueOf } from '../habitLook';

/** Moon: a habit is a tile, and its colour floods out from the finger when done. */
export default function HabitTile({ habit, checkin, streak, optional, shortcut, index, onSet }) {
  const check = useHabitCheck({ habit, checkin, onSet });
  const { status, logged, target, unit, step, measured } = check;
  const [origin, setOrigin] = useState(null); // where the flood starts
  const toggle = (e) => {
    if (e.detail > 0) { // a real tap, not the keyboard
      const box = e.currentTarget.parentElement.getBoundingClientRect();
      setOrigin({ '--x': `${e.clientX - box.left}px`, '--y': `${e.clientY - box.top}px` });
    }
    check.toggle();
  };
  return (
    <li className={`tile ${hueOf(habit)} ${status || ''}${habit.tracksValue ? ' measured' : ''}${check.justDone ? ' just-done' : ''}`} style={{ '--n': index, ...origin }} onAnimationEnd={e => e.animationName === 'burst' && check.settle()}>
      {measured && target > 0 && <span className="tile-level" style={{ '--level': Math.min(1, logged / target) }} />}
      <span className="tile-flood" />
      <button type="button" className="tile-hit" aria-pressed={status === 'completed'} onClick={toggle}>
        <Glyph habit={habit} />
        <span className="tile-name">{habit.name}</span>
        <HabitFacts check={check} streak={streak} optional={optional} />
        <span className="tile-tick" aria-hidden="true"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round"><path d="M4 13 L10 19 L20 6" /></svg></span>
        {shortcut && <kbd aria-hidden="true">{shortcut}</kbd>}
      </button>
      <button type="button" className="icon-btn tile-skip" aria-pressed={status === 'skipped'} aria-label={status === 'skipped' ? `Undo skip for ${habit.name}` : `Skip ${habit.name} today`} title={status === 'skipped' ? 'Undo skip' : 'Skip today'} onClick={check.skip}><Ban size={19} /></button>
      {measured && (
        <form className="tile-amount" onSubmit={check.submit}>
          <button type="button" onClick={() => check.setValue(logged + step)}>+{step}{unit}</button>
          <input type="number" min="0" step="any" inputMode="decimal" aria-label={`${habit.name} amount`} placeholder="Amount" value={check.typed} onChange={e => check.setDraft(e.target.value)} onBlur={check.submit} />
        </form>
      )}
    </li>
  );
}
