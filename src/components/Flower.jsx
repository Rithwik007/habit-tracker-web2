const PETAL = 'M0 -9 C-9 -15 -19 -25 -16.5 -38 C-14.5 -48 -6 -50 0 -46.5 C6 -50 14.5 -48 16.5 -38 C19 -25 9 -15 0 -9Z';

/** An amount from 0 to 1 as a flower: the more petals, the more was done. The words around it carry the number. */
export default function Flower({ value = 0, petals = 8, blank = false, children }) {
  const full = value >= 1;
  const out = value > 0 ? Math.max(1, Math.floor(value * petals + 1e-9)) : 0;
  const narrow = 8 / petals;
  if (value === 0 && !blank && !children) { // nothing yet: a bud, still waiting
    return (
      <span className="flower" aria-hidden="true">
        <svg viewBox="-50 -50 100 100"><path className="bud-stem" d="M0 44 C2 30 -2 20 0 6 M0 34 C10 34 17 28 19 20" /><path className="bud-tip" d="M0 -32 C11 -22 13 -8 0 0 C-13 -8 -11 -22 0 -32Z" /><path className="bud" d="M0 12 C-17 9 -18 -8 -11 -17 C-8 -11 -4 -7 0 -14 C4 -7 8 -11 11 -17 C18 -8 17 9 0 12Z" /></svg>
      </span>
    );
  }
  return (
    <span className={`flower${full ? ' full' : ''}${blank ? ' blank' : ''}`} aria-hidden="true">
      <svg viewBox="-50 -50 100 100">
        {Array.from({ length: petals }, (_, i) => <path key={i} className={i < out ? 'out' : ''} d={PETAL} transform={`rotate(${i * 360 / petals}) scale(${narrow} 1)`} style={{ '--n': i }} />)}
        {!children && <circle r="10.5" />}
      </svg>
      {children}
    </span>
  );
}
