import mongoose from 'mongoose';

const FrequencySchema = new mongoose.Schema({
  type: { type: String, enum: ['daily', 'specific_days', 'times_per_week', 'every_n_days'], default: 'daily' },
  days: { type: [Number], default: [] },
  timesPerWeek: { type: Number, default: 1 },
  everyNDays: { type: Number, default: 2 }
}, { _id: false });

const HabitSchema = new mongoose.Schema({
  userId: { type: String, required: true }, // Firebase UID
  profileId: { type: mongoose.Schema.Types.ObjectId, ref: 'HabitProfile' },
  name: { type: String, required: true },
  icon: { type: String, default: '⭐' },
  color: { type: String, default: '#6366F1' },
  position: { type: Number, default: Date.now }, // new habits sort last

  // The current rule, plus past rules so editing a schedule never rewrites history.
  frequency: { type: FrequencySchema, default: () => ({}) },
  ruleHistory: [{ _id: false, effectiveFrom: String, frequency: FrequencySchema }],

  tracksValue: { type: Boolean, default: false },
  valueUnit: { type: String, default: '' },
  valueTarget: { type: Number, default: null },
  linkedToPlan: { type: Boolean }, // ticked by writing the day's plan; unset = decided by its name

  // One entry per day. Only services/checkins.js writes this, atomically.
  completions: [{
    _id: false,
    date: { type: String, required: true }, // the user's local day
    value: { type: Number, default: null },
    status: { type: String, enum: ['completed', 'skipped', 'partial'], default: 'completed' }
  }],

  reminderEnabled: { type: Boolean, default: false },
  reminderTime: { type: String, default: '08:00' },
  reminderMessage: { type: String, default: '' },
  naggingInterval: { type: Number, default: 0 }, // minutes, 0 = off
  lastReminderSentAt: { type: String, default: '' }, // local day of the last reminder
  lastNaggedAt: { type: Date, default: null },

  archivedAt: { type: Date, default: null }, // paused since
  pauses: [{ _id: false, from: String, to: String }], // finished pauses, inclusive days
  createdAt: { type: Date, default: Date.now }
}, { autoIndex: false });

HabitSchema.index({ userId: 1, profileId: 1 });
HabitSchema.index({ reminderEnabled: 1 }, { partialFilterExpression: { reminderEnabled: true } });

export default mongoose.models.Habit || mongoose.model('Habit', HabitSchema);
