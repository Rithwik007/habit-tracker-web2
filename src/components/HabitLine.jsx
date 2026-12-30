import { Minus, Undo2 } from 'lucide-react';
import HabitFacts from './HabitFacts';
import useHabitCheck from '../hooks/useHabitCheck';

/** Enso: a habit is a line of type, and a brush sweeps through it when done. */
export default function HabitLine({ habit, checkin, streak, optional, shortcut, index, onSet }) {
  const check = useHabitCheck({ habit, checkin, onSet });
  const { status, logged, target, unit, step, measured } = check;
  const level = status === 'completed' ? 1 : measured && target > 0 ? Math.min(1, logged / target) : 0;
  return (
    <li className={`line ${status || ''}${check.justDone ? ' just-done' : ''}`} style={{ '--n': index, '--level': level, '--stroke': `var(--brush-${(index % 3) + 1})` }}>
      <div className="line-row">
        <span className="line-ink" />
        <button type="button" className="line-hit" aria-pressed={status === 'completed'} onClick={check.toggle}>
          <span className="line-mark" aria-hidden="true" />
          <span className="line-text">
            <span className="line-name">{habit.name}</span>
            <HabitFacts check={check} streak={streak} optional={optional} />
          </span>
          {shortcut && status !== 'completed' && <kbd aria-hidden="true">{shortcut}</kbd>}
        </button>
        {status !== 'completed' && <button type="button" className="icon-btn line-skip" aria-pressed={status === 'skipped'} aria-label={status === 'skipped' ? `Undo skip for ${habit.name}` : `Skip ${habit.name} today`} title={status === 'skipped' ? 'Undo skip' : 'Skip today'} onClick={check.skip}>{status === 'skipped' ? <Undo2 size={20} /> : <Minus size={20} />}</button>}
      </div>
      {measured && (
        <form className="line-amount" onSubmit={check.submit}>
          <button type="button" onClick={() => check.setValue(logged + step)}>+{step}{unit}</button>
          <input type="number" min="0" step="any" inputMode="decimal" aria-label={`${habit.name} amount`} placeholder="Amount" value={check.typed} onChange={e => check.setDraft(e.target.value)} onBlur={check.submit} />
        </form>
      )}
    </li>
  );
}
