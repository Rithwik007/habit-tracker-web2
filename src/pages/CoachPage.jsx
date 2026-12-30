import { useState } from 'react';
import useAi from '../hooks/useAi';
import { useToast } from '../context/ToastContext';
import Orb from '../components/Orb';
import Connect from '../components/coach/Connect';
import Ask from '../components/coach/Ask';
import Plan from '../components/coach/Plan';
import Lighten from '../components/coach/Lighten';
import Review from '../components/coach/Review';
import Settings from '../components/coach/Settings';

const TABS = [['ask', 'Ask'], ['plan', 'Plan'], ['lighten', 'Lighten'], ['review', 'Review'], ['settings', 'Settings']];

export default function CoachPage() {
  const ai = useAi();
  const { addToast } = useToast();
  const [tab, setTab] = useState('ask');
  const { connected, available, loading, failed, reload, setConnected } = ai;

  let body;
  if (loading) body = <p className="muted" role="status">Loading…</p>;
  else if (failed && !connected) body = <section className="card empty-state"><p>We could not reach the coach.</p><button type="button" className="add-btn" onClick={reload}>Try again</button></section>;
  else if (!available) body = <section className="card"><h2>Coming soon</h2><p className="muted">The AI coach is not switched on yet. Everything else in the app works as usual.</p></section>;
  else if (!connected) body = <Connect providers={ai.providers} onConnected={c => { setConnected(c); setTab('ask'); addToast('Your coach is ready'); }} />;
  else {
    body = (
      <>
        <div className="tabs">{TABS.map(([id, label]) => <button key={id} type="button" aria-pressed={tab === id} onClick={() => setTab(id)}>{label}</button>)}</div>
        {connected.problem && <p className="notice" role="alert">{connected.problem} <button type="button" className="link-btn" onClick={() => setTab('settings')}>Open settings</button></p>}
        {tab === 'ask' && <Ask onUsed={reload} />}
        {tab === 'plan' && <Plan onUsed={reload} />}
        {tab === 'lighten' && <Lighten onUsed={reload} />}
        {tab === 'review' && <Review weekly={connected.weeklyReview} onUsed={reload} onLighten={() => setTab('lighten')} />}
        {tab === 'settings' && <Settings ai={ai} onChange={setConnected} />}
      </>
    );
  }
  return <div className="page narrow"><div className="coach-head"><Orb large /><h1 className="page-title">Coach</h1></div>{body}</div>;
}
