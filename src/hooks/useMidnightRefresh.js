import { useEffect, useState } from 'react';

/** A Date as 'YYYY-MM-DD' in the device's timezone. */
export function formatLocalDate(date) {
  return [date.getFullYear(), String(date.getMonth() + 1).padStart(2, '0'), String(date.getDate()).padStart(2, '0')].join('-');
}

/**
 * Today's date, always current. A single timer set for midnight is not enough:
 * phones and laptops pause timers while asleep, so also check on return.
 */
export default function useToday() {
  const [today, setToday] = useState(() => formatLocalDate(new Date()));
  useEffect(() => {
    const check = () => setToday(formatLocalDate(new Date()));
    const timer = setInterval(check, 30_000);
    document.addEventListener('visibilitychange', check);
    window.addEventListener('focus', check);
    return () => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', check);
      window.removeEventListener('focus', check);
    };
  }, []);
  return today;
}
