import Flower from './Flower';
import { useTheme } from '../context/ThemeContext';

/**
 * One day as a picture: a flower with more petals in Meadow, a window with a
 * higher moon in Moon, a circle painted further in Enso. score: from scoreDay(), or null when nothing was scheduled.
 */
export default function DayArch({ score }) {
  const { theme } = useTheme();
  const perfect = Boolean(score) && score.completed === score.total;
  if (theme === 'mastery') return <Flower value={perfect ? 1 : Math.min(score?.rate ?? 0, 0.99)} blank={!score} />;
  if (theme === 'enso') return <span className={`inkday${score ? '' : ' blank'}${perfect ? ' perfect' : ''}`} style={{ '--v': perfect ? 1 : Math.min(score?.rate ?? 0, 0.96) }} aria-hidden="true"><i /></span>;
  return <span className={`arch${score ? '' : ' blank'}${perfect ? ' perfect' : ''}${score?.rate === 0 ? ' night' : ''}`} style={{ '--rate': score?.rate ?? 0 }} aria-hidden="true" />;
}
