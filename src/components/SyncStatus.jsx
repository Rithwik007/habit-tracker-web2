import { useSyncExternalStore } from 'react';
import { CloudOff, RefreshCw } from 'lucide-react';
import { pendingCount, subscribePending } from '../api';

const subscribeOnline = (fn) => {
  window.addEventListener('online', fn);
  window.addEventListener('offline', fn);
  return () => {
    window.removeEventListener('online', fn);
    window.removeEventListener('offline', fn);
  };
};

/** Appears only when there is something to say. */
export default function SyncStatus() {
  const pending = useSyncExternalStore(subscribePending, pendingCount);
  const online = useSyncExternalStore(subscribeOnline, () => navigator.onLine);
  if (online && pending === 0) return null;
  const saved = `${pending} change${pending === 1 ? '' : 's'} saved on this device`;
  return (
    <div className={`sync-status${online ? ' syncing' : ''}`} role="status">
      {online ? <RefreshCw size={16} /> : <CloudOff size={16} />}
      {online ? `Syncing… ${saved}` : pending ? `Offline. ${saved}, and will sync later.` : 'Offline. You can keep checking things off.'}
    </div>
  );
}
