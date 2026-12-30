import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Link } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useData } from '../context/DataContext';
import { useToast } from '../context/ToastContext';
import HabitCapsule from '../components/HabitCapsule';
import HabitLine from '../components/HabitLine';
import HabitTile from '../components/HabitTile';
import Ring from '../enso/Ring';
import { START } from '../enso/brush';
import { play, warmUp } from '../sound';
import Orb from '../components/Orb';
import Sky from '../components/Sky';
import Celebration from '../components/Celebration';
import DayPlan from '../components/DayPlan';
import FreshStart from '../components/FreshStart';
import WeekStrip from '../components/WeekStrip';
import { useTheme } from '../context/ThemeContext';
import { HUES, seedOf } from '../habitLook';
import { setMeadow, useMeadow } from '../meadow/store';
import useAi from '../hooks/useAi';
import { addDays, calculateStreak, indexCheckins, isDue, isExpected, perfectDays, prepare, scoreDay, statusForValue } from '../../shared/habitLogic';
import { forgottenYesterday, headline, needsFreshStart, rewardFor } from '../../shared/rewards';
import { isPlanHabit } from '../../shared/dayPlan';

function greeting() {
  const hour = new Date().getHours();
  if (hour < 5) return 'Still up';
  if (hour < 12) return 'Good morning';
  return hour < 18 ? 'Good afternoon' : 'Good evening';
}

const FRESH_KEY = 'hm:fresh-start-dismissed';
const readFlag = (key) => { try { return localStorage.getItem(key); } catch { return null; } };

const SHOWN_KEY = 'hm:rewards-shown';
/** True the first time only, so re-ticking a box cannot replay a celebration. */
function firstTime(id) {
  try {
    const shown = JSON.parse(localStorage.getItem(SHOWN_KEY)) || [];
    if (shown.includes(id)) return false;
    localStorage.setItem(SHOWN_KEY, JSON.stringify([...shown, id].slice(-50)));
  } catch {
    // Storage is unavailable: celebrating twice is better than never
  }
  return true;
}

