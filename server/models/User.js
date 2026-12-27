import mongoose from 'mongoose';

const UserSchema = new mongoose.Schema({
  firebaseId: { type: String, required: true },
  email: { type: String, required: true }, // copied from the signed token, never from the client
  display_name: { type: String },
  photoURL: { type: String },
  timezone: { type: String, default: '' }, // IANA name, sent by the browser
  theme: { type: String, default: 'mastery' },
  pushSubscriptions: { type: [mongoose.Schema.Types.Mixed], default: [] }, // one per device
  pushSubscription: { type: mongoose.Schema.Types.Mixed }, // legacy single device, still honoured
  onboardingCompleted: { type: Boolean, default: false },
  activeProfileId: { type: mongoose.Schema.Types.ObjectId, ref: 'HabitProfile', default: null },
  profileHistory: [{
    _id: false,
    profileId: { type: mongoose.Schema.Types.ObjectId, ref: 'HabitProfile' },
    activatedAt: { type: String }, // YYYY-MM-DD
    deactivatedAt: { type: String, default: null } // null = currently active
  }],
  createdAt: { type: Date, default: Date.now }
}, { autoIndex: false });

UserSchema.index({ firebaseId: 1 }, { unique: true });
UserSchema.index({ activeProfileId: 1 });

export default mongoose.models.User || mongoose.model('User', UserSchema);
