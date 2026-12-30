import { useState } from 'react';
import { ArrowDown, ArrowUp, ChevronDown, Pause, Play, Plus, Trash2 } from 'lucide-react';
import { useData } from '../context/DataContext';
import { useToast } from '../context/ToastContext';
import Glyph from '../components/Glyph';
import HabitForm from '../components/HabitForm';
import NotificationSettingsPanel from '../components/NotificationSettingsPanel';
import { hueOf } from '../habitLook';
import { describeRule } from '../../shared/habitLogic';

export default function ManageHabitsPage() {
  const { habits, archivedHabits, habitsLoading, createHabit, updateHabit, setArchived, deleteHabit, reorderHabits } = useData();
  const { addToast } = useToast();
  const [adding, setAdding] = useState(false);
  const [openId, setOpenId] = useState(null);
  const [view, setView] = useState('habits');

  if (habitsLoading) return <div className="page-loading" role="status">Loading…</div>;

  const add = async (fields) => {
    setAdding(false);
    if (await createHabit(fields)) addToast(`Added ${fields.name}`);
  };
  const save = async (id, fields) => {
    setOpenId(null);
    if (await updateHabit(id, fields)) addToast('Saved');
  };
  const archive = async (habit) => {
    if (await setArchived(habit._id, true)) addToast(`Paused ${habit.name}`, 'success', { label: 'Undo', run: () => setArchived(habit._id, false) });
  };
  const remove = (habit) => {
    if (window.confirm(`Permanently delete “${habit.name}” and its ${habit.completions?.length || 0} check-ins? This cannot be undone.`)) deleteHabit(habit._id);
  };
  const move = (index, by) => {
    const ids = habits.map(h => h._id);
    [ids[index], ids[index + by]] = [ids[index + by], ids[index]];
    reorderHabits(ids);
  };

  return (
    <div className="page narrow">
      <div className="page-head">
        <h1 className="page-title">Habits</h1>
        {!adding && <button type="button" className="add-btn" onClick={() => { setView('habits'); setAdding(true); }}><Plus size={20} strokeWidth={3} />New habit</button>}
      </div>
      <div className="tabs">{[['habits', `Active ${habits.length}`], ['reminders', 'Reminders'], ['paused', `Paused ${archivedHabits.length}`]].map(([id, label]) => <button key={id} type="button" aria-pressed={view === id} onClick={() => setView(id)}>{label}</button>)}</div>

      {view === 'habits' && (
        <>
          {adding && <section className="card"><h2>New habit</h2><HabitForm submitLabel="Add habit" onSubmit={add} onCancel={() => setAdding(false)} /></section>}
          {habits.length === 0 && !adding && <p className="card empty-state">No habits yet. Start with one small thing.</p>}
          <ul className="shelf">
            {habits.map((habit, i) => {
              const open = openId === habit._id;
              return (
                <li key={habit._id} className={`shelf-item ${hueOf(habit)}`}>
                  <button type="button" className="shelf-head" aria-expanded={open} onClick={() => setOpenId(open ? null : habit._id)}>
                    <Glyph habit={habit} />
                    <span className="grow"><strong>{habit.name}</strong><span className="muted">{describeRule(habit.frequency)}{habit.tracksValue && habit.valueTarget ? ` · ${habit.valueTarget} ${habit.valueUnit || ''}` : ''}{habit.reminderEnabled ? ` · reminder at ${habit.reminderTime || '08:00'}` : ''}</span></span>
                    <ChevronDown size={22} aria-hidden="true" />
                  </button>
                  {open && (
                    <div className="shelf-body">
                      <div className="shelf-actions">
                        <button type="button" className="chip" disabled={i === 0} onClick={() => move(i, -1)}><ArrowUp size={18} />Move up</button>
                        <button type="button" className="chip" disabled={i === habits.length - 1} onClick={() => move(i, 1)}><ArrowDown size={18} />Move down</button>
                        <button type="button" className="chip" title="Pause (keeps history)" onClick={() => archive(habit)}><Pause size={18} />Pause</button>
                      </div>
                      <HabitForm habit={habit} submitLabel="Save" onSubmit={f => save(habit._id, f)} onCancel={() => setOpenId(null)} />
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        </>
      )}
      {view === 'reminders' && <NotificationSettingsPanel />}
      {view === 'paused' && (archivedHabits.length === 0 ? <p className="card empty-state">Nothing is paused. Pausing a habit keeps its history safe until you want it back.</p> : (
        <ul className="shelf">
          {archivedHabits.map(habit => (
            <li key={habit._id} className="shelf-item">
              <div className="shelf-head">
                <Glyph habit={habit} />
                <strong className="grow">{habit.name}</strong>
                <button type="button" className="chip" aria-label={`Resume ${habit.name}`} onClick={() => setArchived(habit._id, false)}><Play size={18} />Resume</button>
                <button type="button" className="icon-btn danger" aria-label={`Delete ${habit.name} permanently`} title="Delete permanently" onClick={() => remove(habit)}><Trash2 size={20} /></button>
              </div>
            </li>
          ))}
        </ul>
      ))}
    </div>
  );
}
