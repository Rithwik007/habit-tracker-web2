import { useSyncExternalStore } from 'react';

/**
 * Small sounds made on the spot, with no files to download: a soft wooden tap
 * that climbs a scale as the day fills up. Off until someone picks a theme
 * that has sound or turns it on.
 */
const KEY = 'hm:sound';
const read = () => { try { return localStorage.getItem(KEY); } catch { return null; } };
let choice = read(); // 'on', 'off' or null for the theme's own default
const listeners = new Set();
const subscribe = (fn) => { listeners.add(fn); return () => listeners.delete(fn); };
const isOn = () => choice === 'on' || (choice === null && document.body.classList.contains('theme-enso'));

export const useSound = () => useSyncExternalStore(subscribe, () => choice);
export function setSound(on) {
  choice = on ? 'on' : 'off';
  try { localStorage.setItem(KEY, choice); } catch { /* lasts until the page closes */ }
  listeners.forEach(fn => fn());
  if (on) play('done', 2);
}

const SCALE = [0, 2, 4, 7, 9]; // pentatonic: any two notes sound right together
const note = (step) => 330 * 2 ** ((12 * Math.floor(step / 5) + SCALE[step % 5]) / 12);

let audio = null;
let hiss = null;
function wood(at, pitch, loud) {
  for (const [ratio, level, length] of [[1, loud, 0.16], [2.76, loud * 0.35, 0.06]]) {
    const tone = audio.createOscillator();
    const gain = audio.createGain();
    tone.frequency.setValueAtTime(pitch * ratio * 1.05, at);
    tone.frequency.exponentialRampToValueAtTime(pitch * ratio, at + 0.03);
    gain.gain.setValueAtTime(0.0001, at);
    gain.gain.exponentialRampToValueAtTime(level, at + 0.004);
    gain.gain.exponentialRampToValueAtTime(0.0001, at + length);
    tone.connect(gain).connect(audio.destination);
    tone.start(at);
    tone.stop(at + length + 0.02);
  }
}
function brush(at, length, loud, from = 900, to = 3200) {
  const source = audio.createBufferSource();
  const filter = audio.createBiquadFilter();
  const gain = audio.createGain();
  source.buffer = hiss;
  filter.type = 'bandpass';
  filter.Q.value = 0.8;
  filter.frequency.setValueAtTime(from, at);
  filter.frequency.exponentialRampToValueAtTime(to, at + length);
  gain.gain.setValueAtTime(0.0001, at);
  gain.gain.linearRampToValueAtTime(loud, at + length * 0.3);
  gain.gain.linearRampToValueAtTime(0.0001, at + length);
  source.connect(filter).connect(gain).connect(audio.destination);
  source.start(at, Math.random(), length + 0.05);
}

function start() {
  if (audio) return;
  audio = new AudioContext();
  hiss = audio.createBuffer(1, audio.sampleRate * 2, audio.sampleRate);
  const data = hiss.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
}
/** Starting sound can take a fifth of a second, so do it in a quiet moment and not on the first tap. */
export function warmUp() {
  const go = () => { try { if (isOn()) start(); } catch { /* tried again on the first tap */ } };
  const timer = setTimeout(() => (window.requestIdleCallback ? requestIdleCallback(go, { timeout: 2000 }) : go()), 1200);
  return () => clearTimeout(timer);
}

/** kind: 'done' (step: how many are done), 'undo', 'skip' or 'perfect'. Call it from a tap. */
export function play(kind, step = 0) {
  if (!isOn()) return;
  try {
    start();
    if (audio.state === 'suspended') audio.resume();
    const at = audio.currentTime + 0.005;
    if (kind === 'done') { brush(at, 0.32, 0.035); wood(at, note(Math.min(14, step)), 0.13); }
    if (kind === 'undo') { brush(at, 0.2, 0.02, 2400, 700); wood(at, 220, 0.06); }
    if (kind === 'skip') wood(at, 196, 0.06);
    if (kind === 'perfect') { brush(at, 0.9, 0.05, 500, 3600); [0, 2, 4, 5, 9].forEach((n, i) => wood(at + 0.1 + i * 0.085, note(n + 2), 0.12)); wood(at + 0.56, 82, 0.35); }
  } catch {
    // Sound is a nicety; never let it get in the way
  }
}
