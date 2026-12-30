import { useEffect, useMemo, useState } from 'react';
import { Trash2 } from 'lucide-react';
import { adminApi, errorMessage } from '../api';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { addDays, DEFAULT_TIMEZONE, localDay, prepare, scoreDay } from '../../shared/habitLogic';

/** Last 30 days of completion. Habit names are never sent to this page. */
function Activity({ account, habits }) {
  const bars = useMemo(() => {
    const tz = account.timezone || DEFAULT_TIMEZONE;
    const today = localDay(new Date(), tz);
    const prepared = prepare(habits, tz);
    return Array.from({ length: 30 }, (_, i) => addDays(today, i - 29))
      .map(day => ({ day, rate: scoreDay(prepared, day, { today, tz, profileHistory: account.profileHistory })?.rate ?? 0 }));
  }, [account, habits]);
  if (habits.length === 0) return <p className="muted">No habits.</p>;
  return <div className="spark" role="img" aria-label="Completion over the last 30 days">{bars.map(b => <span key={b.day} title={`${b.day}: ${Math.round(b.rate * 100)}%`} style={{ height: `${Math.max(3, b.rate * 100)}%` }} />)}</div>;
}

export default function AdminPage() {
  const { user, isAdmin } = useAuth();
  const { addToast } = useToast();
  const [accounts, setAccounts] = useState(null);
  const [open, setOpen] = useState(null);
  const [habits, setHabits] = useState({});

  useEffect(() => {
    if (!isAdmin) return;
    adminApi.getAllUsers().then(({ data }) => setAccounts(data)).catch(err => {
      addToast(errorMessage(err), 'error');
      setAccounts([]);
    });
  }, [isAdmin, addToast]);

  if (!isAdmin) return <div className="page"><h1 className="page-title">Not available</h1><p>This page is for administrators.</p></div>;
  if (!accounts) return <div className="page-loading" role="status">Loading…</div>;

  const toggle = async (id) => {
    setOpen(open === id ? null : id);
    if (open === id || habits[id]) return;
    try {
      const { data } = await adminApi.getUserHabits(id);
      setHabits(h => ({ ...h, [id]: data }));
    } catch (err) {
      addToast(errorMessage(err), 'error');
    }
  };
  const remove = async (a) => {
    if (!window.confirm(`Permanently delete all data for ${a.email}? Their login must be removed separately in the Firebase console.`)) return;
    try {
      await adminApi.deleteUser(a.firebaseId);
      addToast('Data deleted');
      setAccounts(list => list.filter(x => x.firebaseId !== a.firebaseId));
    } catch (err) {
      addToast(errorMessage(err), 'error');
    }
  };

  return (
    <div className="page narrow">
      <h1 className="page-title">Admin <span className="badge">{accounts.length} users</span></h1>
      <ul className="shelf">
        {accounts.map(a => (
          <li key={a._id} className="shelf-item">
            <div className="shelf-head">
              <button type="button" className="grow" style={{ textAlign: 'left', display: 'block' }} aria-expanded={open === a.firebaseId} onClick={() => toggle(a.firebaseId)}>
                <strong>{a.display_name || 'No name'}{a.firebaseId === user.uid && ' (you)'}</strong>
                <br /><span className="muted small">{a.email} · joined {new Date(a.createdAt).toLocaleDateString()}</span>
              </button>
              {a.firebaseId !== user.uid && <button type="button" className="icon-btn danger" aria-label={`Delete ${a.email}`} onClick={() => remove(a)}><Trash2 size={18} /></button>}
            </div>
            {open === a.firebaseId && <div className="shelf-body">{habits[a.firebaseId] ? <Activity account={a} habits={habits[a.firebaseId]} /> : <p className="muted">Loading…</p>}</div>}
          </li>
        ))}
      </ul>
    </div>
  );
}
