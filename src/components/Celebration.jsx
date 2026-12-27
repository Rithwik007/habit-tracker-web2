import { useEffect } from 'react';
import { Sparkles } from 'lucide-react';

const COLORS = ['#34d399', '#fbbf24', '#818cf8', '#f472b6', '#38bdf8'];
// A fixed scatter looks random and keeps rendering predictable
const PIECES = Array.from({ length: 44 }, (_, i) => ({
  '--x': `${(i * 37) % 100}vw`, '--drift': `${((i * 53) % 40) - 20}vw`, '--spin': `${360 + ((i * 97) % 720)}deg`,
  '--delay': `${((i * 29) % 50) / 100}s`, background: COLORS[i % COLORS.length]
}));

/** Shown over the page without blocking it. Goes away by itself or with a tap. */
export default function Celebration({ reward, onDone }) {
  useEffect(() => {
    const timer = setTimeout(onDone, 4500);
    return () => clearTimeout(timer);
  }, [reward, onDone]);
  return (
    <div className="celebration" role="status">
      <div className="confetti" aria-hidden="true">{PIECES.map((style, i) => <i key={i} style={style} />)}</div>
      <button type="button" className="celebration-card" onClick={onDone}>
        <span className="medal" aria-hidden="true">{reward.number ?? <Sparkles size={34} />}</span>
        <strong>{reward.title}</strong>
        <span>{reward.text}</span>
      </button>
    </div>
  );
}
