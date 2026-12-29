import { useSyncExternalStore } from 'react';
import { aiApi, errorMessage, readCache, writeCache } from './api';

/**
 * The coach conversation. It lives outside the page, so an answer still
 * arrives if the user looks at something else while the AI is thinking.
 */
const SAVED = '/coach-chat';
const KEEP = 30;
const SEND = 12;

let owner = null;
let state = null;
const listeners = new Set();
const subscribe = (fn) => {
  listeners.add(fn);
  return () => listeners.delete(fn);
};
function update(part) {
  state = { ...state, ...part };
  if (part.messages) writeCache(SAVED, state.messages.slice(-KEEP));
  listeners.forEach(fn => fn());
}

/** Restores the saved conversation. A question that never got its answer goes back in the box. */
function open(uid) {
  if (owner === uid && state) return state;
  owner = uid;
  const messages = readCache(SAVED) || [];
  const last = messages.at(-1);
  const unanswered = last?.role === 'user';
  state = {
    messages: unanswered ? messages.slice(0, messages.findLastIndex(m => m.role !== 'user') + 1) : messages,
    draft: unanswered ? last.text : '',
    problem: unanswered ? 'Your last question was not answered. You can send it again.' : null,
    busy: false
  };
  return state;
}

export const useCoachChat = (uid) => useSyncExternalStore(subscribe, () => open(uid));
export const setDraft = (draft) => update({ draft });
export const clearChat = () => update({ messages: [], problem: null });

/** What the model sees of an earlier message, including what became of its suggestions. */
function asHistory({ role, text, done = [], proposals = [] }) {
  const list = (label, items) => (items.length ? `\n[${label}: ${items.map(i => i.text).join('; ')}]` : '');
  const by = (s) => proposals.filter(p => p.state === s);
  const extra = list('Done', done.filter(d => !d.undone)) + list('Undone by the user', done.filter(d => d.undone))
    + list('Approved by the user', by('yes')) + list('Declined by the user', by('no'));
  return { role, text: `${text}${extra}`.slice(0, 2000) };
}

/** afterwards: runs when the answer (or an error) is in, to refresh what it may have changed. */
export async function say(words, afterwards) {
  const said = words.trim();
  if (!said || state.busy) return;
  const uid = owner;
  const before = state.messages;
  const next = [...before, { role: 'user', text: said }];
  update({ messages: next, draft: '', problem: null, busy: true });
  let result;
  try {
    const recent = next.slice(-SEND);
    const { data } = await aiApi.chat(recent.slice(recent.findIndex(m => m.role === 'user')).map(asHistory));
    result = { messages: [...next, { role: 'assistant', text: data.reply, done: data.done, proposals: data.proposals.map(p => ({ ...p, state: 'open' })) }] };
  } catch (err) {
    result = { messages: before, draft: said, problem: errorMessage(err, 'The AI could not answer. Please try again.') };
  }
  if (owner !== uid) return; // signed out meanwhile
  await afterwards();
  update({ ...result, busy: false });
}

/** Marks one action or suggestion in a message, for example as undone. */
export function mark(index, key, item, change) {
  update({ messages: state.messages.map((m, i) => (i === index ? { ...m, [key]: m[key].map((x, j) => (j === item ? { ...x, ...change } : x)) } : m)) });
}
