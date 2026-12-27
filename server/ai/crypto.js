import crypto from 'node:crypto';
import { config } from '../config.js';

/**
 * Keys that protect users' API keys at rest, best first:
 *   1. AI_ENCRYPTION_KEY: 32 random bytes, base64
 *   2. one derived from the server's private push key, so AI works without extra setup
 * New keys are sealed with the first. Reading tries all, so adding (1) later breaks nothing.
 * With neither set, AI features stay switched off.
 */
function masterKeys() {
  const keys = [];
  const own = Buffer.from(config.aiEncryptionKey, 'base64');
  if (own.length === 32) keys.push(own);
  if (config.vapidPrivateKey.length >= 40) keys.push(Buffer.from(crypto.hkdfSync('sha256', config.vapidPrivateKey, 'habit-mastery', 'user-ai-keys-v1', 32)));
  return keys;
}
export const aiAvailable = () => masterKeys().length > 0;

/** AES-256-GCM. The user id is bound in, so one user's stored key cannot be moved to another. */
export function seal(text, userId) {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', masterKeys()[0], iv).setAAD(Buffer.from(userId));
  const body = Buffer.concat([cipher.update(text, 'utf8'), cipher.final()]);
  return Buffer.concat([iv, cipher.getAuthTag(), body]).toString('base64');
}

export function open(sealed, userId) {
  const data = Buffer.from(sealed, 'base64');
  for (const key of masterKeys()) {
    try {
      const decipher = crypto.createDecipheriv('aes-256-gcm', key, data.subarray(0, 12)).setAAD(Buffer.from(userId));
      decipher.setAuthTag(data.subarray(12, 28));
      return Buffer.concat([decipher.update(data.subarray(28)), decipher.final()]).toString('utf8');
    } catch {
      // Sealed with another key, or tampered with: try the next
    }
  }
  throw new Error('The saved key cannot be read');
}
