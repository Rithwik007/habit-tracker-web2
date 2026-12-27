import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { useAuth } from './AuthContext';
import { userApi } from '../api';

const NotificationContext = createContext(null);
const isSupported = 'Notification' in window && 'serviceWorker' in navigator && 'PushManager' in window;

function decodeKey(base64url) {
  const base64 = (base64url + '='.repeat((4 - (base64url.length % 4)) % 4)).replace(/-/g, '+').replace(/_/g, '/');
  return Uint8Array.from(atob(base64), c => c.charCodeAt(0));
}

export function NotificationProvider({ children }) {
  const { user, profile } = useAuth();
  const uid = profile ? user?.uid : undefined; // the account must exist on the server first
  const [permission, setPermission] = useState(isSupported ? Notification.permission : 'default');

  const subscribe = useCallback(async () => {
    const key = import.meta.env.VITE_VAPID_PUBLIC_KEY;
    if (!isSupported || !uid || !key) return false;
    try {
      const registration = await navigator.serviceWorker.ready;
      const subscription = await registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: decodeKey(key) });
      await userApi.addPushSubscription(uid, subscription.toJSON());
      return true;
    } catch (err) {
      console.warn('Could not turn on notifications for this device:', err);
      return false;
    }
  }, [uid]);

  // Browsers replace subscriptions now and then, so register again on each visit
  useEffect(() => {
    if (permission === 'granted') subscribe();
  }, [permission, subscribe]);

  const requestPermission = async () => {
    if (!isSupported) return 'denied';
    const result = await Notification.requestPermission();
    setPermission(result);
    return result;
  };

  return (
    <NotificationContext.Provider value={{ permission, requestPermission, isSupported }}>
      {children}
    </NotificationContext.Provider>
  );
}

export const useNotification = () => useContext(NotificationContext);
