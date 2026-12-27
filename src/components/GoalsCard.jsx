import { useState } from 'react';
import { Check, Trash2 } from 'lucide-react';
import { errorMessage, goalApi, newId, urls } from '../api';
import { useToast } from '../context/ToastContext';
import useCachedData from '../hooks/useCachedData';

const EMPTY = [];

export default function GoalsCard({ uid, today }) {
  const { addToast } = useToast();
  const [tab, setTab] = useState('today');
  const [text, setText] = useState('');
  const [time, setTime] = useState('');
  const goals = useCachedData(urls.goals(uid, today), () => goalApi.getAll(uid, today), EMPTY);
  const history = useCachedData(urls.goalHistory(uid), () => goalApi.getHistory(uid), EMPTY);
  const shown = tab === 'today' ? [...goals.data].sort((a, b) => a.completed - b.completed) : history.data;

  const change = async (update, request) => {
    goals.setData(list => update(list, true));
    history.setData(list => update(list, false));
    try {
      await request();
    } catch (err) {
      addToast(errorMessage(err), 'error');
      goals.reload();
      history.reload();
    }
  };
  const add = (e) => {
    e.preventDefault();
    if (!text.trim()) return;
    const goal = { _id: newId(), text: text.trim(), time, date: today };
    change((list, end) => (end ? [...list, { ...goal, completed: false }] : [{ ...goal, completed: false }, ...list]), () => goalApi.create(goal));
    setText('');
    setTime('');
  };
  const setDone = (g) => change(list => list.map(x => (x._id === g._id ? { ...x, completed: !g.completed } : x)), () => goalApi.setDone(g._id, !g.completed));
  const remove = (g) => change(list => list.filter(x => x._id !== g._id), () => goalApi.delete(g._id));

  const done = goals.data.filter(g => g.completed).length;
  return (
    <details className="card fold">
      <summary>One-off goals{goals.data.length > 0 && <span className="badge">{done} of {goals.data.length}</span>}</summary>
      <div className="tabs">
        {['today', 'history'].map(t => <button key={t} type="button" aria-pressed={tab === t} onClick={() => setTab(t)}>{t === 'today' ? 'Today' : 'History'}</button>)}
      </div>
      {tab === 'today' && (
        <form className="row" onSubmit={add}>
          <input className="field grow" value={text} maxLength={300} onChange={e => setText(e.target.value)} placeholder="Something to finish today" aria-label="New goal" />
          <input className="field" type="time" value={time} onChange={e => setTime(e.target.value)} aria-label="Remind me at (optional)" title="Remind me at (optional)" />
          <button type="submit" className="add-btn">Add</button>
        </form>
      )}
      {shown.length === 0 && <p className="muted">{tab === 'today' ? 'Nothing for today.' : 'No past goals yet.'}</p>}
      <ul className="plain-list">
        {shown.map(g => (
          <li key={g._id} className={`goal-item${g.completed ? ' completed' : ''}`}>
            <button type="button" className="habit-check" aria-pressed={g.completed} onClick={() => setDone(g)}>
              <span className="check-box small" aria-hidden="true">{g.completed && <Check size={14} strokeWidth={3} />}</span>
              <span className="habit-text"><span>{g.text}</span>{(g.time || tab === 'history') && <span className="habit-meta">{tab === 'history' && g.date} {g.time}</span>}</span>
            </button>
            <button type="button" className="icon-btn" aria-label={`Delete ${g.text}`} onClick={() => remove(g)}><Trash2 size={16} /></button>
          </li>
        ))}
      </ul>
    </details>
  );
}
