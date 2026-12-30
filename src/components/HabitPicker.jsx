import { useState } from 'react';
import Glyph from './Glyph';
import { DEFAULT_HABITS } from '../constants/habitPresets';

/** Pick from suggestions or type your own. value: [{ name, icon, color }]; onChange: a state setter */
export default function HabitPicker({ value, onChange }) {
  const [text, setText] = useState('');
  const same = (a) => (h) => h.name.toLowerCase() === a.toLowerCase();
  const has = (name) => value.some(same(name));
  const toggle = (habit) => onChange(list => (list.some(same(habit.name)) ? list.filter(h => !same(habit.name)(h)) : [...list, habit]));
  const add = () => {
    const name = text.trim();
    if (name) onChange(list => (list.some(same(name)) ? list : [...list, { name, icon: '⭐', color: '#6366F1' }]));
    setText('');
  };
  const custom = value.filter(h => !DEFAULT_HABITS.some(d => d.name === h.name));
  return (
    <div className="habit-picker">
      <div className="chips">
        {[...DEFAULT_HABITS, ...custom].map(h => <button key={h.name} type="button" className="chip with-glyph" aria-pressed={has(h.name)} onClick={() => toggle(h)}><Glyph habit={{ name: h.name, icon: h.icon }} little />{h.name}</button>)}
      </div>
      <div className="row">
        <input className="field grow" value={text} maxLength={100} onChange={e => setText(e.target.value)} placeholder="Or type your own" aria-label="Your own habit" onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); add(); } }} />
        <button type="button" className="chip" onClick={add} disabled={!text.trim()}>Add</button>
      </div>
    </div>
  );
}
