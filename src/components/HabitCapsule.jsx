import { Ban } from 'lucide-react';
import Glyph from './Glyph';
import HabitFacts from './HabitFacts';
import useHabitCheck from '../hooks/useHabitCheck';
import { hueOf } from '../habitLook';

/** Meadow: a habit is a glass capsule, and its bead rolls across when done. */
export default function HabitCapsule({ habit, checkin, streak, optional, shortcut, index, onSet }) {
  const check = useHabitCheck({ habit, checkin, onSet });
  const { status, logged, target, unit, step, measured } = check;
  const level = status === 'completed' ? 1 : measured && target > 0 ? Math.min(1, logged / target) : 0;
  return (
    <li className={`capsule ${hueOf(habit)} ${status || ''}${check.justDone ? ' just-done' : ''}`} style={{ '--n': index, '--level': level }} onAnimationEnd={e => e.animationName === 'petal-puff' && check.settle()}>
      <div className="capsule-track">
        <span className="capsule-fill" />
        <button type="button" className="capsule-hit" aria-pressed={status === 'completed'} onClick={check.toggle}>
          <span className="bead"><Glyph habit={habit} /></span>
          <span className="capsule-text">
            <span className="capsule-name">{habit.name}</span>
            <HabitFacts check={check} streak={streak} optional={optional} />
          </span>
          {shortcut && status !== 'completed' && <kbd aria-hidden="true">{shortcut}</kbd>}
        </button>
        {status !== 'completed' && <button type="button" className="icon-btn capsule-skip" aria-pressed={status === 'skipped'} aria-label={status === 'skipped' ? `Undo skip for ${habit.name}` : `Skip ${habit.name} today`} title={status === 'skipped' ? 'Undo skip' : 'Skip today'} onClick={check.skip}><Ban size={19} /></button>}
      </div>
      {measured && (
        <form className="capsule-amount" onSubmit={check.submit}>
          <button type="button" onClick={() => check.setValue(logged + step)}>+{step}{unit}</button>
          <input type="number" min="0" step="any" inputMode="decimal" aria-label={`${habit.name} amount`} placeholder="Amount" value={check.typed} onChange={e => check.setDraft(e.target.value)} onBlur={check.submit} />
        </form>
      )}
    </li>
  );
}
