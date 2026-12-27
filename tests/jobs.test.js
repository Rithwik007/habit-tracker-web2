// @vitest-environment node
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import mongoose from 'mongoose';
import { startDb } from './setup-db.js';
import { ensureIndexes, models } from '../server/db.js';
import { runNotifications } from '../server/jobs/notifications.js';
import { migrate } from '../server/scripts/migrate.js';

const [User, Habit, HabitProfile, Goal, Mood, Note] = models;
let stop;
let sent;
const send = async (device, body) => { sent.push({ to: device.endpoint, ...JSON.parse(body) }); };
const at = (iso, fn = send) => runNotifications({ now: new Date(iso), send: fn });
const device = (n) => ({ endpoint: `https://fcm.googleapis.com/${n}` });

async function user(id, timezone, extra = {}) {
  const p = await HabitProfile.create({ userId: id, name: 'Default', isDefault: true });
  await User.create({ firebaseId: id, email: 'x', timezone, activeProfileId: p._id, pushSubscriptions: [device(id)], profileHistory: [{ profileId: p._id, activatedAt: '2026-01-01' }], ...extra });
  return p;
}
const habit = (userId, p, o = {}) => Habit.create({ userId, profileId: p._id, name: 'Gym', reminderEnabled: true, reminderTime: '08:00', createdAt: new Date('2026-12-01T12:00:00Z'), ...o });

beforeAll(async () => { stop = await startDb(); await ensureIndexes(); }, 60_000);
afterAll(() => stop?.());
beforeEach(async () => { sent = []; await Promise.all(models.map(m => m.deleteMany({}))); });

describe('reminders', () => {
  it("fire at 8 AM in each user's own timezone, once", async () => {
    await habit('la', await user('la', 'America/Los_Angeles'), { lastReminderSentAt: '2026-12-09' }); // it is still the 9th there
    await habit('in', await user('in', '')); // no timezone stored: old accounts stay on Indian time
    await at('2026-12-10T02:29:00Z');
    expect(sent).toHaveLength(0);
    await at('2026-12-10T02:30:00Z'); // 08:00 IST
    expect(sent.map(s => s.to)).toEqual([device('in').endpoint]);
    await at('2026-12-10T16:00:00Z'); // 08:00 PST
    await at('2026-12-10T16:01:00Z');
    expect(sent).toHaveLength(2);
  });
  it('skips done, skipped, unscheduled, archived and inactive-profile habits', async () => {
    const p = await user('u', 'UTC');
    const other = await HabitProfile.create({ userId: 'u', name: 'Trip' });
    await habit('u', p, { completions: [{ date: '2026-12-10', status: 'completed' }] });
    await habit('u', p, { completions: [{ date: '2026-12-10', status: 'skipped' }] });
    await habit('u', p, { frequency: { type: 'specific_days', days: [1] } }); // the 10th is a Thursday
    await habit('u', p, { frequency: { type: 'times_per_week', timesPerWeek: 1 }, completions: [{ date: '2026-12-08' }] });
    await habit('u', p, { archivedAt: new Date() });
    await habit('u', other);
    await at('2026-12-10T09:00:00Z');
    expect(sent).toHaveLength(0);
    await habit('u', p, { name: 'Due', completions: [{ date: '2026-12-10', status: 'partial', value: 1 }] });
    await at('2026-12-10T09:01:00Z');
    expect(sent.map(s => s.title)).toEqual(['Due']);
  });
  it('follow-ups wait the full interval', async () => {
    await habit('u', await user('u', 'UTC'), { naggingInterval: 30 });
    for (const t of ['08:00', '08:01', '08:29', '08:30', '08:31', '09:00']) await at(`2026-12-10T${t}:00Z`);
    expect(sent).toHaveLength(3);
  });
  it('retries after a delivery failure and forgets dead devices', async () => {
    await habit('u', await user('u', 'UTC'));
    expect(await at('2026-12-10T08:00:00Z', async () => { throw Object.assign(new Error('x'), { statusCode: 500 }); })).toEqual({ sent: 0, failed: 1 });
    await at('2026-12-10T08:01:00Z');
    expect(sent).toHaveLength(1);
    await at('2026-12-11T08:00:00Z', async () => { throw Object.assign(new Error('x'), { statusCode: 410 }); });
    expect((await User.findOne({ firebaseId: 'u' })).pushSubscriptions).toHaveLength(0);
  });
  it('water respects quiet hours and the interval', async () => {
    await user('u', 'UTC', { systemReminders: { water: { enabled: true, interval: 60 } } });
    for (const t of ['03:00', '08:00', '08:30', '09:00', '22:00']) await at(`2026-12-10T${t}:00Z`);
    expect(sent).toHaveLength(2);
  });
  it('goals fire even if the exact minute was missed', async () => {
    await user('u', 'UTC');
    await Goal.create({ userId: 'u', text: 'Ship it', date: '2026-12-10', time: '08:03' });
    await at('2026-12-10T08:00:00Z');
    await at('2026-12-10T08:10:00Z');
    await at('2026-12-10T08:20:00Z');
    expect(sent.map(s => s.body)).toEqual(['Ship it']);
  });
  it('stays cheap: 300 users, 8 habits each, one year of history', async () => {
    const completions = Array.from({ length: 365 }, (_, i) => ({ date: new Date(Date.UTC(2025, 11, 10 + i)).toISOString().slice(0, 10), value: 1, status: 'completed' }));
    const users = [];
    const habits = [];
    for (let i = 0; i < 300; i++) {
      const profileId = new mongoose.Types.ObjectId();
      users.push({ firebaseId: `c${i}`, email: 'x', activeProfileId: profileId, pushSubscriptions: [device(i)] });
      for (let k = 0; k < 8; k++) habits.push({ userId: `c${i}`, profileId, name: 'h', reminderEnabled: k === 0, reminderTime: '00:00', completions });
    }
    await User.collection.insertMany(users);
    await Habit.collection.insertMany(habits);
    const t = performance.now();
    const r = await at('2026-12-10T12:00:00Z');
    const ms = performance.now() - t;
    console.log(`job for 300 users / 2400 habits, 300 pushes: ${ms.toFixed(0)}ms`);
    expect(r.sent).toBe(300);
    expect(ms).toBeLessThan(5000);
  }, 40_000);
});

