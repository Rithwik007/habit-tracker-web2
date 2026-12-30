import { useState } from 'react';
import Gate from '../components/Gate';
import { useAuth } from '../context/AuthContext';
import { useData } from '../context/DataContext';
import { useToast } from '../context/ToastContext';
import { errorMessage, newId } from '../api';
import HabitPicker from '../components/HabitPicker';

export default function SetupPage() {
  const { profile, updateProfile } = useAuth();
  const { createHabit } = useData();
  const { addToast } = useToast();
  const [name, setName] = useState(profile.display_name || '');
  const [step, setStep] = useState(profile.display_name ? 2 : 1);
  const [picked, setPicked] = useState([]);
  const [saving, setSaving] = useState(false);

  const finish = async () => {
    setSaving(true);
    // Fixed ids: pressing the button again after an error cannot create doubles
    const habits = picked.map(h => (h._id ? h : { ...h, _id: newId() }));
    setPicked(habits);
    const created = await Promise.all(habits.map(h => createHabit(h)));
    if (created.every(Boolean)) {
      const { error } = await updateProfile({ display_name: name.trim(), onboardingCompleted: true });
      if (!error) return; // ProtectedRoute moves on to Today
      addToast(errorMessage(error), 'error');
    }
    setSaving(false);
  };

  return (
    <Gate title={step === 1 ? 'Welcome' : 'Pick your first habits'}>
      {step === 1 ? (
        <form className="auth-form" onSubmit={e => { e.preventDefault(); if (name.trim()) setStep(2); }}>
          <label>What should we call you?<input className="field" value={name} maxLength={80} onChange={e => setName(e.target.value)} autoComplete="given-name" autoFocus /></label>
          <button type="submit" className="add-btn" disabled={!name.trim()}>Next</button>
        </form>
      ) : (
        <div className="auth-form">
          <p>Pick a few habits to start with. Two or three is plenty; you can change them any time.</p>
          <HabitPicker value={picked} onChange={setPicked} />
          <button type="button" className="add-btn" disabled={saving || picked.length === 0} onClick={finish}>{saving ? 'Setting up…' : `Start with ${picked.length || 'your'} habit${picked.length === 1 ? '' : 's'}`}</button>
          <button type="button" className="link-btn" disabled={saving} onClick={() => setStep(1)}>Back</button>
        </div>
      )}
    </Gate>
  );
}
