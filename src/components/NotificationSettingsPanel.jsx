import Glyph from './Glyph';
import { hueOf } from '../habitLook';
import { useNotification } from '../context/NotificationContext';
import { useData } from '../context/DataContext';

export default function NotificationSettingsPanel() {
  const { permission, requestPermission, isSupported } = useNotification();
  const { habits, updateHabit } = useData();

  const allow = async () => permission === 'granted' || (await requestPermission()) === 'granted';
  const toggleHabit = async (habit) => {
    if (!habit.reminderEnabled && !(await allow())) return;
    updateHabit(habit._id, { reminderEnabled: !habit.reminderEnabled });
  };
  return (
    <section className="stack">
      {!isSupported && <p className="notice">This browser cannot show notifications. On an iPhone, add the app to your Home Screen first.</p>}
      {isSupported && permission === 'denied' && <p className="notice">Notifications are blocked. Allow them in your browser settings to get reminders.</p>}
      <p className="muted">Sent in your own timezone, and only while a habit is still open.</p>
      <ul className="shelf">
        {habits.map(habit => (
          <li key={habit._id} className={`shelf-item reminder ${hueOf(habit)}`}>
            <label className="check-label"><span><Glyph habit={habit} little />{habit.name}</span><input type="checkbox" role="switch" checked={!!habit.reminderEnabled} disabled={!isSupported} onChange={() => toggleHabit(habit)} /></label>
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
      </ul>
    </section>
  );
}
