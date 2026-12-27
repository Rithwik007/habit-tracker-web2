import { z } from 'zod';
import { isValidDay, isValidTimeZone, localDay } from '../shared/habitLogic.js';

// Unknown keys are dropped by z.object, so clients can only set what is listed.

const objectId = z.string().regex(/^[0-9a-f]{24}$/i, 'invalid id');
const day = z.string().refine(isValidDay, 'must be a real date (YYYY-MM-DD)');
const optionalDay = day.or(z.literal('')).nullish().transform(v => v || null);
const time = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'must be a time (HH:MM)');
const minutes = z.number().int().min(0).max(1440);

// Nobody on Earth is ahead of UTC+14, so later days are in the future for everyone.
const pastOrToday = day.refine(d => d <= localDay(Date.now(), 'Pacific/Kiritimati'), 'cannot be in the future');

const frequency = z.object({
  type: z.enum(['daily', 'specific_days', 'times_per_week', 'every_n_days']),
  days: z.array(z.number().int().min(0).max(6)).max(7).default([]).transform(d => [...new Set(d)].sort()),
  timesPerWeek: z.number().int().min(1).max(7).default(1),
  everyNDays: z.number().int().min(2).max(90).default(2)
}).refine(f => f.type !== 'specific_days' || f.days.length > 0, 'pick at least one day');

const habitFields = {
  name: z.string().trim().min(1, 'is required').max(100),
  icon: z.string().max(16),
  color: z.string().regex(/^#[0-9a-f]{6}$/i),
  frequency,
  tracksValue: z.boolean(),
  valueUnit: z.string().trim().max(20),
  valueTarget: z.number().finite().min(0).max(1e9).nullable()
};

export const habitCreate = z.object({ _id: objectId.optional(), ...habitFields }).partial().required({ name: true });
export const habitUpdate = z.object({
  ...habitFields,
  archived: z.boolean(),
  reminderEnabled: z.boolean(),
  reminderTime: time,
  reminderMessage: z.string().trim().max(200),
  naggingInterval: minutes.refine(n => n === 0 || n >= 5, 'must be at least 5 minutes')
}).partial();
export const habitOrder = z.object({ ids: z.array(objectId).min(1).max(500) });

export const checkin = z.object({
  date: pastOrToday,
  completed: z.boolean().optional(),
  status: z.enum(['completed', 'skipped', 'partial']).optional(),
  value: z.number().finite().min(0).max(1e9).nullish()
});

export const goalCreate = z.object({
  _id: objectId.optional(),
  text: z.string().trim().min(1, 'is required').max(300),
  date: day,
  time: time.or(z.literal('')).default(''),
  nagTime: minutes.default(0)
});
export const goalToggle = z.object({ completed: z.boolean().optional() });

export const noteSave = z.object({ date: day, content: z.string().max(20_000) });
export const moodSave = z.object({ date: pastOrToday, score: z.number().int().min(1).max(5) });

const profileFields = {
  name: z.string().trim().min(1, 'is required').max(60),
  startDate: optionalDay,
  endDate: optionalDay,
  autoRevertToDefault: z.boolean()
};
export const profileCreate = z.object({ _id: objectId.optional(), ...profileFields }).partial().required({ name: true });
export const profileUpdate = z.object(profileFields).partial();
export const seedHabits = z.object({
  habits: z.array(z.object({ name: habitFields.name, icon: habitFields.icon.optional(), color: habitFields.color.optional() })).min(1).max(50)
});

const photo = z.string().max(200_000, 'is too large')
  .refine(v => v === '' || /^https:\/\//.test(v) || /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(v), 'must be an image');
export const userUpdate = z.object({
  display_name: z.string().trim().max(80),
  photoURL: photo,
  onboardingCompleted: z.boolean(),
  timezone: z.string().refine(isValidTimeZone, 'unknown timezone')
}).partial();
export const themeUpdate = z.object({ theme: z.enum(['mastery', 'cyber', 'gold', 'toxic', 'oceanic']) });
export const systemReminders = z.object({
  systemReminders: z.object({ water: z.object({ enabled: z.boolean(), interval: z.number().int().min(15).max(1440) }) })
});

// The server POSTs to this URL, so only real browser push services are allowed.
const PUSH_HOSTS = [/(^|\.)googleapis\.com$/, /(^|\.)push\.services\.mozilla\.com$/, /(^|\.)notify\.windows\.com$/, /(^|\.)push\.apple\.com$/];
export const pushSubscription = z.object({
  subscription: z.object({
    endpoint: z.string().max(1000).refine(u => {
      try {
        const { protocol, hostname, port } = new URL(u);
        return protocol === 'https:' && !port && PUSH_HOSTS.some(h => h.test(hostname));
      } catch {
        return false;
      }
    }, 'is not a known push service'),
    keys: z.object({ p256dh: z.string().max(200), auth: z.string().max(100) })
  })
});
