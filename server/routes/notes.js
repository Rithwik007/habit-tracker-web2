import express from 'express';
import Note from '../models/Note.js';
import { requireOwnId } from '../middleware/auth.js';
import { retryOnDuplicate } from '../services/accounts.js';
import * as schema from '../validation.js';

const router = express.Router();
router.param('userId', requireOwnId);

router.get('/:userId', async (req, res) => {
  res.json(await Note.find({ userId: req.user.uid }).sort({ date: -1 }).lean());
});

router.get('/:userId/:date', async (req, res) => {
  res.json(await Note.findOne({ userId: req.user.uid, date: req.params.date }).lean() || { content: '' });
});

router.post('/', async (req, res) => {
  const { date, content } = schema.noteSave.parse(req.body);
  res.json(await retryOnDuplicate(() => Note.findOneAndUpdate(
    { userId: req.user.uid, date }, { $set: { content, updatedAt: new Date() } }, { returnDocument: 'after', upsert: true }
  )));
});

router.delete('/:userId/:date', async (req, res) => {
  await Note.deleteOne({ userId: req.user.uid, date: req.params.date });
  res.json({ ok: true });
});

export default router;
