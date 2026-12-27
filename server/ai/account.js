import AiSettings from '../models/AiSettings.js';
import { AiError, connect, PROVIDERS } from './providers.js';
import { aiAvailable, open, seal } from './crypto.js';
import { z } from 'zod';

export const requireAvailable = () => {
  if (!aiAvailable()) throw new AiError('unavailable', 'AI features are not switched on for this server yet.');
};

/** What the browser may know. The key itself is never included. */
export const publicSettings = (s, day) => s && {
  provider: s.provider, providerName: PROVIDERS[s.provider]?.name, model: s.model, keyHint: s.keyHint,
  autonomy: s.autonomy, weeklyReview: s.weeklyReview, dailyLimit: s.dailyLimit,
  usedToday: s.usageDay === day ? s.usageCount : 0, problem: s.problem
};

/** Counts one billed request, or refuses once the user's own daily limit is reached. */
async function spend(userId, day) {
  const same = await AiSettings.updateOne({ userId, usageDay: day, $expr: { $lt: ['$usageCount', '$dailyLimit'] } }, { $inc: { usageCount: 1 } });
  if (same.modifiedCount) return;
  const first = await AiSettings.updateOne({ userId, usageDay: { $ne: day } }, { $set: { usageDay: day, usageCount: 1 } });
  if (!first.modifiedCount) throw new AiError('limit', 'You have reached your daily AI limit. It resets tomorrow, or you can raise it in the AI settings.');
}

const busy = new Set();

/** Runs fn with the user's AI, one job at a time, and remembers key problems. */
export async function withAi(userId, day, fn) {
  requireAvailable();
  const settings = await AiSettings.findOne({ userId }).lean();
  if (!settings) throw new AiError('off', 'Connect an AI provider first.');
  if (busy.has(userId)) throw new AiError('busy', 'The AI is still working on your last request.');
  busy.add(userId);
  try {
    let apiKey;
    try {
      apiKey = open(settings.sealedKey, userId);
    } catch {
      throw new AiError('key', 'Your saved key can no longer be read. Please connect again.');
    }
    const ai = connect({ provider: settings.provider, apiKey, model: settings.model, beforeRequest: () => spend(userId, day) });
    const result = await fn(ai, settings);
    if (settings.problem) await AiSettings.updateOne({ userId }, { $set: { problem: '' } });
    return result;
  } catch (err) {
    if (['key', 'credit', 'model'].includes(err.code)) await AiSettings.updateOne({ userId }, { $set: { problem: err.message } });
    throw err;
  } finally {
    busy.delete(userId);
  }
}

/** Saves a connection only after a real request with that key and model has worked. */
export async function saveConnection(userId, { provider, key, model }) {
  requireAvailable();
  const ai = connect({ provider, apiKey: key, model });
  const reply = await ai.ask({ system: 'You are checking a connection.', user: 'Set ok to true.', schema: z.object({ ok: z.boolean() }) });
  if (typeof reply.ok !== 'boolean') throw new AiError('model', 'This model cannot give structured answers. Pick another one.');
  return AiSettings.findOneAndUpdate({ userId }, {
    $set: { provider, model, sealedKey: seal(key, userId), keyHint: key.slice(-4), consentAt: new Date(), problem: '' }
  }, { returnDocument: 'after', upsert: true, setDefaultsOnInsert: true }).lean();
}
