/**
 * A brush made of bristles. Each bristle runs its own line and lifts off the
 * paper where its ink runs out, which is what makes a stroke look painted.
 * Everything follows from a seed, so a stroke can be continued or repeated.
 */
const hash = (a, b) => { const s = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return s - Math.floor(s); };
/** Smooth noise along x for one bristle. */
function grain(bristle, x) {
  const i = Math.floor(x);
  const f = x - i;
  const k = f * f * (3 - 2 * f);
  return hash(bristle, i) * (1 - k) + hash(bristle, i + 1) * k;
}
const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

export const START = (Math.PI * 2) / 3; // lower left, where the circle is traditionally begun
const TURN = Math.PI * 2 * 1.035;       // the end passes the beginning slightly
const STEP = 0.0032;

const SPECKS = Array.from({ length: 30 }, (_, i) => ({ at: 0.05 + 0.95 * hash(i, 3), out: (hash(i, 5) > 0.3 ? 1 : -1) * (0.62 + 0.75 * hash(i, 7) ** 2), size: 0.012 + 0.05 * hash(i, 9) ** 4 }));

/** Paints a ring between two shares of the full turn. Painting on from `from` continues the same stroke. */
export function paintRing(pen, { size, from = 0, to = 1, width = 0.15, colour = '#000', seed = 1, specks = true, dry = 1 }) {
  const w = size * width;
  const radius = size / 2 - w * 0.78;
  const bristles = Math.max(10, Math.round(Math.min(96, w * 1.15)));
  const place = (t, u) => {
    const angle = START + t * TURN;
    const press = 1.06 - 0.36 * t + 0.07 * Math.sin(t * 9 + seed);
    const r = radius * (1 + 0.018 * Math.sin(angle * 2 + seed) - 0.05 * t) + u * w * 0.5 * press;
    return [size / 2 + Math.cos(angle) * r, size / 2 + Math.sin(angle) * r];
  };
  pen.strokeStyle = colour;
  pen.fillStyle = colour;
  pen.lineCap = 'round';
  pen.lineJoin = 'round';
  for (const heavy of [true, false]) {
    pen.lineWidth = (w / bristles) * (heavy ? 2.1 : 1.15);
    pen.beginPath();
    for (let b = 0; b < bristles; b++) {
      if ((hash(b, seed) > 0.45) !== heavy) continue;
      const u = (b / (bristles - 1)) * 2 - 1;
      const rim = Math.abs(u) ** 5;
      const lag = 0.004 + 0.03 * hash(b, seed + 2) * (0.35 + Math.abs(u)); // bristles do not touch down or lift together
      const ink = 0.42 + 0.58 * hash(b, seed + 4);
      let down = false;
      const last = to - (to >= 1 ? lag * 1.7 : lag * 0.7);
      for (let t = Math.max(lag * 0.8, from - lag * 0.7); t <= last; t += STEP) {
        const thirst = dry * (0.05 + 0.78 * smooth(0.3, 1, t) * (1.25 - ink) + 0.34 * rim);
        if (grain(b + seed * 13, t * 30) > thirst) {
          const [x, y] = place(t, u + 0.05 * (grain(b + 50, t * 9) - 0.5));
          if (down) pen.lineTo(x, y); else pen.moveTo(x, y);
          down = true;
        } else down = false;
      }
    }
    pen.stroke();
  }
  if (!specks) return;
  for (const { at, out, size: s } of SPECKS) {
    if (at <= from || at > to) continue;
    const [x, y] = place(at, out * 1.25);
    pen.beginPath();
    pen.arc(x, y, s * w * 1.5, 0, 7);
    pen.fill();
  }
}

