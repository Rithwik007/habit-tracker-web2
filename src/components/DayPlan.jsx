import { useState } from 'react';
import { ArrowUp } from 'lucide-react';
import TodoItem from './TodoItem';
import { useData } from '../context/DataContext';
import { useToast } from '../context/ToastContext';
import { play } from '../sound';
import { addDays } from '../../shared/habitLogic';
import { isPlanHabit, leftovers, planChange } from '../../shared/dayPlan';

const weekday = (day, weekday = 'long') => new Date(`${day}T12:00:00`).toLocaleDateString(undefined, { weekday });

const LET_GO = 'hm:let-go';
const readLetGo = () => { try { return localStorage.getItem(LET_GO); } catch { return null; } };

/**
 * To-dos for today or tomorrow. Writing the first one ticks "plan your day".
 * `onPlanned(habit)` runs when that happens for today, so it can be celebrated.
 */
export default function DayPlan({ showing, onShow, inputRef, onPlanned }) {
  const { habits, tasks, today, saveTask, deleteTask } = useData();
  const { addToast } = useToast();
  const [draft, setDraft] = useState('');
  const [letGo, setLetGo] = useState(readLetGo);

  const isToday = showing === 'today';
  const tomorrow = addDays(today, 1);
  const day = isToday ? today : tomorrow;
  const list = tasks.filter(t => t.date === day);
  const done = list.filter(t => t.completed).length;
  const old = isToday && letGo !== today ? leftovers(tasks, today) : [];
  const planHabit = habits.find(isPlanHabit);

  /** Puts to-dos on this day, and answers for the habit that this ticks. */
  const put = (items) => {
    const ticked = habits.find(h => planChange(h, day, today, { added: true }));
    items.forEach(item => saveTask({ ...item, date: day }));
    if (!ticked) return;
    if (isToday) onPlanned(ticked);
    else addToast(`“${ticked.name}” is ticked for tomorrow`);
  };
  const add = (words) => {
    const lines = words.split(/\r?\n/).map(l => l.replace(/^\s*(?:[-*•]|\d+[.)])\s+/, '').trim().slice(0, 300)).filter(Boolean).slice(0, 50);
    if (lines.length === 0) return;
    put(lines.map(text => ({ text })));
    setDraft('');
  };
  const save = (task) => {
    const before = tasks.find(t => t._id === task._id);
    if (task.completed !== before.completed) {
      play(task.completed ? 'done' : 'undo', done);
      if (task.completed) navigator.vibrate?.(10);
    }
    saveTask(task);
    if (task.date !== before.date) addToast(`Moved to ${isToday ? 'tomorrow' : 'today'}`, 'success', { label: 'Undo', run: () => saveTask(before) });
  };
  const remove = (task) => {
    deleteTask(task._id);
    addToast(`Deleted ${task.text}`, 'success', { label: 'Undo', run: () => saveTask(task) });
  };
  const forget = () => {
    try { localStorage.setItem(LET_GO, today); } catch { /* asked again next visit */ }
    setLetGo(today);
  };

  return (
    <section className="plan" aria-label="Day plan">
      <div className="plan-head">
        <h2>Your plan</h2>
        {list.length > 0 && <p className="plan-count" aria-live="polite">{done === list.length ? 'All done' : `${done} of ${list.length}`}</p>}
        <div className="tabs" role="group" aria-label="Day">
          <button type="button" aria-pressed={isToday} onClick={() => onShow('today')}>Today<small>{weekday(today, 'short')}</small></button>
          <button type="button" aria-pressed={!isToday} onClick={() => onShow('tomorrow')}>Tomorrow<small>{weekday(tomorrow, 'short')}</small></button>
        </div>
      </div>

      {old.length > 0 && (
        <div className="leftovers">
          <h3>Still open from before</h3>
          <ul>{old.map(t => <li key={t._id}><span>{t.text}</span><button type="button" className="chip" aria-label={`Do ${t.text} today`} onClick={() => put([t])}>Do today</button></li>)}</ul>
          <div className="row">
            {old.length > 1 && <button type="button" className="chip" onClick={() => put(old)}>Bring all {old.length}</button>}
            <button type="button" className="link-btn" onClick={forget}>Let {old.length > 1 ? 'them' : 'it'} go</button>
          </div>
        </div>
      )}

      {list.length > 0 && <ul className="todos">{list.map((t, i) => <TodoItem key={t._id} task={t} index={i} otherDay={isToday ? { name: 'tomorrow', date: tomorrow } : { name: 'today', date: today }} onSave={save} onDelete={remove} />)}</ul>}

      <form className="todo-add" onSubmit={e => { e.preventDefault(); add(draft); }}>
        <input ref={inputRef} className="field" value={draft} maxLength={300} onChange={e => setDraft(e.target.value)} enterKeyHint="done" aria-label={`Add a to-do for ${showing}`}
          placeholder={list.length ? 'Add another' : isToday ? 'What needs doing today?' : `What needs doing on ${weekday(tomorrow)}?`}
          onPaste={e => { const text = e.clipboardData.getData('text'); if (/\S\s*\n\s*\S/.test(text)) { e.preventDefault(); add(`${draft}${text}`); } }} />
        <button type="submit" className="add-btn" aria-label="Add to-do" disabled={!draft.trim()}><ArrowUp size={20} /></button>
      </form>
      {new Date().getHours() < 4 && <p className="muted small">It is past midnight, so today is already {weekday(today)}.</p>}
      {list.length === 0 && planHabit && <p className="muted small">{isToday ? `Write one thing and “${planHabit.name}” ticks itself.` : `Plan it tonight and “${planHabit.name}” is already done tomorrow.`}</p>}
    </section>
  );
}
