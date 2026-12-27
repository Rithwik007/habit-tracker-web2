// The one-off goals feature was removed. The model stays so that old data is still
// deleted along with an account.
import mongoose from 'mongoose';

const GoalSchema = new mongoose.Schema({
  userId: { type: String, required: true },
  text: { type: String, required: true },
  time: { type: String, default: '' }, // HH:MM, optional
  date: { type: String, required: true }, // YYYY-MM-DD
  nagTime: { type: Number, default: 0 }, // minutes, 0 = off
  lastReminderSentAt: { type: String, default: '' },
  lastNaggedAt: { type: Date, default: null },
  completed: { type: Boolean, default: false },
  createdAt: { type: Date, default: Date.now }
}, { autoIndex: false });

GoalSchema.index({ userId: 1, date: 1, completed: 1 });
GoalSchema.index({ date: 1, completed: 1 });

export default mongoose.models.Goal || mongoose.model('Goal', GoalSchema);
