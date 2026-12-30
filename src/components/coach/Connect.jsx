import { useState } from 'react';
import { ExternalLink, ShieldCheck } from 'lucide-react';
import { aiApi } from '../../api';
import useAsk from '../../hooks/useAsk';
import Thinking from './Thinking';

export default function Connect({ providers, onConnected, onCancel }) {
  const [provider, setProvider] = useState(providers[0]?.id);
  const [key, setKey] = useState('');
  const [models, setModels] = useState(null);
  const [model, setModel] = useState('');
  const [consent, setConsent] = useState(false);
  const [busy, run] = useAsk();
  const chosen = providers.find(p => p.id === provider);

  const reset = () => { setModels(null); setModel(''); setConsent(false); };
  const check = async (e) => {
    e.preventDefault();
    const found = await run(() => aiApi.listModels(provider, key.trim()));
    if (!found) return;
    setModels(found.models);
    setModel(found.suggested || '');
  };
  const connect = async (e) => {
    e.preventDefault();
    const connected = await run(() => aiApi.connect({ provider, key: key.trim(), model: model.trim() }));
    if (connected) onConnected(connected);
  };

  return (
    <section className="card">
      <h2>Connect your AI</h2>
      <p className="muted">The coach is optional. It runs on your own key from an AI provider, and the provider bills you directly for what you use. Everything else in the app works the same without it.</p>
      <form className="habit-form" onSubmit={models ? connect : check}>
        <label>Provider
          <select className="field" disabled={busy} value={provider} onChange={e => { setProvider(e.target.value); reset(); }}>
            {providers.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
          </select>
        </label>
        <label>API key
          <input className="field" type="password" autoComplete="off" spellCheck="false" disabled={busy} value={key} onChange={e => { setKey(e.target.value); reset(); }} placeholder="Paste your key" required minLength={10} />
        </label>
        {chosen && <a className="small with-icon" href={chosen.keyUrl} target="_blank" rel="noreferrer">Get a key from {chosen.name}<ExternalLink size={14} aria-hidden="true" /></a>}
        {models && (
          <>
            <label>Model
              <input className="field" list="ai-models" value={model} onChange={e => setModel(e.target.value)} placeholder="Choose or type a model" autoComplete="off" required />
            </label>
            <datalist id="ai-models">{models.map(m => <option key={m.id} value={m.id}>{m.name}</option>)}</datalist>
            <p className="muted small">Smaller models cost less. Recent models that support tools work best. You can change it later.</p>
            <label className="check-label consent"><input type="checkbox" checked={consent} onChange={e => setConsent(e.target.checked)} /><span>I agree to send my habit names, schedules, check-in history and what I type to {chosen?.name}. My to-dos are sent only when I ask the coach about them. A review of my week is written each Sunday; I can turn that off.</span></label>
          </>
        )}
        <p className="muted small with-icon"><ShieldCheck size={16} aria-hidden="true" />Your key is stored encrypted and never shown again. Your notes, name and email are never sent.</p>
        {busy && <Thinking>{models ? 'Testing your key and model…' : 'Checking your key…'}</Thinking>}
        <div className="row">
          <button type="submit" className="add-btn" disabled={busy || (models ? !model.trim() || !consent : key.trim().length < 10)}>{models ? 'Connect' : 'Check key'}</button>
          {onCancel && <button type="button" className="link-btn" onClick={onCancel}>Cancel</button>}
        </div>
      </form>
    </section>
  );
}
