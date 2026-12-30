import { useMemo, useState } from 'react';
import { aiApi } from '../../api';
import { useData } from '../../context/DataContext';
import { useToast } from '../../context/ToastContext';
import useAsk from '../../hooks/useAsk';
import Glyph from '../Glyph';
import Thinking from './Thinking';
import { describeRule } from '../../../shared/habitLogic';
import { strugglingHabits } from '../../../shared/insights';

function Simplify({ onUsed }) {
  const { habits, setArchived } = useData();
  const { addToast } = useToast();
  const [answer, setAnswer] = useState(null);
  const [keep, setKeep] = useState(() => new Set());
  const [busy, run] = useAsk();
  const nameOf = (id) => habits.find(h => h._id === id)?.name;
  const why = new Map(answer?.keep.map(k => [k.habitId, k.why]));
  const toPause = habits.filter(h => !keep.has(h._id));

  const ask = async () => {
    const result = await run(aiApi.simplify);
    if (result) { setAnswer(result); setKeep(new Set(result.keep.map(k => k.habitId))); }
    onUsed();
  };
  const toggle = (id) => setKeep(set => {
    const next = new Set(set);
    if (!next.delete(id)) next.add(id);
    return next;
  });
  const apply = async () => {
    const results = await Promise.all(toPause.map(h => setArchived(h._id, true)));
    if (!results.every(Boolean)) return;
    addToast(`Paused ${toPause.length} habit${toPause.length === 1 ? '' : 's'}`, 'success', { label: 'Undo', run: () => toPause.forEach(h => setArchived(h._id, false)) });
    setAnswer(null);
  };

  return (
    <section className="card">
      <h2>Simplify my list</h2>
      <p className="muted">You have {habits.length} active habit{habits.length === 1 ? '' : 's'}. {habits.length < 4 ? 'That is a good size already.' : 'The coach suggests a few to focus on. The rest are paused, never deleted.'}</p>
      {!answer && !busy && <div className="row"><button type="button" className="add-btn" disabled={habits.length < 4} onClick={ask}>Suggest what to keep</button></div>}
      {busy && <Thinking>Looking at what you keep up…</Thinking>}
      {answer && !busy && (
        <>
          <p>{answer.message}</p>
          <ul className="keep-list">
            {[...habits].sort((a, b) => why.has(b._id) - why.has(a._id)).map(h => (
              <li key={h._id}><label className="check-label"><input type="checkbox" checked={keep.has(h._id)} onChange={() => toggle(h._id)} /><span>{h.name}{why.has(h._id) && <span className="muted small">{why.get(h._id)}</span>}</span></label></li>
            ))}
          </ul>
          {answer.similar.map(s => <p key={s.habitIds.join()} className="notice info">{s.habitIds.map(nameOf).filter(Boolean).join(' + ')}: {s.idea}</p>)}
          <div className="row"><button type="button" className="add-btn" disabled={keep.size === 0 || toPause.length === 0} onClick={apply}>Keep {keep.size}, pause {toPause.length}</button><button type="button" className="link-btn" onClick={() => setAnswer(null)}>Not now</button></div>
        </>
      )}
    </section>
  );
}

function Rescue({ onUsed }) {
  const { habits, ctx, updateHabit } = useData();
  const { addToast } = useToast();
  const [answer, setAnswer] = useState(null); // { habitId, message, options }
  const [asking, setAsking] = useState(null);
  const [busy, run] = useAsk();
  const struggling = useMemo(() => strugglingHabits(habits, ctx).slice(0, 6), [habits, ctx]);

  const ask = async (habitId) => {
    setAsking(habitId);
    const result = await run(() => aiApi.rescue(habitId));
    if (result) setAnswer({ habitId, ...result });
    onUsed();
  };
  const accept = async (habit, { changes }) => {
    const before = Object.fromEntries(Object.keys(changes).map(k => [k, habit[k]]));
    if (!(await updateHabit(habit._id, changes))) return;
    setAnswer(null);
    addToast('Made it easier', 'success', { label: 'Undo', run: () => updateHabit(habit._id, before) });
  };

  return (
    <section className="card">
      <h2>Make a habit easier</h2>
      {struggling.length === 0 && <p className="muted">Nothing is slipping badly right now. Habits that keep being missed will show up here.</p>}
      <ul className="struggle">
        {struggling.map(({ habit, done, expected }) => (
          <li key={habit._id}>
            <Glyph habit={habit} />
            <div className="grow"><strong>{habit.name}</strong><p className="muted small">{done} of {expected} in the last 4 weeks</p></div>
            <button type="button" className="chip" disabled={busy} aria-label={`Help me with ${habit.name}`} onClick={() => ask(habit._id)}>Help me</button>
            {busy && asking === habit._id && <Thinking />}
            {answer?.habitId === habit._id && !busy && (
              <div className="rescue">
                <p>{answer.message}</p>
                {answer.options.map(o => (
                  <button key={o.label} type="button" className="option" onClick={() => accept(habit, o)}>
                    <strong>{o.label}: {o.changes.name}</strong>
                    <span className="muted small">{describeRule(o.changes.frequency)}{o.changes.valueTarget ? ` · ${o.changes.valueTarget} ${o.changes.valueUnit || ''}` : ''}</span>
                    <span className="small">{o.why}</span>
                  </button>
                ))}
                <button type="button" className="link-btn" onClick={() => setAnswer(null)}>Keep it as it is</button>
              </div>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}

export default function Lighten({ onUsed }) {
  return <><Simplify onUsed={onUsed} /><Rescue onUsed={onUsed} /></>;
}
