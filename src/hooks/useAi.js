import { aiApi, urls } from '../api';
import useCachedData from './useCachedData';

const UNKNOWN = { available: false, providers: [], connected: null };

/** The user's AI connection. `connected` is null for everyone who has not added a key. */
export default function useAi() {
  const { data, setData, loading, failed, reload } = useCachedData(urls.ai(), aiApi.get, UNKNOWN);
  return {
    ...data, loading, failed, reload,
    setConnected: (connected) => setData(ai => ({ ...ai, connected }))
  };
}
