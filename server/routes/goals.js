import express from 'express';
import Goal from '../models/Goal.js';
import { requireOwnId } from '../middleware/auth.js';
import { HttpError } from '../middleware/errors.js';
import * as schema from '../validation.js';

const router = express.Router();
router.param('userId', requireOwnId);

// Must stay above /:userId/:date, which would otherwise match it
router.get('/history/:userId', async (req, res) => {
  res.json(await Goal.find({ userId: req.user.uid }).sort({ date: -1, createdAt: -1 }).limit(200).lean());
});

router.get('/:userId/:date', async (req, res) => {
  res.json(await Goal.find({ userId: req.user.uid, date: req.params.date }).lean());
});

router.post('/', async (req, res) => {
  const data = schema.goalCreate.parse(req.body);
  if (data._id) {
    const existing = await Goal.findOne({ _id: data._id, userId: req.user.uid }).lean();
    if (existing) return res.json(existing);
  }
  res.status(201).json(await Goal.create({ ...data, userId: req.user.uid }));
});

router.put('/:id/toggle', async (req, res) => {
  const { completed } = schema.goalToggle.parse(req.body ?? {});
  const goal = await Goal.findOne({ _id: req.params.id, userId: req.user.uid });
  if (!goal) throw new HttpError(404, 'Goal not found');
  goal.completed = completed ?? !goal.completed; // current clients always send the wanted state
  res.json(await goal.save());
});

router.delete('/:id', async (req, res) => {
  await Goal.deleteOne({ _id: req.params.id, userId: req.user.uid });
  res.json({ ok: true });
});

export default router;
