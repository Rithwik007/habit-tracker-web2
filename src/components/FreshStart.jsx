import { useState } from 'react';
import { bestToRestart } from '../../shared/rewards';

const MAX = 5;

/** Welcomes someone back after a break: keep a few habits, pause the rest. */
export default function FreshStart({ habits, onApply, onDismiss }) {
  const [keep, setKeep] = useState(() => new Set(bestToRestart(habits)));
  const toggle = (id) => setKeep(set => {
    const next = new Set(set);
    if (!next.delete(id) && next.size < MAX) next.add(id);
    return next;
  });
  const rest = habits.length - keep.size;
  return (
    <section className="card fresh-start">
      <h2>Welcome back. Start small?</h2>
      <p className="muted">You have {habits.length} habits. Pick up to {MAX} for now and the rest will wait, with their history safe. You can bring them back any time.</p>
      <div className="chips">
        {habits.map(h => <button key={h._id} type="button" className="chip" aria-pressed={keep.has(h._id)} onClick={() => toggle(h._id)}>{h.name}</button>)}
      </div>
      <div className="row">
        <button type="button" className="add-btn" disabled={keep.size === 0 || rest === 0} onClick={() => onApply(habits.filter(h => !keep.has(h._id)))}>Keep {keep.size}, pause {rest}</button>
        <button type="button" className="link-btn" onClick={onDismiss}>Keep everything</button>
      </div>
    </section>
  );
}
