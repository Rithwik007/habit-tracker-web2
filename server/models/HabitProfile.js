import mongoose from 'mongoose';

const HabitProfileSchema = new mongoose.Schema({
  userId: { type: String, required: true },
  name: { type: String, required: true },
  isDefault: { type: Boolean, default: false },
  startDate: { type: String, default: null }, // YYYY-MM-DD, optional
  endDate: { type: String, default: null },
  autoRevertToDefault: { type: Boolean, default: true },
  createdAt: { type: Date, default: Date.now }
}, { autoIndex: false });

HabitProfileSchema.index({ userId: 1, isDefault: 1 }, { unique: true, partialFilterExpression: { isDefault: true }, name: 'one_default_per_user' });
HabitProfileSchema.index({ userId: 1, startDate: 1 });
HabitProfileSchema.index({ startDate: 1 });
HabitProfileSchema.index({ endDate: 1 });

export default mongoose.models.HabitProfile || mongoose.model('HabitProfile', HabitProfileSchema);