/** A straight stroke, left to right. It stays solid under words and dries out at the very end. */
function paintStroke(pen, width, height, seed, { dryFrom = 0.8, fill = 0.86 } = {}) {
  const bristles = Math.round(height * 0.62);
  pen.strokeStyle = '#000';
  pen.lineCap = 'round';
  pen.lineWidth = (height / bristles) * 1.9;
  pen.beginPath();
  for (let b = 0; b < bristles; b++) {
    const u = (b / (bristles - 1)) * 2 - 1;
    const rim = Math.abs(u) ** 6;
    const start = 0.004 + 0.03 * hash(b, seed) * (0.3 + rim);
    const end = 1 - 0.005 - 0.11 * hash(b, seed + 1) ** 1.6;
    let down = false;
    for (let t = start; t < end; t += 0.004) {
      const wave = 0.035 * Math.sin(t * 5 + seed) + 0.02 * Math.sin(t * 13 + seed * 2);
      const thirst = 0.62 * rim + 0.72 * smooth(dryFrom, 1, t) * (1.2 - hash(b, seed + 3));
      if (grain(b + seed * 31, t * 34) > thirst) {
        const y = height * (0.5 + (u * fill) / 2 + wave * 0.6);
        if (down) pen.lineTo(t * width, y); else pen.moveTo(t * width, y);
        down = true;
      } else down = false;
    }
  }
  pen.stroke();
}

function picture(width, height, paint) {
  const canvas = Object.assign(document.createElement('canvas'), { width, height });
  paint(canvas.getContext('2d'));
  return `url(${canvas.toDataURL()})`;
}

let painted = false;
/** Paints the shapes the stylesheet uses as masks, once: --brush-ring, --brush-dot, --brush-1..3, --brush-edge, --brush-tick. */
export function prepareBrushes() {
  if (painted) return;
  painted = true;
  const set = (name, value) => document.documentElement.style.setProperty(name, value);
  set('--brush-ring', picture(260, 260, pen => paintRing(pen, { size: 260, width: 0.19, seed: 4, specks: false, dry: 0.75 })));
  set('--brush-dot', picture(220, 220, pen => {
    pen.lineWidth = 5.4;
    pen.lineCap = 'round';
    pen.beginPath();
    for (let i = 0; i < 46; i++) {
      const u = (i / 45) * 2 - 1;
      const half = Math.sqrt(Math.max(0, 1 - u * u)) * 96;
      const y = 110 + u * 98;
      pen.moveTo(110 - half + 9 * hash(i, 2), y + 3 * Math.sin(i));
      if (hash(i, 6) > 0.9) { pen.lineTo(110 + half * 0.35, y); pen.moveTo(110 + half * 0.52, y); }
      pen.lineTo(110 + half - 15 * hash(i, 4), y - 5 * Math.sin(i * 0.4));
    }
    pen.stroke();
  }));
  [3, 8, 12].forEach((seed, i) => set(`--brush-${i + 1}`, picture(1000, 150, pen => paintStroke(pen, 1000, 150, seed))));
  set('--brush-line', picture(500, 40, pen => paintStroke(pen, 500, 40, 6, { dryFrom: 0.5, fill: 0.7 })));
  set('--brush-edge', picture(1400, 64, pen => {
    pen.fillRect(0, 60, 1400, 4);
    pen.lineWidth = 2.7;
    pen.beginPath();
    for (let row = 0; row < 32; row++) {
      let down = false;
      for (let x = 0; x <= 1400; x += 6) {
        const rise = 0.34 * Math.sin(x / 210) * Math.sin(x / 97 + 1);
        if (grain(row + 300, x / 58) > 1.12 - (row / 31 + rise * 0.5) * 1.35) { if (down) pen.lineTo(x, 1 + row * 2); else pen.moveTo(x, 1 + row * 2); down = true; } else down = false;
      }
    }
    pen.stroke();
  }));
  set('--brush-tick', picture(120, 120, pen => {
    pen.lineCap = 'round';
    pen.lineJoin = 'round';
    for (let i = 0; i < 9; i++) {
      const o = (i - 4) * 2.3;
      pen.lineWidth = 3.4;
      pen.beginPath();
      pen.moveTo(20 + hash(i, 1) * 5, 62 + o);
      pen.quadraticCurveTo(38, 74 + o, 46 + o * 0.3, 92 + o * 0.5);
      pen.quadraticCurveTo(66, 50 + o, 106 - hash(i, 2) * 13, 20 + o * 1.05);
      pen.stroke();
    }
  }));
}
