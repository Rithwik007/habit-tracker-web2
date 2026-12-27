import webpush from 'web-push';
import User from '../models/User.js';
import { config } from '../config.js';

const enabled = Boolean(config.vapidPublicKey && config.vapidPrivateKey);
if (enabled) webpush.setVapidDetails('mailto:support@habit-tracker.com', config.vapidPublicKey, config.vapidPrivateKey);

const sendWebPush = (subscription, body) => {
  if (!enabled) throw new Error('VAPID keys are not configured');
  return webpush.sendNotification(subscription, body, { TTL: 3600, timeout: 10_000 });
};

export const devicesOf = (user) => [...(user.pushSubscriptions || []), user.pushSubscription].filter(s => s?.endpoint);

/** Sends to every device. Returns false only if it is worth trying again later. */
export async function notifyUser(user, message, send = sendWebPush) {
  let failed = 0;
  let sent = 0;
  for (const device of devicesOf(user)) {
    try {
      await send(device, JSON.stringify(message));
      sent++;
    } catch (err) {
      if (err.statusCode === 404 || err.statusCode === 410) { // the browser unsubscribed
        await User.updateOne({ _id: user._id }, { $pull: { pushSubscriptions: { endpoint: device.endpoint } } });
        await User.updateOne({ _id: user._id, 'pushSubscription.endpoint': device.endpoint }, { $unset: { pushSubscription: 1 } });
      } else {
        failed++;
        console.error('[push] Delivery failed:', err.statusCode || err.message);
      }
    }
  }
  return sent > 0 || failed === 0;
}
