import User from '../models/User.js';
import Habit from '../models/Habit.js';
import Task from '../models/Task.js';
import Note from '../models/Note.js';
import Mood from '../models/Mood.js';
import HabitProfile from '../models/HabitProfile.js';
import AiSettings from '../models/AiSettings.js';
import AiReview from '../models/AiReview.js';
import { DEFAULT_TIMEZONE, localDay } from '../../shared/habitLogic.js';

export const timezoneOf = (user) => user?.timezone || DEFAULT_TIMEZONE;

/** Upserts race on their unique index; the loser just retries and finds the row. */
export async function retryOnDuplicate(fn) {
  try {
    return await fn();
  } catch (err) {
    if (err.code !== 11000) throw err;
    return fn();
  }
}

/** Creates the user on first sign-in, otherwise applies the changed fields. */
export async function syncAccount({ uid, email }, fields) {
  let user = await retryOnDuplicate(() => User.findOneAndUpdate(
    { firebaseId: uid }, { $set: { ...fields, email } }, { returnDocument: 'after', upsert: true, setDefaultsOnInsert: true }
  ));
  if (!user.activeProfileId) {
    const profile = await retryOnDuplicate(() => HabitProfile.findOneAndUpdate(
      { userId: uid, isDefault: true },
      { $setOnInsert: { name: 'Default' } },
      { returnDocument: 'after', upsert: true, setDefaultsOnInsert: true }
    ));
    const activatedAt = localDay(user.createdAt || Date.now(), timezoneOf(user));
    // Matching on "no active profile" means only one concurrent request can win.
    await User.updateOne(
      { firebaseId: uid, activeProfileId: null },
      { $set: { activeProfileId: profile._id }, $push: { profileHistory: { profileId: profile._id, activatedAt, deactivatedAt: null } } }
    );
    user = await User.findOne({ firebaseId: uid });
  }
  return user;
}

/** Makes a profile active, closing the previous history entry in the same write. */
export async function switchProfile(userId, profileId, day) {
  await User.updateOne(
    { firebaseId: userId, activeProfileId: { $ne: profileId } },
    [{
      $set: {
        activeProfileId: profileId,
        profileHistory: {
          $concatArrays: [
            {
              $map: {
                input: { $ifNull: ['$profileHistory', []] },
                in: { $cond: [{ $eq: [{ $ifNull: ['$$this.deactivatedAt', null] }, null] }, { $mergeObjects: ['$$this', { deactivatedAt: day }] }, '$$this'] }
              }
            },
            [{ profileId, activatedAt: day, deactivatedAt: null }]
          ]
        }
      }
    }],
    { updatePipeline: true }
  );
  return User.findOne({ firebaseId: userId });
}

/** The user goes last, so an interrupted delete can simply be repeated. */
export async function deleteAccountData(userId) {
  await Promise.all([Habit, Task, Note, Mood, HabitProfile, AiSettings, AiReview].map(Model => Model.deleteMany({ userId })));
  await User.deleteOne({ firebaseId: userId });
}
