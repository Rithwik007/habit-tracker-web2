import { useEffect } from 'react';
import Flower from './Flower';
import Ring from '../enso/Ring';

const COLORS = ['#ff8f73', '#ffd166', '#84e0ac', '#7ccdf4', '#c6adff', '#ffa3c7'];
// A fixed scatter looks random and keeps rendering predictable
const PIECES = Array.from({ length: 48 }, (_, i) => ({
  '--x': `${(i * 37) % 100}vw`, '--drift': `${((i * 53) % 40) - 20}vw`, '--spin': `${360 + ((i * 97) % 720)}deg`,
  '--delay': `${((i * 29) % 60) / 100}s`, background: COLORS[i % COLORS.length]
}));

/** The moon (or a great flower) comes up over the page without blocking it. Goes away by itself or with a tap. */
export default function Celebration({ reward, look, onDone }) {
  useEffect(() => {
    const timer = setTimeout(onDone, 4500);
    return () => clearTimeout(timer);
  }, [reward, onDone]);
  const meadow = look === 'mastery';
  const enso = look === 'enso';
  return (
    <div className={`celebration${meadow ? ' in-bloom' : enso ? ' in-ink' : ''}`} role="status">
      {enso ? <div className="ink-flood" aria-hidden="true"><Ring value={1} colour="#0c0b0a" width={0.13} delay={260} seed={6} /></div> : <div className={meadow ? 'big-bloom' : 'rays'} aria-hidden="true">{meadow && <><Flower value={1} petals={12} /><Flower value={1} petals={9} /></>}</div>}
      {!enso && <div className="confetti" aria-hidden="true">{PIECES.map((style, i) => <i key={i} style={style} />)}</div>}
      <button type="button" className="celebration-card" onClick={onDone}>
        {reward.number && <span className="medal" aria-hidden="true">{reward.number}</span>}
        <strong style={reward.number ? undefined : { fontSize: '2.9rem' }}>{reward.title}</strong>
        <span>{reward.text}</span>
      </button>
    </div>
  );
}