describe('scheduled profiles', () => {
  it('switch on, survive downtime, respect a manual change, and revert', async () => {
    const home = await user('u', 'UTC');
    const trip = await HabitProfile.create({ userId: 'u', name: 'Trip', startDate: '2026-12-10', endDate: '2026-12-14' });
    const active = async () => String((await User.findOne({ firebaseId: 'u' })).activeProfileId);
    await at('2026-12-09T23:00:00Z');
    expect(await active()).toBe(String(home._id));
    await at('2026-12-12T09:00:00Z'); // the server was down on the 10th and 11th
    expect(await active()).toBe(String(trip._id));
    const { switchProfile } = await import('../server/services/accounts.js');
    await switchProfile('u', home._id, '2026-12-12');
    await at('2026-12-12T09:01:00Z');
    expect(await active()).toBe(String(home._id));
    await switchProfile('u', trip._id, '2026-12-13');
    await at('2026-12-14T23:59:00Z');
    expect(await active()).toBe(String(trip._id));
    await at('2026-12-15T00:01:00Z');
    expect(await active()).toBe(String(home._id));
  });
});

describe('data migration', () => {
  it('dry run writes nothing; apply cleans up; a second run finds nothing', async () => {
    await mongoose.connection.db.dropDatabase();
    const db = mongoose.connection.db;
    const [a, b, hid] = [1, 2, 3].map(() => new mongoose.Types.ObjectId());
    await db.collection('moods').createIndex({ userId: 1, date: 1 });
    await db.collection('notes').createIndex({ userId: 1, date: 1 });
    await db.collection('users').insertOne({ firebaseId: 'u', email: 'x', activeProfileId: b, profileHistory: [{ profileId: a, activatedAt: '2026-01-01', deactivatedAt: null }] });
    await db.collection('habitprofiles').insertMany([{ _id: a, userId: 'u', name: 'D', isDefault: true, createdAt: 1 }, { _id: b, userId: 'u', name: 'D', isDefault: true, createdAt: 2 }]);
    await db.collection('habits').insertMany([
      { _id: hid, userId: 'u', profileId: a, name: 'x', frequency: 'daily', completions: [{ date: '2026-12-01', value: 1 }, { date: '2026-12-01', value: 2 }, { date: 'banana' }, { date: '2026-12-02' }] },
      { userId: 'u', name: 'orphan', frequency: { type: 'daily' }, completions: [] }]);
    await db.collection('moods').insertMany([{ userId: 'u', date: 'd', score: 1, updatedAt: 1 }, { userId: 'u', date: 'd', score: 5, updatedAt: 2 }]);
    await db.collection('notes').insertMany([{ userId: 'u', date: 'd', content: 'one', updatedAt: 1 }, { userId: 'u', date: 'd', content: 'two', updatedAt: 2 }]);
    const log = () => {};
    const dump = async () => JSON.stringify(await Promise.all(['users', 'habits', 'habitprofiles', 'moods', 'notes'].map(n => db.collection(n).find().toArray())));
    const before = await dump();
    expect(Object.keys(await migrate({ log })).length).toBe(7);
    expect(await dump()).toBe(before);

    expect((await migrate({ apply: true, log })).modelsWithIndexErrors).toEqual([]);
    const h = await Habit.findById(hid).lean();
    expect(h.completions.map(c => c.date)).toEqual(['2026-12-01', '2026-12-02']);
    expect(await Habit.countDocuments({ profileId: b })).toBe(2);
    expect((await Mood.find().lean()).map(m => m.score)).toEqual([5]);
    expect((await Note.find().lean())[0].content).toBe('one\n\ntwo');
    await expect(Mood.create({ userId: 'u', date: 'd', score: 3 })).rejects.toThrow(/E11000/);
    expect(await migrate({ log })).toEqual({});
  });
});
