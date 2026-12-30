import { useEffect, useState } from 'react';
import { Trash2 } from 'lucide-react';
import { errorMessage, noteApi, readCache, urls, writeCache } from '../api';
import { useAuth } from '../context/AuthContext';
import { useData } from '../context/DataContext';
import { useToast } from '../context/ToastContext';
import useCachedData from '../hooks/useCachedData';

const EMPTY = [];
const DRAFTS = '/note-drafts'; // on this device only, and erased on sign-out
const long = (day) => new Date(`${day}T12:00:00`).toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'long', year: 'numeric' });

export default function NotesPage() {
  const { user } = useAuth();
  const { today } = useData();
  const { addToast } = useToast();
  const { data: notes, setData, reload, loading } = useCachedData(urls.notes(user.uid), () => noteApi.getAll(user.uid), EMPTY);
  const [date, setDate] = useState(today);
  const [drafts, setDrafts] = useState(() => readCache(DRAFTS) || {}); // unsaved text per day, kept until saved
  useEffect(() => writeCache(DRAFTS, drafts), [drafts]);

  const saved = notes.find(n => n.date === date)?.content || '';
  const content = drafts[date] ?? saved;
  const changed = content !== saved;
  const clearDraft = (day) => setDrafts(({ [day]: _, ...rest }) => rest); // eslint-disable-line no-unused-vars

  const run = async (update, request, message, undo) => {
    setData(update);
    clearDraft(date);
    try {
      await request();
      addToast(message, 'success', undo);
    } catch (err) {
      addToast(errorMessage(err), 'error');
      reload();
    }
  };
  const put = (day, text) => list => [...list.filter(n => n.date !== day), { date: day, content: text }].sort((a, b) => b.date.localeCompare(a.date));
  const save = () => run(put(date, content), () => noteApi.save(date, content), 'Note saved');
  const remove = () => run(list => list.filter(n => n.date !== date), () => noteApi.delete(user.uid, date), 'Note deleted', {
    label: 'Undo', run: () => run(put(date, saved), () => noteApi.save(date, saved), 'Note restored')
  });

  return (
    <div className="page">
      <h1 className="page-title">Notes</h1>
      <div className="notes-layout">
        <section className="card paper">
          <div className="card-header">
            <h2>{long(date)}</h2>
            <input type="date" className="field" aria-label="Date" value={date} onChange={e => e.target.value && setDate(e.target.value)} />
          </div>
          <textarea className="note-area" aria-label="Note" maxLength={20000} value={content} onChange={e => setDrafts(d => ({ ...d, [date]: e.target.value }))} placeholder="How did it go? What got in the way?" />
          <div className="row">
            <button type="button" className="add-btn" onClick={save} disabled={!changed || !content.trim()}>{changed || !saved ? 'Save note' : 'Saved'}</button>
            {saved && <button type="button" className="icon-btn" aria-label="Delete note" onClick={remove}><Trash2 size={20} /></button>}
          </div>
        </section>
        <section className="card">
          <h2>Past notes</h2>
          {notes.length === 0 && <p className="muted">{loading ? 'Loading…' : 'Your notes will appear here.'}</p>}
          <ul className="note-list">
            {notes.map(n => (
              <li key={n.date}><button type="button" aria-pressed={n.date === date} onClick={() => setDate(n.date)}><strong>{long(n.date)}{drafts[n.date] !== undefined && ' (unsaved)'}</strong><span>{n.content}</span></button></li>
            ))}
          </ul>
        </section>
      </div>
    </div>
  );
}
