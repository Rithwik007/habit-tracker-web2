import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { readCache, writeCache } from '../api';

/**
 * Shows the last saved copy at once, then refreshes it. setData also updates
 * the saved copy, so offline edits survive a reload.
 * `initial` must be a constant defined outside the component.
 */
export default function useCachedData(url, fetcher, initial) {
  const cached = useMemo(() => readCache(url), [url]);
  const [loaded, setLoaded] = useState({ url: null });
  const latest = useRef({ url, fetcher, edits: 0 });
  useEffect(() => { Object.assign(latest.current, { url, fetcher }); });

  const reload = useCallback(async () => {
    const { edits, fetcher: run } = latest.current;
    // Ignore an answer that a newer edit, or a different page, has overtaken
    const isCurrent = () => latest.current.url === url && latest.current.edits === edits;
    try {
      const { data } = await run();
      if (isCurrent()) setLoaded({ url, data, failed: false });
    } catch {
      if (isCurrent()) setLoaded(s => ({ url, data: s.url === url ? s.data : cached, failed: true }));
    }
  }, [url, cached]);

  useEffect(() => {
    reload();
    window.addEventListener('hm:sync-failed', reload);
    return () => window.removeEventListener('hm:sync-failed', reload);
  }, [reload]);

  const setData = useCallback((update) => {
    latest.current.edits++;
    setLoaded(s => {
      const data = update((s.url === url ? s.data : cached) ?? initial);
      writeCache(url, data);
      return { url, data, failed: false };
    });
  }, [url, cached, initial]);

  const { data, failed = false } = loaded.url === url ? loaded : { data: cached };
  return { data: data ?? initial, setData, reload, loading: data === undefined && !failed, failed };
}
