// Fixed positions look scattered and keep rendering predictable
const STARS = Array.from({ length: 38 }, (_, i) => ({ left: `${(i * i * 17 + i * 41) % 101}%`, top: `${(i * i * i * 7 + i * 29) % 61}%`, '--s': `${1.5 + (i % 3)}px`, '--d': `${-(i % 7) * 0.8}s` }));
const TREES = [[1170, 246, 1], [1206, 250, 0.72], [1262, 247, 1.25], [1306, 243, 0.85], [196, 226, 0.9], [232, 230, 0.62], [640, 262, 0.7], [672, 264, 0.95]];

/** A landscape at dawn. `rise` (0 to 1) lifts the sun and brings the day. */
export default function Sky({ rise = 0, className = '', children }) {
  return (
    <div className={`sky ${className}`} style={{ '--rise': rise }}>
      <div aria-hidden="true">
        <div className="sky-day" />
        <div className="sky-stars">{STARS.map((s, i) => <i key={i} style={s} />)}</div>
        <div className="sky-sun"><i /><i /></div>
        <div className="sky-cloud a" /><div className="sky-cloud b" />
        <svg className="sky-land" viewBox="0 0 1600 300">
          <path className="far" d="M0 176 C120 150 190 78 300 88 S470 190 600 158 S800 52 930 74 S1130 178 1260 142 S1490 84 1600 122 V300 H0Z" />
          <path className="rim" d="M0 176 C120 150 190 78 300 88 S470 190 600 158 S800 52 930 74 S1130 178 1260 142 S1490 84 1600 122" />
          <path className="mid" d="M0 214 C160 158 320 172 470 208 S760 236 900 190 S1230 150 1370 196 S1540 224 1600 206 V300 H0Z" />
          <g className="trees">{TREES.map(([x, y, s]) => <path key={x} transform={`translate(${x} ${y}) scale(${s})`} d="M0 -78 L15 -46 H8 L22 -20 H12 L28 14 H-28 L-12 -20 H-22 L-8 -46 H-15Z" />)}</g>
          <path className="near" d="M0 236 C210 208 380 250 590 262 S980 268 1150 246 S1440 232 1600 256 V300 H0Z" />
        </svg>
      </div>
      {children && <div className="sky-content">{children}</div>}
    </div>
  );
}
