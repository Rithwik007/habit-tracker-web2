import express from 'express';
import { ipKeyGenerator, rateLimit } from 'express-rate-limit';
import { z } from 'zod';
import AiSettings from '../models/AiSettings.js';
import AiReview from '../models/AiReview.js';
import User from '../models/User.js';
import { AiError, connect, PROVIDERS } from '../ai/providers.js';
import { changeModel, listSavedModels, publicSettings, requireAvailable, saveConnection, withAi } from '../ai/account.js';
import { aiAvailable } from '../ai/crypto.js';
import { loadHabits } from '../ai/facts.js';
import { planHabits, rescueHabit, simplifyList } from '../ai/features.js';
import { runAssistant } from '../ai/assistant.js';
import { createReview } from '../jobs/weeklyReviews.js';
import { timezoneOf } from '../services/accounts.js';
import { localDay } from '../../shared/habitLogic.js';

const provider = z.enum(Object.keys(PROVIDERS));
const key = z.string().trim().min(10, 'is too short').max(400).regex(/^[\x21-\x7e]+$/, 'has characters that keys never contain');
const model = z.string().trim().min(1, 'is required').max(200);
const schemas = {
  models: z.object({ provider, key }),
  connect: z.object({ provider, key, model, consent: z.literal(true, 'is needed before your data can be sent') }),
  model: z.object({ model }),
  settings: z.object({ autonomy: z.enum(['auto', 'ask']), weeklyReview: z.boolean(), dailyLimit: z.number().int().min(5).max(500) }).partial(),
  plan: z.object({ goal: z.string().trim().min(3, 'Tell me a little more').max(1000) }),
  rescue: z.object({ habitId: z.string().regex(/^[0-9a-f]{24}$/i) }),
  chat: z.object({
    messages: z.array(z.object({ role: z.enum(['user', 'assistant']), text: z.string().trim().min(1).max(2000) })).min(1).max(20)
      .refine(m => m[0].role === 'user' && m.at(-1).role === 'user', 'must start and end with the user')
  })
};

const router = express.Router();

export const aiRateLimit = (limit) => rateLimit({
  windowMs: 60_000, limit, standardHeaders: true, legacyHeaders: false,
  keyGenerator: (req) => req.user?.uid || ipKeyGenerator(req.ip),
  message: { message: 'Too many AI requests. Please wait a minute.' }
});

const todayFor = async (userId) => localDay(Date.now(), timezoneOf(await User.findOne({ firebaseId: userId }, 'timezone').lean()));

router.get('/', async (req, res) => {
  const [settings, day] = await Promise.all([AiSettings.findOne({ userId: req.user.uid }).lean(), todayFor(req.user.uid)]);
  res.json({
    available: aiAvailable(),
    providers: Object.entries(PROVIDERS).map(([id, { name, keyUrl }]) => ({ id, name, keyUrl })),
    connected: aiAvailable() ? publicSettings(settings, day) ?? null : null
  });
});

// The key is used once here to list models and is not stored
router.post('/models', async (req, res) => {
  requireAvailable();
  const { provider: p, key: apiKey } = schemas.models.parse(req.body);
  res.json(await connect({ provider: p, apiKey }).listModels());
});

router.get('/models', async (req, res) => {
  res.json(await listSavedModels(req.user.uid));
});
router.put('/model', async (req, res) => {
  const saved = await changeModel(req.user.uid, schemas.model.parse(req.body).model);
  res.json(publicSettings(saved, await todayFor(req.user.uid)));
});

router.put('/', async (req, res) => {
  const saved = await saveConnection(req.user.uid, schemas.connect.parse(req.body));
  res.json(publicSettings(saved, await todayFor(req.user.uid)));
});

router.patch('/', async (req, res) => {
  const saved = await AiSettings.findOneAndUpdate({ userId: req.user.uid }, { $set: schemas.settings.parse(req.body) }, { returnDocument: 'after' }).lean();
  if (!saved) throw new AiError('off', 'Connect an AI provider first.');
  res.json(publicSettings(saved, await todayFor(req.user.uid)));
});

router.delete('/', async (req, res) => {
  await AiSettings.deleteOne({ userId: req.user.uid });
  res.json({ ok: true });
});

const feature = (schema, fn) => async (req, res) => {
  const input = schema ? schema.parse(req.body ?? {}) : undefined;
  const userId = req.user.uid;
  const data = await loadHabits(userId);
  res.json(await withAi(userId, data.ctx.today, async (ai, settings) => fn({ ai, settings, userId, data, input })));
};

router.post('/plan', feature(schemas.plan, ({ ai, data, input }) => planHabits(ai, data, input.goal)));
router.post('/simplify', feature(null, ({ ai, data }) => simplifyList(ai, data)));
router.post('/rescue', feature(schemas.rescue, ({ ai, data, input }) => rescueHabit(ai, data, input.habitId)));
router.post('/chat', feature(schemas.chat, ({ ai, settings, userId, input }) => runAssistant(ai, {
  userId, messages: input.messages, autonomy: settings.autonomy, reload: () => loadHabits(userId)
})));

router.get('/reviews', async (req, res) => {
  res.json(await AiReview.find({ userId: req.user.uid }).sort({ day: -1 }).limit(12).lean());
});
router.post('/reviews', async (req, res) => {
  const review = await createReview(req.user.uid);
  if (!review) throw new AiError('answer', 'There is nothing to review yet. Check a few things off first.');
  res.json(review);
});

export default router;
