import { useEffect, useRef } from 'react';
import { ArrowUp, Check, Undo2, X } from 'lucide-react';
import { clearChat, mark, say, setDraft, useCoachChat } from '../../coachChat';
import { useAuth } from '../../context/AuthContext';
import { useData } from '../../context/DataContext';
import useRunAction from '../../hooks/useRunAction';
import Thinking from './Thinking';

const STARTERS = ['What should I focus on today?', 'Which habit is going best?', 'Remind me to stretch at 8 pm every day'];

export default function Ask({ onUsed }) {
  const { user } = useAuth();
  const { refreshHabits } = useData();
  const runAction = useRunAction();
  const { messages, draft, problem, busy } = useCoachChat(user.uid);
  const end = useRef(null);

  useEffect(() => { if (messages.length || busy) end.current?.scrollIntoView({ block: 'nearest' }); }, [messages.length, busy]);

  const send = (text) => say(text, () => Promise.all([refreshHabits(), onUsed()]));
  const undo = async (index, item) => {
    if (await runAction(messages[index].done[item].undo)) mark(index, 'done', item, { undone: true });
  };
  const decide = async (index, item, yes) => {
    if (yes && !(await runAction(messages[index].proposals[item].action))) return;
    mark(index, 'proposals', item, { state: yes ? 'yes' : 'no' });
  };
  const decideAll = async (index) => {
    for (const [i, p] of messages[index].proposals.entries()) if (p.state === 'open') await decide(index, i, true);
  };

  return (
    <section className="chat stack">
      {messages.length === 0 && (
        <div className="chat-empty">
          <p>Tell me what you did, or what you want to change. For example, “gym done, drank 1.5 litres”.</p>
          <div className="chips">{STARTERS.map(s => <button key={s} type="button" className="chip" disabled={busy} onClick={() => send(s)}>{s}</button>)}</div>
        </div>
      )}
      <ol className="chat-log" aria-live="polite">
        {messages.map((m, i) => (
          <li key={i} className={m.role}>
            <p>{m.text}</p>
            {m.done?.length > 0 && (
              <ul className="chat-actions">{m.done.map((d, j) => (
                <li key={j} className={d.undone ? 'undone' : ''}><Check size={16} aria-hidden="true" /><span>{d.text}</span>{d.undone ? <em>Undone</em> : <button type="button" aria-label={`Undo: ${d.text}`} onClick={() => undo(i, j)}><Undo2 size={14} aria-hidden="true" />Undo</button>}</li>
              ))}</ul>
            )}
            {m.proposals?.length > 0 && (
              <div className="chat-proposals">
                <ul className="chat-actions">{m.proposals.map((p, j) => (
                  <li key={j}><span>{p.text}</span>{p.state === 'open' ? (
                    <div className="yes-no"><button type="button" aria-label={`Yes: ${p.text}`} onClick={() => decide(i, j, true)}><Check size={14} aria-hidden="true" />Yes</button><button type="button" aria-label={`No: ${p.text}`} onClick={() => decide(i, j, false)}><X size={14} aria-hidden="true" />No</button></div>
                  ) : <em>{p.state === 'yes' ? 'Approved' : 'Declined'}</em>}</li>
                ))}</ul>
                {m.proposals.filter(p => p.state === 'open').length > 1 && <button type="button" className="chip" onClick={() => decideAll(i)}>Approve all</button>}
              </div>
            )}
          </li>
        ))}
      </ol>
      {busy && <Thinking />}
      {problem && <p className="notice" role="alert">{problem}</p>}
      <div ref={end} className="chat-end" />
      <form className="chat-input" onSubmit={e => { e.preventDefault(); send(draft); }}>
        <input className="field" value={draft} maxLength={1500} onChange={e => setDraft(e.target.value)} placeholder="Message your coach" aria-label="Message your coach" enterKeyHint="send" />
        <button type="submit" className="add-btn" aria-label="Send" disabled={busy || !draft.trim()}><ArrowUp size={20} /></button>
      </form>
      {messages.length > 0 && <button type="button" className="link-btn small" disabled={busy} onClick={clearChat}>Clear conversation</button>}
    </section>
  );
}
