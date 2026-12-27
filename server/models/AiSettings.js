import mongoose from 'mongoose';

/** One per user who has switched AI on. Deleted on disconnect and with the account. */
const AiSettingsSchema = new mongoose.Schema({
  userId: { type: String, required: true },
  provider: { type: String, required: true },
  model: { type: String, required: true },
  sealedKey: { type: String, required: true }, // encrypted; never leaves the server
  keyHint: { type: String, default: '' }, // last 4 characters, so people can tell keys apart
  consentAt: { type: Date, required: true },
  autonomy: { type: String, enum: ['auto', 'ask'], default: 'auto' },
  weeklyReview: { type: Boolean, default: true },
  dailyLimit: { type: Number, default: 50 },
  usageDay: { type: String, default: '' },
  usageCount: { type: Number, default: 0 },
  lastWeeklyDay: { type: String, default: '' },
  problem: { type: String, default: '' } // shown to the user until a request works again
}, { autoIndex: false });

AiSettingsSchema.index({ userId: 1 }, { unique: true });
AiSettingsSchema.index({ weeklyReview: 1 });

export default mongoose.models.AiSettings || mongoose.model('AiSettings', AiSettingsSchema);
