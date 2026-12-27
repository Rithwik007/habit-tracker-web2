/**
 * Cleans up old data, then builds the unique indexes that keep it clean.
 *
 *   npm run db:migrate              show what would change (writes nothing)
 *   npm run db:migrate -- --apply   do it
 *
 * Safe to run more than once. Back up the database before using --apply.
 */
import { pathToFileURL } from 'node:url';
import mongoose from 'mongoose';
import { config } from '../config.js';
import { ensureIndexes } from '../db.js';
import { indexCheckins, isValidDay, localDay, normalizeRule } from '../../shared/habitLogic.js';

export async function migrate({ apply = false, log = console.log } = {}) {
  const db = mongoose.connection.db;
  const c = Object.fromEntries(['users', 'habits', 'habitprofiles', 'moods', 'notes'].map(n => [n, db.collection(n)]));
  const report = {};
  const change = async (what, fn) => {
    report[what] = (report[what] || 0) + 1;
    if (apply) await fn();
  };

  // 1. Habits: string frequencies, duplicate or impossible check-in dates
  const lastPossibleDay = localDay(Date.now(), 'Pacific/Kiritimati');
  for await (const h of c.habits.find({}, { projection: { frequency: 1, activeDays: 1, completions: 1 } })) {
    if (typeof h.frequency === 'string') {
      const frequency = normalizeRule({ type: h.frequency, days: h.frequency === 'specific_days' ? h.activeDays || [0, 1, 2, 3, 4, 5, 6] : [] });
      await change('habits with an old-style schedule', () => c.habits.updateOne({ _id: h._id }, { $set: { frequency }, $unset: { activeDays: 1 } }));
    }
    const completions = h.completions || [];
    const clean = [...indexCheckins(h).values()].filter(x => isValidDay(x.date) && x.date <= lastPossibleDay);
    if (clean.length !== completions.length) {
      log(`  habit ${h._id}: ${completions.length} check-ins -> ${clean.length}`);
      await change('habits with duplicate or invalid check-ins', () => c.habits.updateOne({ _id: h._id }, { $set: { completions: clean } }));
    }
  }

  // 2. One default profile per user: keep the active one (or the oldest) and move habits to it
  const extras = await c.habitprofiles.aggregate([
    { $match: { isDefault: true } }, { $sort: { createdAt: 1 } },
    { $group: { _id: '$userId', ids: { $push: '$_id' } } }, { $match: { 'ids.1': { $exists: true } } }
  ]).toArray();
  for (const { _id: userId, ids } of extras) {
    const user = await c.users.findOne({ firebaseId: userId });
    const keep = ids.find(id => id.equals(user?.activeProfileId)) || ids[0];
    const drop = ids.filter(id => !id.equals(keep));
    await change('users with several default profiles', async () => {
      await c.habits.updateMany({ profileId: { $in: drop } }, { $set: { profileId: keep } });
      if (user?.profileHistory) {
        const profileHistory = user.profileHistory.map(h => (drop.some(d => d.equals(h.profileId)) ? { ...h, profileId: keep } : h));
        await c.users.updateOne({ _id: user._id }, { $set: { profileHistory } });
      }
      await c.habitprofiles.deleteMany({ _id: { $in: drop } });
    });
  }

  // 3. Habits that were never attached to a profile
  for (const userId of await c.habits.distinct('userId', { profileId: { $exists: false } })) {
    const profile = await c.habitprofiles.findOne({ userId, isDefault: true });
    if (profile) await change('users with habits missing a profile', () => c.habits.updateMany({ userId, profileId: { $exists: false } }, { $set: { profileId: profile._id } }));
  }

  // 4. One mood and one note per day: keep the latest. Differing note texts are joined, never dropped
  for (const name of ['moods', 'notes']) {
    const groups = await c[name].aggregate([
      { $sort: { updatedAt: 1 } },
      { $group: { _id: { u: '$userId', d: '$date' }, docs: { $push: '$$ROOT' } } }, { $match: { 'docs.1': { $exists: true } } }
    ]).toArray();
    for (const { docs } of groups) {
      const keep = docs.at(-1);
      await change(`duplicate ${name}`, async () => {
        if (name === 'notes') {
          const content = [...new Set(docs.map(d => d.content).filter(Boolean))].join('\n\n');
          await c.notes.updateOne({ _id: keep._id }, { $set: { content } });
        }
        await c[name].deleteMany({ _id: { $in: docs.slice(0, -1).map(d => d._id) } });
      });
    }
  }

  // 5. Replace the old non-unique indexes with unique ones
  for (const name of ['moods', 'notes']) {
    const old = (await c[name].indexes().catch(() => [])).find(i => i.name === 'userId_1_date_1' && !i.unique);
    if (old) await change('old non-unique indexes', () => c[name].dropIndex(old.name));
  }
  if (apply) report.modelsWithIndexErrors = await ensureIndexes();
  return report;
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const apply = process.argv.includes('--apply');
  await mongoose.connect(config.mongoUri, { autoIndex: false });
  console.log(apply ? 'Applying changes...' : 'Dry run: nothing will be written.');
  const report = await migrate({ apply });
  console.log(Object.keys(report).length ? report : 'Nothing to change.');
  if (!apply) console.log('To apply: back up the database, then run  npm run db:migrate -- --apply');
  await mongoose.disconnect();
}
