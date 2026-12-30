import User from './models/User.js';
import Habit from './models/Habit.js';
import HabitProfile from './models/HabitProfile.js';
import Task from './models/Task.js';
import Mood from './models/Mood.js';
import Note from './models/Note.js';
import AiSettings from './models/AiSettings.js';
import AiReview from './models/AiReview.js';

export const models = [User, Habit, HabitProfile, Task, Mood, Note, AiSettings, AiReview];

/** Adds missing indexes and never drops any. Returns the names of models that failed. */
export async function ensureIndexes() {
  const failed = [];
  for (const Model of models) {
    try {
      await Model.createIndexes();
    } catch (err) {
      failed.push(Model.modelName);
      console.error(`[db] Indexes for ${Model.modelName} not created (${err.codeName || err.message}). Run: npm run db:migrate`);
    }
  }
  return failed;
}
