import { useState } from 'react';
import { aiApi, urls } from '../../api';
import { useData } from '../../context/DataContext';
import { useToast } from '../../context/ToastContext';
import useAsk from '../../hooks/useAsk';
import useCachedData from '../../hooks/useCachedData';
import useRunAction from '../../hooks/useRunAction';
import Thinking from './Thinking';
import { describeAction, inverseAction } from '../../../shared/aiActions';
import { describeRule } from '../../../shared/habitLogic';

const EMPTY = [];
const long = (day) => new Date(`${day}T12:00:00`).toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' });

export default function Review({ weekly, onUsed, onLighten }) {
  const { habits, allHabits, today } = useData();
  const { addToast } = useToast();
  const runAction = useRunAction();
  const { data: reviews, setData, loading } = useCachedData(urls.aiReviews(), aiApi.getReviews, EMPTY);
  const [declined, setDeclined] = useState(false);
  const [busy, run] = useAsk();
  const [latest, ...older] = reviews;
  const nameOf = (id) => allHabits.find(h => h._id === id)?.name || 'habit';

  const write = async () => {
    const review = await run(aiApi.writeReview);
    if (review) setData(list => [review, ...list.filter(r => r.day !== review.day)]);
    onUsed();
  };
  const accept = async ({ action, habitId }) => {
    const undo = inverseAction(action, allHabits.find(h => h._id === habitId));
    if (await runAction(action)) addToast('Changed', 'success', { label: 'Undo', run: () => runAction(undo) });
  };
  const suggestion = latest?.suggestion;
  const habit = suggestion && habits.find(h => h._id === suggestion.habitId); // gone from the list once paused
  const overloaded = latest?.done === 0 && habits.length >= 8; // one paused habit would not help here
  const applied = habit && suggestion.action.type === 'update' && describeRule(habit.frequency) === describeRule(suggestion.action.changes.frequency);

  return (
    <>
      <section className="card">
        <div className="card-header"><h2>{latest ? latest.headline : 'Your week in review'}</h2>{latest && <span className="badge">{latest.done} of {latest.expected} done</span>}</div>
        {latest ? <><p className="muted small">{long(latest.day)}</p><p>{latest.text}</p></> : !loading && <p className="muted">A short, honest look at your last seven days, with one change worth making.</p>}
        {overloaded && (
          <div className="suggestion">
            <strong>Start again with a shorter list</strong>
            <p>You have {habits.length} active habits. Keep a few and pause the rest; nothing is deleted.</p>
            <div className="row"><button type="button" className="add-btn" onClick={onLighten}>Choose what to keep</button></div>
          </div>
        )}
        {!overloaded && habit && !applied && !declined && (
          <div className="suggestion">
            <strong>{describeAction(suggestion.action, nameOf, today)}</strong>
            <p>{suggestion.why}</p>
            <div className="row"><button type="button" className="add-btn" onClick={() => accept(suggestion)}>Accept</button><button type="button" className="link-btn" onClick={() => setDeclined(true)}>No thanks</button></div>
          </div>
        )}
        {busy ? <Thinking>Reading your week…</Thinking> : latest?.day !== today && <div className="row"><button type="button" className={latest ? 'chip' : 'add-btn'} onClick={write}>Review my last 7 days now</button></div>}
        <p className="muted small">{weekly ? 'A new one is written every Sunday evening.' : 'Sunday reviews are off. You can turn them on in Settings.'}</p>
      </section>
      {older.length > 0 && (
        <details className="card fold"><summary>Earlier reviews</summary><ul className="plain-list">{older.map(r => <li key={r.day} className="streak-row"><strong>{r.headline}</strong><span className="muted small">{long(r.day)} · {r.done} of {r.expected} done</span><p>{r.text}</p></li>)}</ul></details>
      )}
    </>
  );
}
