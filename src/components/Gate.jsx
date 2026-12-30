import Sky from './Sky';

/** The page around signing in and first setup. */
export default function Gate({ title, children }) {
  return (
    <div className="gate">
      <Sky rise={0.72}><h1>Habit Mastery</h1><p className="sky-message">Do one small thing. Watch the sun come up.</p></Sky>
      <div className="gate-form"><h2>{title}</h2>{children}</div>
    </div>
  );
}
