import { useState } from 'react';
import { Pencil, Plus, Trash2 } from 'lucide-react';
import { errorMessage, profileApi } from '../api';
import { useAuth } from '../context/AuthContext';
import { useData } from '../context/DataContext';
import { useToast } from '../context/ToastContext';
import HabitPicker from '../components/HabitPicker';

function ProfileForm({ profile, onSave, onCancel }) {
  const [name, setName] = useState(profile?.name || '');
  const [startDate, setStartDate] = useState(profile?.startDate || '');
  const [endDate, setEndDate] = useState(profile?.endDate || '');
  const [autoRevertToDefault, setRevert] = useState(profile?.autoRevertToDefault ?? true);
  const [habits, setHabits] = useState([]);
  const [saving, setSaving] = useState(false);
  const wrongDates = startDate && endDate && startDate > endDate;

  const submit = async (e) => {
    e.preventDefault();
    if (!name.trim() || wrongDates) return;
    setSaving(true);
    await onSave({ name: name.trim(), startDate, endDate, autoRevertToDefault }, habits);
    setSaving(false);
  };
  return (
    <form className="card habit-form" onSubmit={submit}>
      <h2>{profile ? `Edit ${profile.name}` : 'New profile'}</h2>
      <label>Name<input className="field" value={name} maxLength={60} onChange={e => setName(e.target.value)} placeholder="Vacation, Exam mode" required autoFocus /></label>
      <div className="row">
        <label>Starts (optional)<input className="field" type="date" value={startDate} onChange={e => setStartDate(e.target.value)} /></label>
        <label>Ends (optional)<input className="field" type="date" value={endDate} onChange={e => setEndDate(e.target.value)} /></label>
      </div>
      {wrongDates && <p className="error-text">The end date must be after the start date.</p>}
      <label className="check-label"><input type="checkbox" checked={autoRevertToDefault} onChange={e => setRevert(e.target.checked)} />Go back to the default profile when it ends</label>
      {!profile && <><p>Habits in this profile</p><HabitPicker value={habits} onChange={setHabits} /></>}
      <div className="row">
        <button type="submit" className="add-btn" disabled={saving || !name.trim() || wrongDates}>{saving ? 'Saving…' : 'Save'}</button>
        <button type="button" className="link-btn" onClick={onCancel}>Cancel</button>
      </div>
    </form>
  );
}

export default function ProfilesPage() {
  const { refreshProfile } = useAuth();
  const { profiles, activeProfile, allHabits, today, refreshProfiles, refreshHabits } = useData();
  const { addToast } = useToast();
  const [form, setForm] = useState(null); // null, 'new' or a profile

  const run = async (request, message) => {
    try {
      await request();
      await Promise.all([refreshProfiles(), refreshProfile(), refreshHabits()]);
      addToast(message);
      return true;
    } catch (err) {
      addToast(errorMessage(err), 'error');
      return false;
    }
  };
  const save = async (fields, habits) => {
    const ok = await run(async () => {
      if (form !== 'new') return profileApi.update(form._id, fields);
      const { data } = await profileApi.create(fields);
      if (habits.length) await profileApi.seedHabits(data._id, habits);
    }, 'Profile saved');
    if (ok) setForm(null);
  };
  const remove = (p, count) => {
    if (window.confirm(`Permanently delete “${p.name}” and the history of its ${count} habit${count === 1 ? '' : 's'}? This cannot be undone.`)) run(() => profileApi.delete(p._id), 'Profile deleted');
  };

  return (
    <div className="page narrow">
      <div className="card-header">
        <h1 className="page-title">Profiles</h1>
        {!form && <button type="button" className="add-btn" onClick={() => setForm('new')}><Plus size={18} /> New profile</button>}
      </div>
      <p className="muted">Different habits for different phases of life. Streaks pause while a profile is off.</p>
      {form && <ProfileForm key={form._id || 'new'} profile={form === 'new' ? null : form} onSave={save} onCancel={() => setForm(null)} />}
      <ul className="plain-list">
        {profiles.map(p => {
          const habits = allHabits.filter(h => String(h.profileId) === String(p._id) && !h.archivedAt);
          const active = p._id === activeProfile?._id;
          return (
            <li key={p._id} className={`card profile-card${active ? ' active' : ''}`}>
              <div className="grow">
                <h2>{p.name}{active && <span className="badge">Active</span>}{!active && p.startDate > today && <span className="badge">Scheduled</span>}</h2>
                <p className="muted small">{habits.length ? habits.map(h => h.name).join(', ') : 'No habits yet. Activate this profile to add some.'}</p>
                {(p.startDate || p.endDate) && <p className="muted small">{p.startDate || 'Any time'} to {p.endDate || 'no end date'}</p>}
              </div>
              <div className="row-actions">
                {!active && <button type="button" className="chip" onClick={() => run(() => profileApi.activate(p._id), `Switched to ${p.name}`)}>Activate</button>}
                <button type="button" className="icon-btn" aria-label={`Edit ${p.name}`} onClick={() => setForm(p)}><Pencil size={18} /></button>
                {!p.isDefault && !active && <button type="button" className="icon-btn danger" aria-label={`Delete ${p.name}`} onClick={() => remove(p, habits.length)}><Trash2 size={18} /></button>}
              </div>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
