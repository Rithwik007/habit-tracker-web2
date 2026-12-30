import { useMemo } from 'react';
import { useData } from '../context/DataContext';
import { prepare, scoreDay } from '../../shared/habitLogic';

/** The menu's Today symbol: a small painted circle that shows how far today is. */
export default function TodayMark() {
  const data = useData();
  const rate = useMemo(() => (data ? scoreDay(prepare(data.habits, data.ctx.tz), data.today, data.ctx)?.rate ?? 0 : 0), [data]);
  return <span className="today-mark" style={{ '--v': rate }} aria-hidden="true"><i /></span>;
}
