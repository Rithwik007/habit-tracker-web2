import { useState } from 'react';
import { Pencil } from 'lucide-react';
import { aiApi, newId } from '../../api';
import { useData } from '../../context/DataContext';
import { useNotification } from '../../context/NotificationContext';
import { useToast } from '../../context/ToastContext';
import useAsk from '../../hooks/useAsk';
import HabitForm from '../HabitForm';
import Thinking from './Thinking';
import { describeRule } from '../../../shared/habitLogic';

const describe = (f) => [describeRule(f.frequency), f.valueTarget && `${f.valueTarget} ${f.valueUnit || ''}`.trim(), f.reminderEnabled && `reminder at ${f.reminderTime}`].filter(Boolean).join(' · ');

export default function Plan({ onUsed }) {
  const { createHabit } = useData();
  const { permission, requestPermission } = useNotification();
  const { addToast } = useToast();
  const [goal, setGoal] = useState('');
  const [plan, setPlan] = useState(null);
  const [editing, setEditing] = useState(null);
  const [busy, run] = useAsk();

  const ask = async (e) => {
    e.preventDefault();
    const answer = await run(() => aiApi.plan(goal.trim()));
    if (answer) setPlan({ message: answer.message, habits: answer.habits.map(h => ({ ...h, id: newId(), on: true })) });
    onUsed();
  };
  const change = (id, part) => setPlan(p => ({ ...p, habits: p.habits.map(h => (h.id === id ? { ...h, ...part } : h)) }));
  const chosen = plan?.habits.filter(h => h.on) || [];
  const add = async () => {
    if (chosen.some(h => h.fields.reminderEnabled) && permission === 'default') await requestPermission();
    const results = await Promise.all(chosen.map(h => createHabit({ _id: h.id, ...h.fields })));
    if (!results.every(Boolean)) return;
    addToast(`Added ${chosen.length} habit${chosen.length === 1 ? '' : 's'}`);
    setPlan(null);
    setGoal('');
  };

  return (
    <section className="card">
      <h2>Plan new habits</h2>
      <form className="habit-form" onSubmit={ask}>
        <label>What do you want to change, and what gets in the way?
          <textarea className="field" rows={3} maxLength={1000} value={goal} onChange={e => setGoal(e.target.value)} placeholder="I want to get fit and sleep better, but I have college until 5" required minLength={3} />
        </label>
        <div className="row"><button type="submit" className="add-btn" disabled={busy || goal.trim().length < 3}>{plan ? 'Suggest again' : 'Suggest habits'}</button></div>
      </form>
      {busy && <Thinking>Making a plan that fits…</Thinking>}
      {plan && !busy && (
        <>
          <p>{plan.message}</p>
          <ul className="plain-list plan-list">
            {plan.habits.map(h => (
              <li key={h.id} className={h.on ? 'on' : ''}>
                {editing === h.id ? (
                  <HabitForm habit={h.fields} isNew submitLabel="Done" onCancel={() => setEditing(null)} onSubmit={f => { change(h.id, { fields: { ...h.fields, ...f } }); setEditing(null); }} />
                ) : (
                  <>
                    <label className="check-label"><input type="checkbox" checked={h.on} onChange={() => change(h.id, { on: !h.on })} />
                      <span><strong>{h.fields.icon} {h.fields.name}</strong><span className="muted small">{describe(h.fields)}</span><span className="small">{h.why}</span></span>
                    </label>
                    <button type="button" className="icon-btn" aria-label={`Edit ${h.fields.name}`} onClick={() => setEditing(h.id)}><Pencil size={18} /></button>
                  </>
                )}
              </li>
            ))}
          </ul>
          <div className="row"><button type="button" className="add-btn" disabled={chosen.length === 0 || editing !== null} onClick={add}>Add {chosen.length} habit{chosen.length === 1 ? '' : 's'}</button><button type="button" className="link-btn" onClick={() => setPlan(null)}>Discard</button></div>
        </>
      )}
    </section>
  );
}
