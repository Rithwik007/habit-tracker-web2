import express from 'express';
import User from '../models/User.js';
import Habit from '../models/Habit.js';
import { requireOwnId } from '../middleware/auth.js';
import { HttpError } from '../middleware/errors.js';
import { deleteAccountData, syncAccount } from '../services/accounts.js';
import * as schema from '../validation.js';

const router = express.Router();
router.param('firebaseId', requireOwnId);

const MAX_DEVICES = 10;

/** Push endpoints and keys are secrets; the browser never needs them back. */
function publicUser(user) {
  const { pushSubscription, pushSubscriptions, notifPrefs, __v, ...rest } = user.toObject ? user.toObject() : user; // eslint-disable-line no-unused-vars
  return rest;
}

async function update(uid, change) {
  const user = await User.findOneAndUpdate({ firebaseId: uid }, change, { returnDocument: 'after', runValidators: true });
  if (!user) throw new HttpError(404, 'Account not found');
  return user;
}

router.get('/:firebaseId', async (req, res) => {
  const [user, habitCount] = await Promise.all([
    User.findOne({ firebaseId: req.user.uid }),
    Habit.countDocuments({ userId: req.user.uid })
  ]);
  res.json(user ? { ...publicUser(user), habitCount } : { onboardingCompleted: false, habitCount });
});

// Called on every sign-in: creates the account the first time, then returns it
router.post('/profile', async (req, res) => {
  res.json(publicUser(await syncAccount(req.user, schema.userUpdate.parse(req.body ?? {}))));
});

router.patch('/:firebaseId/theme', async (req, res) => {
  const { theme } = schema.themeUpdate.parse(req.body);
  await update(req.user.uid, { $set: { theme } });
  res.json({ theme });
});

router.post('/:firebaseId/push-subscription', async (req, res) => {
  const { subscription } = schema.pushSubscription.parse(req.body);
  await update(req.user.uid, { $pull: { pushSubscriptions: { endpoint: subscription.endpoint } } });
  await update(req.user.uid, {
    $push: { pushSubscriptions: { $each: [subscription], $slice: -MAX_DEVICES } },
    $unset: { pushSubscription: 1 }
  });
  res.json({ ok: true });
});

router.patch('/:firebaseId/systemReminders', async (req, res) => {
  const { water } = schema.systemReminders.parse(req.body).systemReminders;
  const user = await update(req.user.uid, {
    $set: { 'systemReminders.water.enabled': water.enabled, 'systemReminders.water.interval': water.interval }
  });
  res.json({ systemReminders: user.systemReminders });
});

router.delete('/:firebaseId', async (req, res) => {
  await deleteAccountData(req.user.uid);
  res.json({ ok: true });
});

export default router;
