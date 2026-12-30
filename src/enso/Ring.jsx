import { useEffect, useRef } from 'react';
import { paintRing } from './brush';

const RED = '#d91e0a';
const calm = window.matchMedia('(prefers-reduced-motion: reduce)');
const ease = (t) => 1 - (1 - t) ** 4;

/** The painted circle. A higher `value` (0 to 1) carries the brush on from where it stopped. */
export default function Ring({ value, colour = RED, width = 0.15, delay = 0, seed = 1 }) {
  const canvas = useRef(null);
  const now = useRef(0); // how far it is painted

  useEffect(() => {
    const el = canvas.current;
    const pen = el.getContext('2d');
    const options = () => ({ size: el.width, colour, width, seed });
    const repaint = (to) => {
      pen.clearRect(0, 0, el.width, el.height);
      if (to > 0) paintRing(pen, { ...options(), to });
    };
    const from = now.current;
    let frame = 0;
    let began = null;
    const time = value > from ? 520 + 900 * (value - from) : 380;
    const step = (at) => {
      began ??= at + delay;
      const t = Math.max(0, Math.min(1, (at - began) / time));
      const next = from + (value - from) * ease(t);
      if (next > now.current) paintRing(pen, { ...options(), from: now.current, to: next });
      else if (next < now.current) repaint(next);
      now.current = next;
      if (t < 1) frame = requestAnimationFrame(step);
    };
    const fit = () => {
      const size = Math.round(el.clientWidth * Math.min(2, window.devicePixelRatio || 1));
      if (!size || size === el.width) return;
      el.width = size;
      el.height = size;
      repaint(now.current);
    };
    const observer = new ResizeObserver(fit);
    observer.observe(el);
    fit();
    if (calm.matches) { now.current = value; repaint(value); } else if (value !== from) frame = requestAnimationFrame(step);
    return () => { cancelAnimationFrame(frame); observer.disconnect(); };
  }, [value, colour, width, delay, seed]);

  return <canvas ref={canvas} className="ring-canvas" aria-hidden="true" width="1" height="1" />;
}
