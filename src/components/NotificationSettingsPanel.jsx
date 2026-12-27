import { useNotification } from '../context/NotificationContext';
import { useData } from '../context/DataContext';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { errorMessage, userApi } from '../api';

export default function NotificationSettingsPanel() {
  const { permission, requestPermission, isSupported } = useNotification();
  const { habits, updateHabit } = useData();
  const { user, profile, patchProfile } = useAuth();
  const { addToast } = useToast();
  const water = profile.systemReminders?.water || { enabled: false, interval: 60 };

  const allow = async () => permission === 'granted' || (await requestPermission()) === 'granted';
  const toggleHabit = async (habit) => {
    if (!habit.reminderEnabled && !(await allow())) return;
    updateHabit(habit._id, { reminderEnabled: !habit.reminderEnabled });
  };
  const saveWater = async (changes) => {
    if (changes.enabled && !(await allow())) return;
    try {
      const { enabled, interval } = { ...water, ...changes };
      const { data } = await userApi.updateSystemReminders(user.uid, { water: { enabled, interval } });
      patchProfile({ systemReminders: data.systemReminders });
    } catch (err) {
      addToast(errorMessage(err), 'error');
    }
  };

  return (
    <section className="card">
      <h2>Reminders</h2>
      {!isSupported && <p className="notice">This browser cannot show notifications. On an iPhone, add the app to your Home Screen first.</p>}
      {isSupported && permission === 'denied' && <p className="notice">Notifications are blocked. Allow them in your browser settings to get reminders.</p>}
      <p className="muted small">Sent in your own timezone, and only while a habit is still open.</p>
      <ul className="plain-list">
        {habits.map(habit => (
          <li key={habit._id} className="reminder-row">
            <label className="check-label grow"><input type="checkbox" checked={!!habit.reminderEnabled} disabled={!isSupported} onChange={() => toggleHabit(habit)} />{habit.name}</label>
            {habit.reminderEnabled && (
              <div className="row">
                <input key={habit.reminderTime} type="time" className="field" aria-label={`Reminder time for ${habit.name}`} defaultValue={habit.reminderTime || '08:00'} onBlur={e => e.target.value && e.target.value !== habit.reminderTime && updateHabit(habit._id, { reminderTime: e.target.value })} />
                <select className="field" aria-label={`Repeat for ${habit.name}`} value={habit.naggingInterval || 0} onChange={e => updateHabit(habit._id, { naggingInterval: Number(e.target.value) })}>
                  <option value={0}>Once</option>
                  {[...new Set([30, 60, 120, 240, habit.naggingInterval || 30])].sort((a, b) => a - b).map(m => <option key={m} value={m}>Again every {m < 60 ? `${m} min` : `${m / 60} h`}</option>)}
                </select>
                <input className="field grow" aria-label={`Message for ${habit.name}`} placeholder="Message (optional)" maxLength={200} defaultValue={habit.reminderMessage || ''} onBlur={e => e.target.value.trim() !== (habit.reminderMessage || '') && updateHabit(habit._id, { reminderMessage: e.target.value.trim() })} />
              </div>
            )}
          </li>
        ))}
        <li className="reminder-row">
          <label className="check-label grow"><input type="checkbox" checked={water.enabled} disabled={!isSupported} onChange={() => saveWater({ enabled: !water.enabled })} />Drink water (8 am to 10 pm)</label>
          {water.enabled && (
            <select className="field" aria-label="Water reminder interval" value={water.interval} onChange={e => saveWater({ interval: Number(e.target.value) })}>
              {[30, 60, 120, 180, 240].map(m => <option key={m} value={m}>Every {m < 60 ? `${m} min` : `${m / 60} h`}</option>)}
            </select>
          )}
        </li>
      </ul>
    </section>
  );
}
