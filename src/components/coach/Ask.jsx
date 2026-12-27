import { useEffect, useRef, useState } from 'react';
import { ArrowUp, Check, Undo2, X } from 'lucide-react';
import { aiApi, errorMessage, readCache, writeCache } from '../../api';
import { useData } from '../../context/DataContext';
import useRunAction from '../../hooks/useRunAction';
import Thinking from './Thinking';

const SAVED = '/coach-chat';
const KEEP = 30;
const SEND = 12;
const STARTERS = ['What should I focus on today?', 'Which habit is going best?', 'Remind me to stretch at 8 pm every day'];

/** What the model sees of an earlier message, including what became of its suggestions. */
function asHistory({ role, text, done = [], proposals = [] }) {
  const list = (label, items) => (items.length ? `\n[${label}: ${items.map(i => i.text).join('; ')}]` : '');
  const by = (state) => proposals.filter(p => p.state === state);
  const extra = list('Done', done.filter(d => !d.undone)) + list('Undone by the user', done.filter(d => d.undone))
    + list('Approved by the user', by('yes')) + list('Declined by the user', by('no'));
  return { role, text: `${text}${extra}`.slice(0, 2000) };
}

export default function Ask({ onUsed }) {
  const { refreshHabits } = useData();
  const runAction = useRunAction();
  const [messages, setMessages] = useState(() => readCache(SAVED) || []);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState(null);
  const end = useRef(null);

  useEffect(() => { writeCache(SAVED, messages.slice(-KEEP)); }, [messages]);
  useEffect(() => { if (messages.length || busy) end.current?.scrollIntoView({ block: 'nearest' }); }, [messages.length, busy]);

  const say = async (words) => {
    const said = words.trim();
    if (!said || busy) return;
    const next = [...messages, { role: 'user', text: said }];
    setMessages(next);
    setText('');
    setProblem(null);
    setBusy(true);
    try {
      const recent = next.slice(-SEND);
      const { data } = await aiApi.chat(recent.slice(recent.findIndex(m => m.role === 'user')).map(asHistory));
      if (data.done.length) await refreshHabits();
      setMessages(list => [...list, { role: 'assistant', text: data.reply, done: data.done, proposals: data.proposals.map(p => ({ ...p, state: 'open' })) }]);
    } catch (err) {
      setMessages(messages); // put the words back so nothing has to be typed twice
      setText(said);
      setProblem(errorMessage(err, 'The AI could not answer. Please try again.'));
      refreshHabits(); // it may have changed something before the connection dropped
    } finally {
      setBusy(false);
      onUsed();
    }
  };

  const edit = (index, key, item, change) => setMessages(list => list.map((m, i) => (i === index ? { ...m, [key]: m[key].map((x, j) => (j === item ? { ...x, ...change } : x)) } : m)));
  const undo = async (index, item) => {
    if (await runAction(messages[index].done[item].undo)) edit(index, 'done', item, { undone: true });
  };
  const decide = async (index, item, yes) => {
    if (yes && !(await runAction(messages[index].proposals[item].action))) return;
    edit(index, 'proposals', item, { state: yes ? 'yes' : 'no' });
  };
  const decideAll = async (index) => {
    for (const [i, p] of messages[index].proposals.entries()) if (p.state === 'open') await decide(index, i, true);
  };

  return (
    <section className="card chat">
      {messages.length === 0 && (
        <div className="chat-empty">
          <p>Tell me what you did, or what you want to change. For example, “gym done, drank 1.5 litres”.</p>
          <div className="chips">{STARTERS.map(s => <button key={s} type="button" className="chip" disabled={busy} onClick={() => say(s)}>{s}</button>)}</div>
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
      <div ref={end} />
      <form className="chat-input" onSubmit={e => { e.preventDefault(); say(text); }}>
        <input className="field" value={text} maxLength={1500} onChange={e => setText(e.target.value)} placeholder="Message your coach" aria-label="Message your coach" enterKeyHint="send" />
        <button type="submit" className="add-btn" aria-label="Send" disabled={busy || !text.trim()}><ArrowUp size={20} /></button>
      </form>
      {messages.length > 0 && <button type="button" className="link-btn small" disabled={busy} onClick={() => setMessages([])}>Clear conversation</button>}
    </section>
  );
}