export default function HomePage() {
  const { user, profile } = useAuth();
  const { habits, habitsLoading, habitsFailed, refreshHabits, checkIn, setArchived, tasks, tasksReady, ctx, today } = useData();
  const { addToast } = useToast();
  const { connected } = useAi();
  const { theme } = useTheme();
  const meadow = theme === 'mastery';
  const enso = theme === 'enso';
  const { slot } = useMeadow();
  const lastChange = useRef(null);
  const [reward, setReward] = useState(null);
  const [planTab, setPlanTab] = useState({ today, shows: 'today' });
  const planShows = planTab.today === today ? planTab.shows : 'today'; // past midnight, what was tomorrow is today
  const setPlanShows = useCallback((shows) => setPlanTab({ today, shows }), [today]);
  const planInput = useRef(null);
  const endReward = useCallback(() => setReward(null), []);

  const rows = useMemo(() => habits.flatMap(habit => {
    const byDay = indexCheckins(habit);
    if (!isDue(habit, today, ctx.tz, byDay)) return [];
    return [{ habit, checkin: byDay.get(today), streak: calculateStreak(habit, ctx), optional: !isExpected(habit, today, today, ctx.tz, byDay) }];
  }), [habits, today, ctx]);
  const { score, perfect } = useMemo(() => {
    const prepared = prepare(habits, ctx.tz);
    return { score: scoreDay(prepared, today, ctx), perfect: perfectDays(prepared, ctx) };
  }, [habits, today, ctx]);
  // Every habit due today is a bud in the meadow; doing it opens the flower
  useEffect(() => {
    if (!meadow || habitsLoading) return;
    setMeadow({
      flowers: rows.map(({ habit, checkin }) => {
        const status = checkin && (checkin.status || 'completed');
        const open = status === 'completed' ? 1 : status === 'partial' && habit.valueTarget ? 0.75 * Math.min(1, checkin.value / habit.valueTarget) : 0;
        return { id: habit._id, seed: seedOf(habit), color: HUES[seedOf(habit) % 8], open };
      })
    });
  }, [meadow, habitsLoading, rows]);
  useEffect(() => {
    if (!meadow) return undefined;
    setMeadow({ live: true });
    return () => setMeadow({ live: false });
  }, [meadow]);
  useEffect(() => warmUp(), [theme]);
  const message = useMemo(() => headline(rows, score, ctx), [rows, score, ctx]);
  const [declined, setDeclined] = useState(() => readFlag(FRESH_KEY));
  const comingBack = useMemo(() => needsFreshStart(habits, ctx) && !(declined && declined > addDays(today, -7)), [habits, ctx, declined, today]);
  const forgotten = useMemo(() => (comingBack ? [] : forgottenYesterday(habits, ctx)), [comingBack, habits, ctx]);

  const startFresh = async (toPause) => {
    const results = await Promise.all(toPause.map(h => setArchived(h._id, true)));
    if (results.every(Boolean)) addToast(`Paused ${toPause.length} habits`, 'success', { label: 'Undo', run: () => toPause.forEach(h => setArchived(h._id, false)) });
  };
  const keepAll = () => {
    try { localStorage.setItem(FRESH_KEY, today); } catch { /* asked again next visit */ }
    setDeclined(today);
  };

  /** The sound, the buzz and any reward for a change to one of today's habits. */
  const answer = useCallback((habit, entry) => {
    const earned = rewardFor(habits, habit, entry, ctx);
    if (entry && entry.status !== 'skipped') navigator.vibrate?.(earned ? [15, 60, 30] : 10);
    const fresh = earned && firstTime(earned.id);
    if (fresh) setReward(earned);
    const finishes = entry && entry.status !== 'skipped' && statusForValue(habit, entry.value ?? 1) === 'completed';
    play(!entry ? 'undo' : entry.status === 'skipped' ? 'skip' : fresh && earned.kind === 'perfect' ? 'perfect' : 'done', finishes ? score?.completed ?? 0 : 0);
  }, [habits, ctx, score]);
  const planned = useCallback((habit) => answer(habit, { value: 1 }), [answer]);
  const hasPlan = !tasksReady || tasks.some(t => t.date === today);

  const log = useCallback((habit, entry) => {
    const previous = indexCheckins(habit).get(today) || null;
    const undo = () => { lastChange.current = null; checkIn(habit, today, previous); };
    lastChange.current = undo;
    checkIn(habit, today, entry);
    answer(habit, entry);
    // Checking off needs no message: the tile shows it, and a second tap undoes it
    if (entry?.status === 'skipped') addToast(`Skipped ${habit.name}`, 'success', { label: 'Undo', run: undo });
    else if (!entry && previous) addToast(`Cleared ${habit.name}`, 'success', { label: 'Undo', run: undo });
  }, [checkIn, today, addToast, answer]);
  /** "Plan your day" is ticked by its plan, so tapping it without one leads there. */
  const set = useCallback((habit, entry) => {
    if (hasPlan || !entry || entry.status === 'skipped' || !isPlanHabit(habit)) return log(habit, entry);
    setPlanShows('today');
    planInput.current?.focus({ preventScroll: true });
    planInput.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    addToast('Write one thing for today and this ticks itself', 'success', { label: 'Just tick it', run: () => log(habit, entry) });
  }, [hasPlan, log, addToast, setPlanShows]);

  // 1-9 check off, Z undoes
  useEffect(() => {
    const onKey = (e) => {
      if (e.ctrlKey || e.metaKey || e.altKey || e.repeat || e.target.closest?.('input, textarea, select, [role=dialog]')) return;
      if (e.key.toLowerCase() === 'z') return lastChange.current?.();
      const row = rows[Number(e.key) - 1];
      if (!row) return;
      const done = row.checkin && (row.checkin.status || 'completed') === 'completed';
      set(row.habit, done ? null : { value: row.habit.tracksValue ? row.habit.valueTarget || 1 : 1 });
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [rows, set]);

  const name = profile.display_name?.trim().split(/\s+/)[0] || user.email?.split('@')[0]; // first name: a long one pushes the text onto the hills
  const rate = score?.rate ?? 0;
  const date = new Date().toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' });
  const says = comingBack ? 'Good to see you again.' : message;
  const Habit = { mastery: HabitCapsule, enso: HabitLine }[theme] || HabitTile;
  const dots = score?.total || 12; // the way still to go round the circle
  const count = score && `${score.completed}/${score.total}`;
  return (
    <>
      {meadow ? slot && createPortal(
        <>
          <p className="field-date">{date}</p>
          <h1 className="field-hello">{greeting()}, {name}</h1>
          {score && <p className="field-count" style={{ '--len': count.length }}><span className="sr-only">{score.completed} of {score.total} done</span><span aria-hidden="true"><b key={score.completed} className="tick">{score.completed}</b>/{score.total}</span></p>}
        </>, slot
      ) : enso ? (
        <header className="enso-hero">
          <div><p className="enso-date">{date}</p><h1>{greeting()}, {name}</h1></div>
          <div className="enso-dial">
            <svg viewBox="0 0 100 100" aria-hidden="true">{Array.from({ length: dots }, (_, i) => i >= (score?.completed ?? 0) && <circle key={i} r="0.85" cx={50 + 41 * Math.cos(START + ((i + 0.65) / dots) * 2 * Math.PI)} cy={50 + 41 * Math.sin(START + ((i + 0.65) / dots) * 2 * Math.PI)} style={{ '--n': i }} />)}</svg>
            <Ring value={habitsLoading ? 0 : rate} delay={150} />
            {score && <p className="enso-count"><b key={score.completed} className="tick">{score.completed}</b><span>of {score.total}</span></p>}
          </div>
          {score && <p className="enso-message" aria-live="polite">{says}</p>}
        </header>
      ) : (
        <Sky rise={habitsLoading ? 0 : score ? rate : 0.5}>
          <p className="sky-date">{date}</p>
          <h1>{greeting()}, {name}</h1>
          {score && <p className="sky-count"><b key={score.completed} className="tick">{score.completed}</b>of {score.total} done</p>}
          {score && <p className="sky-message" aria-live="polite">{says}</p>}
        </Sky>
      )}

      <div className="page today-page">
        {meadow && score && <p className="field-message" aria-live="polite">{says}</p>}
        {habits.length > 0 && (
          <div className="today-week">
            <WeekStrip habits={habits} ctx={ctx} />
            {perfect > 1 && <p className="perfect-run"><b>{perfect}</b>perfect days<br />in a row</p>}
          </div>
        )}
        {comingBack && !habitsLoading && <FreshStart habits={habits} onApply={startFresh} onDismiss={keepAll} />}
        {tasksReady && !habitsLoading && <DayPlan showing={planShows} onShow={setPlanShows} inputRef={planInput} onPlanned={planned} />}
        {tasksReady && rows.length > 0 && !habitsLoading && <h2 className="habits-title">Your habits</h2>}
        {habitsLoading ? (
          <ul className="tiles loading" aria-label="Loading habits">{[1, 2, 3, 4, 5, 6].map(i => <li key={i} className="skeleton-row" />)}</ul>
        ) : habitsFailed ? (
          <div className="card empty-state"><p>We could not load your habits.</p><button type="button" className="add-btn" onClick={refreshHabits}>Try again</button></div>
        ) : habits.length === 0 ? (
          <div className="card empty-state"><h2>Start with one small thing</h2><p>Add a habit and watch what happens when you do it.</p><Link className="add-btn" to="/manage">Add a habit</Link></div>
        ) : rows.length === 0 ? (
          <div className="card empty-state"><h2>Nothing scheduled today</h2><p>Enjoy the rest.</p></div>
        ) : (
          <ul className={{ mastery: 'capsules', enso: 'lines' }[theme] || 'tiles'}>
            {rows.map((row, i) => <Habit key={row.habit._id} {...row} index={i} shortcut={i < 9 ? i + 1 : null} onSet={set} />)}
          </ul>
        )}

        {connected && <Link className="coach-link" to="/coach"><Orb />Tell your coach what you did, or ask for a change<ArrowRight size={22} aria-hidden="true" /></Link>}
        {forgotten.length > 0 && !habitsLoading && (
          <details className="card fold">
            <summary>Forgot to log yesterday?</summary>
            <p className="muted">Tap anything you did do. Your streak will catch up.</p>
            <div className="chips">
              {forgotten.map(h => <button key={h._id} type="button" className="chip" onClick={() => checkIn(h, addDays(today, -1), { value: h.tracksValue ? h.valueTarget || 1 : 1 })}>{h.name}</button>)}
            </div>
          </details>
        )}
      </div>
      {reward && <Celebration key={reward.id} reward={reward} look={theme} onDone={endReward} />}
    </>
  );
}
