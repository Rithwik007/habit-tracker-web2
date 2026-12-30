import { useState } from 'react';
import { MoreHorizontal } from 'lucide-react';

/** One to-do. A tap ticks it; the dots open rewording, moving and deleting. */
export default function TodoItem({ task, index, otherDay, onSave, onDelete }) {
  const [open, setOpen] = useState(false);
  const [text, setText] = useState(task.text);
  const submit = (e) => {
    e.preventDefault();
    if (!text.trim()) return;
    if (text.trim() !== task.text) onSave({ ...task, text: text.trim() });
    setOpen(false);
  };
  return (
    <li className={`todo${task.completed ? ' done' : ''}${open ? ' open' : ''}`} style={{ '--n': index }}>
      <div className="todo-row">
        <button type="button" className="todo-hit" aria-pressed={task.completed} onClick={() => onSave({ ...task, completed: !task.completed })}>
          <span className="todo-mark" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round"><path d="M4 13 L10 19 L20 6" /></svg></span>
          <span className="todo-text"><span>{task.text}</span></span>
        </button>
        <button type="button" className="icon-btn" aria-expanded={open} aria-label={`Change ${task.text}`} onClick={() => { setText(task.text); setOpen(!open); }}><MoreHorizontal size={20} /></button>
      </div>
      {open && (
        <form className="todo-edit" onSubmit={submit}>
          <input className="field" value={text} maxLength={300} onChange={e => setText(e.target.value)} onKeyDown={e => e.key === 'Escape' && setOpen(false)} aria-label="To-do" autoFocus />
          <div className="row">
            <button type="submit" className="chip" disabled={!text.trim()}>Save</button>
            <button type="button" className="chip" onClick={() => onSave({ ...task, date: otherDay.date })}>Move to {otherDay.name}</button>
            <button type="button" className="link-btn danger" onClick={() => onDelete(task)}>Delete</button>
          </div>
        </form>
      )}
    </li>
  );
}
