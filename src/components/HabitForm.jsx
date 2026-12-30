import { useState } from 'react';
import { normalizeRule } from '../../shared/habitLogic';
import { soundsLikePlanning } from '../../shared/dayPlan';

const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const clamp = (v, min, max) => Math.max(min, Math.min(max, parseInt(v, 10) || min));

/** Typing is left alone until the box is left: correcting every key made "14" impossible, as "1" is too small. */
function Count({ value, min, max, onChange }) {
  const [text, setText] = useState(null);
  const type = (e) => {
    setText(e.target.value);
    const n = Number(e.target.value);
    if (Number.isInteger(n) && n >= min && n <= max) onChange(n);
  };
  const leave = () => {
    if (text !== null && text.trim() !== '') onChange(clamp(text, min, max));
    setText(null);
  };
  return <input className="field short" type="number" min={min} max={max} required value={text ?? value} onChange={type} onBlur={leave} />;
}

/** Used for both adding and editing. */
export default function HabitForm({ habit, isNew = !habit, submitLabel, onSubmit, onCancel }) {
  const [name, setName] = useState(habit?.name || '');
  const [rule, setRule] = useState(() => {
    const r = normalizeRule(habit?.frequency);
    return { ...r, days: r.days.length ? r.days : [1, 2, 3, 4, 5], timesPerWeek: r.type === 'times_per_week' ? r.timesPerWeek : 3 };
  });
  const [tracksValue, setTracksValue] = useState(habit?.tracksValue || false);
  const [unit, setUnit] = useState(habit?.valueUnit || '');
  const [target, setTarget] = useState(habit?.valueTarget?.toString() ?? '');
  const [linked, setLinked] = useState(habit?.linkedToPlan); // undefined = follow the name
  const change = (part) => setRule(r => ({ ...r, ...part }));
  const noDays = rule.type === 'specific_days' && rule.days.length === 0;

  const submit = (e) => {
    e.preventDefault();
    if (!name.trim() || noDays) return;
    onSubmit({
      name: name.trim(),
      frequency: {
        type: rule.type,
        days: rule.type === 'specific_days' ? rule.days : [],
        timesPerWeek: rule.type === 'times_per_week' ? rule.timesPerWeek : 1,
        everyNDays: rule.type === 'every_n_days' ? rule.everyNDays : 2
      },
      ...(linked === undefined || linked === null ? {} : { linkedToPlan: linked }),
      tracksValue,
      valueUnit: tracksValue ? unit.trim() : '',
      valueTarget: tracksValue && target.trim() !== '' ? Number(target) : null
    });
  };

  return (
    <form className="habit-form" onSubmit={submit}>
      <label>Name<input className="field" value={name} maxLength={100} onChange={e => setName(e.target.value)} placeholder="Read 10 pages" required /></label>
      <div className="row">
        <label>How often
          <select className="field" value={rule.type} onChange={e => change({ type: e.target.value })}>
            <option value="daily">Every day</option>
            <option value="specific_days">On certain days</option>
            <option value="times_per_week">A number of times a week</option>
            <option value="every_n_days">Every few days</option>
          </select>
        </label>
        {rule.type === 'times_per_week' && <label>Times a week<Count min={1} max={7} value={rule.timesPerWeek} onChange={timesPerWeek => change({ timesPerWeek })} /></label>}
        {rule.type === 'every_n_days' && <label>Every … days<Count min={2} max={90} value={rule.everyNDays} onChange={everyNDays => change({ everyNDays })} /></label>}
      </div>
      {rule.type === 'specific_days' && (
        <div className="day-picker" role="group" aria-label="Days">
          {DAYS.map((d, i) => <button key={d} type="button" className="chip" aria-pressed={rule.days.includes(i)} onClick={() => change({ days: rule.days.includes(i) ? rule.days.filter(x => x !== i) : [...rule.days, i].sort() })}>{d}</button>)}
          {noDays && <span className="error-text">Pick at least one day</span>}
        </div>
      )}
      <label className="check-label"><input type="checkbox" checked={tracksValue} onChange={e => setTracksValue(e.target.checked)} />Track an amount, such as pages or ml</label>
      {tracksValue && (
        <div className="row">
          <label>Daily target (optional)<input className="field" type="number" min="0" step="any" value={target} onChange={e => setTarget(e.target.value)} placeholder="2000" /></label>
          <label>Unit<input className="field" value={unit} maxLength={20} onChange={e => setUnit(e.target.value)} placeholder="ml" /></label>
        </div>
      )}
      {!tracksValue && <label className="check-label"><input type="checkbox" checked={linked ?? soundsLikePlanning(name)} onChange={e => setLinked(e.target.checked)} />Tick this when I write my day plan</label>}
      {!isNew && <p className="muted small">Schedule changes apply from today. Your past streak is kept.</p>}
      <div className="row">
        <button type="submit" className="add-btn" disabled={!name.trim() || noDays}>{submitLabel}</button>
        {onCancel && <button type="button" className="link-btn" onClick={onCancel}>Cancel</button>}
      </div>
    </form>
  );
}
