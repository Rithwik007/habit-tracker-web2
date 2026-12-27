// The moods feature was removed. The model stays so that old data is still
// deleted along with an account.
import mongoose from 'mongoose';

const MoodSchema = new mongoose.Schema({
  userId: { type: String, required: true },
  date: { type: String, required: true },
  score: { type: Number, min: 1, max: 5, required: true },
  updatedAt: { type: Date, default: Date.now }
}, { autoIndex: false });

MoodSchema.index({ userId: 1, date: 1 }, { unique: true, name: 'one_per_day' });

export default mongoose.models.Mood || mongoose.model('Mood', MoodSchema);
