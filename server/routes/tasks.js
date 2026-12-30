import express from 'express';
import Task from '../models/Task.js';
import { deleteTask, saveTask } from '../services/tasks.js';
import * as schema from '../validation.js';

const router = express.Router();
const KEEP = 3000; // years of plans

router.get('/', async (req, res) => {
  const newest = await Task.find({ userId: req.user.uid }, 'text date completed createdAt').sort({ date: -1, createdAt: -1 }).limit(KEEP).lean();
  res.json(newest.reverse());
});

router.put('/:id', async (req, res) => {
  res.json(await saveTask(req.user.uid, schema.taskId.parse(req.params.id), schema.taskSave.parse(req.body)));
});

router.delete('/:id', async (req, res) => {
  await deleteTask(req.user.uid, schema.taskId.parse(req.params.id));
  res.json({ ok: true });
});

export default router;
