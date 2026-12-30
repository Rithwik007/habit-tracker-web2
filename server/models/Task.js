import mongoose from 'mongoose';

/** A to-do for one day. Kept in "goals", where an earlier version of this feature stored them. */
const TaskSchema = new mongoose.Schema({
  userId: { type: String, required: true },
  text: { type: String, required: true },
  date: { type: String, required: true }, // YYYY-MM-DD
  completed: { type: Boolean, default: false },
  createdAt: { type: Date, default: Date.now }
}, { autoIndex: false, collection: 'goals' });

TaskSchema.index({ userId: 1, date: 1, completed: 1 });

export default mongoose.models.Task || mongoose.model('Task', TaskSchema);
