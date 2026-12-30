/** One day as a window on the sky. score: from scoreDay(), or null when nothing was scheduled. */
export default function DayArch({ score }) {
  const perfect = score && score.completed === score.total;
  return <span className={`arch${score ? '' : ' blank'}${perfect ? ' perfect' : ''}`} style={{ '--rate': score?.rate ?? 0 }} aria-hidden="true" />;
}
