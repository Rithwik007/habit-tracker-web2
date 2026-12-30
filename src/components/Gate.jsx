import { useEffect } from 'react';
import { createPortal } from 'react-dom';
import Sky from './Sky';
import Ring from '../enso/Ring';
import { useTheme } from '../context/ThemeContext';
import { HUES } from '../habitLook';
import { setMeadow, useMeadow } from '../meadow/store';

const WELCOME = Array.from({ length: 13 }, (_, i) => ({ id: `welcome${i}`, seed: i * 37 + 5, color: HUES[(i * 5) % 8], open: 1 }));

/** The page around signing in and first setup. */
export default function Gate({ title, children }) {
  const { theme } = useTheme();
  const meadow = theme === 'mastery';
  const { slot } = useMeadow();
  useEffect(() => {
    if (!meadow) return undefined;
    setMeadow({ flowers: WELCOME, live: true });
    return () => setMeadow({ live: false });
  }, [meadow]);
  if (meadow) {
    return (
      <div className="gate-field">
        {slot && createPortal(<h1 className="gate-name">Habit<br />Mastery</h1>, slot)}
        <div className="gate-form"><h2>{title}</h2>{children}</div>
      </div>
    );
  }
  if (theme === 'enso') {
    return (
      <div className="gate-ink">
        <header><Ring value={1} delay={200} /><h1>Habit<br />Mastery</h1></header>
        <div className="gate-form"><h2>{title}</h2>{children}</div>
      </div>
    );
  }
  return (
    <div className="gate">
      <Sky rise={0.72}><h1>Habit Mastery</h1><p className="sky-message">Do one small thing. Watch the moon come up.</p></Sky>
      <div className="gate-form"><h2>{title}</h2>{children}</div>
    </div>
  );
}
