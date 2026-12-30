import { useState } from 'react';
import { aiApi } from '../../api';
import { useToast } from '../../context/ToastContext';
import useAsk from '../../hooks/useAsk';
import Connect from './Connect';
import Thinking from './Thinking';

export default function Settings({ ai, onChange }) {
  const { connected, providers } = ai;
  const { addToast } = useToast();
  const [reconnecting, setReconnecting] = useState(false);
  const [busy, run] = useAsk();
  const [models, setModels] = useState(null);
  const [model, setModel] = useState('');
  const chooseModel = async () => {
    const found = await run(aiApi.listSavedModels);
    if (found) { setModels(found.models); setModel(''); }
  };
  const saveModel = async (e) => {
    e.preventDefault();
    const saved = await run(() => aiApi.changeModel(model.trim()));
    if (saved) { onChange(saved); setModels(null); addToast('Model changed'); }
  };
  const save = async (settings) => {
    const saved = await run(() => aiApi.update(settings));
    if (saved) onChange(saved);
  };
  const disconnect = async () => {
    if (!window.confirm('Disconnect the AI and delete your saved key? Your habits are not affected.')) return;
    if (await run(aiApi.disconnect)) { onChange(null); addToast('Disconnected. Your key was deleted.'); }
  };

  if (reconnecting) return <Connect providers={providers} onCancel={() => setReconnecting(false)} onConnected={c => { onChange(c); setReconnecting(false); addToast('Connected'); }} />;
  return (
    <section className="card">
      <h2>AI settings</h2>
      <p>{connected.providerName}<br /><span className="muted small">{connected.model} · key ending in {connected.keyHint}</span></p>
      {connected.provider === 'gemini' && !connected.model.endsWith('gemini-3.5-flash-lite') && <p className="muted small">If this model gets stuck, the coach uses the faster gemini-3.5-flash-lite for that answer.</p>}
      {models ? (
        <form className="row" onSubmit={saveModel}>
          <input className="field grow" list="saved-models" aria-label="Model" value={model} onChange={e => setModel(e.target.value)} placeholder="Choose or type a model" autoComplete="off" autoFocus />
          <datalist id="saved-models">{models.map(m => <option key={m.id} value={m.id}>{m.name}</option>)}</datalist>
          <button type="submit" className="add-btn" disabled={busy || !model.trim()}>Use</button>
          <button type="button" className="link-btn" onClick={() => setModels(null)}>Cancel</button>
        </form>
      ) : (
        <div className="row"><button type="button" className="chip" disabled={busy} onClick={chooseModel}>Change model</button><button type="button" className="chip" disabled={busy} onClick={() => setReconnecting(true)}>Change provider or key</button></div>
      )}
      {busy && <Thinking>One moment…</Thinking>}
      <fieldset className="choice" disabled={busy}>
        <legend>What may the coach do in chat?</legend>
        <label className="check-label"><input type="radio" name="autonomy" checked={connected.autonomy === 'auto'} onChange={() => save({ autonomy: 'auto' })} /><span>Do small things by itself<span className="muted small">Log check-ins, add or rename habits, set reminders, pause up to 3. Each has an Undo. Schedule and target changes still ask you.</span></span></label>
        <label className="check-label"><input type="radio" name="autonomy" checked={connected.autonomy === 'ask'} onChange={() => save({ autonomy: 'ask' })} /><span>Ask me about everything</span></label>
      </fieldset>
      <p className="muted small">It can never delete anything.</p>
      <label className="check-label switch-row">Write a review every Sunday evening<input type="checkbox" role="switch" disabled={busy} checked={connected.weeklyReview} onChange={e => save({ weeklyReview: e.target.checked })} /></label>
      <label className="inline-label">Most AI requests per day
        <select className="field" disabled={busy} value={connected.dailyLimit} onChange={e => save({ dailyLimit: Number(e.target.value) })}>{[...new Set([10, 25, 50, 100, 200, connected.dailyLimit])].sort((a, b) => a - b).map(n => <option key={n}>{n}</option>)}</select>
      </label>
      <p className="muted small">Used today: {connected.usedToday}. One message can take a few requests.</p>
      <button type="button" className="link-btn danger" disabled={busy} onClick={disconnect}>Disconnect and delete my key</button>
    </section>
  );
}
