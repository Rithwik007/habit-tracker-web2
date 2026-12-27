import crypto from 'node:crypto';
import { config } from '../config.js';

/** 32 random bytes, base64. Without it the AI features stay switched off. */
function masterKey() {
  const key = Buffer.from(config.aiEncryptionKey, 'base64');
  return key.length === 32 ? key : null;
}
export const aiAvailable = () => masterKey() !== null;

/** AES-256-GCM. The user id is bound in, so one user's stored key cannot be moved to another. */
export function seal(text, userId) {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', masterKey(), iv).setAAD(Buffer.from(userId));
  const body = Buffer.concat([cipher.update(text, 'utf8'), cipher.final()]);
  return Buffer.concat([iv, cipher.getAuthTag(), body]).toString('base64');
}

export function open(sealed, userId) {
  const data = Buffer.from(sealed, 'base64');
  const decipher = crypto.createDecipheriv('aes-256-gcm', masterKey(), data.subarray(0, 12)).setAAD(Buffer.from(userId));
  decipher.setAuthTag(data.subarray(12, 28));
  return Buffer.concat([decipher.update(data.subarray(28)), decipher.final()]).toString('utf8');
}
