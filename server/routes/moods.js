import express from 'express';
import Mood from '../models/Mood.js';
import { requireOwnId } from '../middleware/auth.js';
import { retryOnDuplicate } from '../services/accounts.js';
import * as schema from '../validation.js';

const router = express.Router();
router.param('userId', requireOwnId);

router.get('/:userId/:date', async (req, res) => {
  res.json(await Mood.findOne({ userId: req.user.uid, date: req.params.date }).lean() || { score: null });
});

router.post('/', async (req, res) => {
  const { date, score } = schema.moodSave.parse(req.body);
  res.json(await retryOnDuplicate(() => Mood.findOneAndUpdate(
    { userId: req.user.uid, date }, { $set: { score, updatedAt: new Date() } }, { returnDocument: 'after', upsert: true }
  )));
});

export default router;
