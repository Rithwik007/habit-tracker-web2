import { useState } from 'react';
import { Archive, ArchiveRestore, ArrowDown, ArrowUp, Pencil, Plus, Trash2 } from 'lucide-react';
import { useData } from '../context/DataContext';
import { useToast } from '../context/ToastContext';
import HabitForm from '../components/HabitForm';
import NotificationSettingsPanel from '../components/NotificationSettingsPanel';
import { describeRule } from '../../shared/habitLogic';

export default function ManageHabitsPage() {
  const { habits, archivedHabits, habitsLoading, createHabit, updateHabit, setArchived, deleteHabit, reorderHabits } = useData();
  const { addToast } = useToast();
  const [adding, setAdding] = useState(false);
  const [editingId, setEditingId] = useState(null);

  if (habitsLoading) return <div className="page-loading" role="status">Loading…</div>;

  const add = async (fields) => {
    setAdding(false);
    if (await createHabit(fields)) addToast(`Added ${fields.name}`);
  };
  const save = async (id, fields) => {
    setEditingId(null);
    if (await updateHabit(id, fields)) addToast('Saved');
  };
  const archive = async (habit) => {
    if (await setArchived(habit._id, true)) addToast(`Archived ${habit.name}`, 'success', { label: 'Undo', run: () => setArchived(habit._id, false) });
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
      <div className="card-header">
        <h1 className="page-title">Habits</h1>
        {!adding && <button type="button" className="add-btn" onClick={() => setAdding(true)}><Plus size={18} /> New habit</button>}
      </div>
      {adding && <section className="card"><h2>New habit</h2><HabitForm submitLabel="Add habit" onSubmit={add} onCancel={() => setAdding(false)} /></section>}

      <section className="card">
        {habits.length === 0 && <p className="muted">No habits yet.</p>}
        <ul className="plain-list">
          {habits.map((habit, i) => (
            <li key={habit._id} className="manage-row">
              {editingId === habit._id ? (
                <HabitForm habit={habit} submitLabel="Save" onSubmit={f => save(habit._id, f)} onCancel={() => setEditingId(null)} />
              ) : (
                <>
                  <div className="grow"><strong>{habit.name}</strong><p className="muted small">{describeRule(habit.frequency)}{habit.tracksValue && habit.valueTarget ? ` · ${habit.valueTarget} ${habit.valueUnit || ''}` : ''}</p></div>
                  <div className="row-actions">
                    <button type="button" className="icon-btn" aria-label={`Move ${habit.name} up`} disabled={i === 0} onClick={() => move(i, -1)}><ArrowUp size={18} /></button>
                    <button type="button" className="icon-btn" aria-label={`Move ${habit.name} down`} disabled={i === habits.length - 1} onClick={() => move(i, 1)}><ArrowDown size={18} /></button>
                    <button type="button" className="icon-btn" aria-label={`Edit ${habit.name}`} onClick={() => setEditingId(habit._id)}><Pencil size={18} /></button>
                    <button type="button" className="icon-btn" aria-label={`Archive ${habit.name}`} title="Archive (keeps history)" onClick={() => archive(habit)}><Archive size={18} /></button>
                  </div>
                </>
              )}
            </li>
          ))}
        </ul>
      </section>

      {archivedHabits.length > 0 && (
        <details className="card fold">
          <summary>Archived<span className="badge">{archivedHabits.length}</span></summary>
          <ul className="plain-list">
            {archivedHabits.map(habit => (
              <li key={habit._id} className="manage-row">
                <span className="grow">{habit.name}</span>
                <button type="button" className="icon-btn" aria-label={`Restore ${habit.name}`} title="Restore" onClick={() => setArchived(habit._id, false)}><ArchiveRestore size={18} /></button>
                <button type="button" className="icon-btn danger" aria-label={`Delete ${habit.name} permanently`} title="Delete permanently" onClick={() => remove(habit)}><Trash2 size={18} /></button>
              </li>
            ))}
          </ul>
        </details>
      )}
      <NotificationSettingsPanel />
    </div>
  );
}
