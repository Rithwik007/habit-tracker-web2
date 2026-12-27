import mongoose from 'mongoose';

const AiReviewSchema = new mongoose.Schema({
  userId: { type: String, required: true },
  day: { type: String, required: true }, // the user's local day it was written
  done: Number,
  expected: Number,
  headline: String,
  text: String,
  suggestion: { type: mongoose.Schema.Types.Mixed, default: null }, // { habitId, name, why, action }
  createdAt: { type: Date, default: Date.now }
}, { autoIndex: false });

AiReviewSchema.index({ userId: 1, day: 1 }, { unique: true });

export default mongoose.models.AiReview || mongoose.model('AiReview', AiReviewSchema);
