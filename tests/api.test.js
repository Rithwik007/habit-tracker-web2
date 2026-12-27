// @vitest-environment node
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import request from 'supertest';
import mongoose from 'mongoose';
import { startDb } from './setup-db.js';
import { createApp } from '../server/app.js';
import { ensureIndexes, models } from '../server/db.js';
import { addDays, localDay } from '../shared/habitLogic.js';

let stop;
let app;
const verifyToken = async (t) => {
  if (t === 'bad') throw new Error('bad token');
  return { user_id: t, email: t === 'admin' ? 'rithwikracharla@gmail.com' : `${t}@example.com`, email_verified: t !== 'unverified' };
};
const as = (uid) => {
  const call = (m) => (url, body) => {
    const r = request(app)[m]('/api' + url).set('Authorization', `Bearer ${uid}`);
    return body === undefined ? r : r.send(body);
  };
  return { get: call('get'), post: call('post'), put: call('put'), patch: call('patch'), del: call('delete') };
};
const today = localDay(Date.now(), 'UTC');
const join = (uid) => as(uid).post('/users/profile', { timezone: 'America/New_York' }).expect(200);
const makeHabit = async (uid, o = {}) => (await as(uid).post('/habits', { name: 'Gym', ...o }).expect(201)).body;
const stored = async (uid, id) => (await as(uid).get(`/habits/all/${uid}`)).body.find(h => h._id === id);

beforeAll(async () => {
  stop = await startDb();
  expect(await ensureIndexes()).toEqual([]);
  app = createApp({ verifyToken, runJob: async () => ({ sent: 0 }), requestsPerMinute: 1e6 });
}, 60_000);
afterAll(() => stop?.());
beforeEach(async () => {
  await Promise.all(models.map(m => m.deleteMany({})));
  await join('alice');
  await join('mallory');
});

describe('authorization', () => {
  const routes = [
    ['get', '/habits/alice'], ['get', '/habits/all/alice'], ['get', '/users/alice'], ['delete', '/users/alice'],
    ['patch', '/users/alice/theme', { theme: 'gold' }],
    ['patch', '/users/alice/systemReminders', { systemReminders: { water: { enabled: true, interval: 60 } } }],
    ['post', '/users/alice/push-subscription', { subscription: { endpoint: 'https://fcm.googleapis.com/x', keys: { p256dh: 'a', auth: 'b' } } }],
    ['get', '/notes/alice'], ['get', `/notes/alice/${today}`], ['delete', `/notes/alice/${today}`],
    ['get', `/moods/alice/${today}`], ['get', `/goals/alice/${today}`], ['get', '/goals/history/alice']
  ];
  it.each(routes)('%s %s is forbidden to another user', async (m, url, body) => {
    await request(app)[m]('/api' + url).set('Authorization', 'Bearer mallory').send(body).expect(403);
  });
  it('covers every route that takes a user id', async () => {
    const { readdirSync, readFileSync } = await import('node:fs');
    const count = readdirSync('server/routes').flatMap(f => readFileSync(`server/routes/${f}`, 'utf8').match(/^router\.\w+\('[^']*:(userId|firebaseId)/gm) || []).length;
    expect(routes.length).toBe(count);
  });
  it("cannot touch another user's records by id", async () => {
    const h = await makeHabit('alice');
    const g = (await as('alice').post('/goals', { text: 'x', date: today }).expect(201)).body;
    const p = (await as('alice').post('/profiles', { name: 'Trip' }).expect(201)).body;
    const m = as('mallory');
    await m.put(`/habits/${h._id}`, { name: 'x' }).expect(404);
    await m.post(`/habits/${h._id}/toggle`, { date: today }).expect(404);
    await m.del(`/habits/${h._id}`);
    await m.put(`/goals/${g._id}/toggle`, { completed: true }).expect(404);
    await m.del(`/goals/${g._id}`);
    await m.patch(`/profiles/${p._id}`, { name: 'x' }).expect(404);
    await m.del(`/profiles/${p._id}`).expect(404);
    await m.post(`/profiles/${p._id}/activate`).expect(404);
    await m.post(`/profiles/${p._id}/seed-habits`, { habits: [{ name: 'x' }] }).expect(404);
    expect(await stored('alice', h._id)).toMatchObject({ name: 'Gym', completions: [] });
    expect((await as('alice').get(`/goals/alice/${today}`)).body).toHaveLength(1);
  });
  it('ignores identity sent in the body', async () => {
    await as('mallory').post('/users/profile', { userId: 'mallory', firebaseId: 'alice', email: 'rithwikracharla@gmail.com', display_name: 'Hacked' }).expect(200);
    expect((await as('alice').get('/users/alice')).body.display_name).toBeUndefined();
    expect((await as('mallory').get('/users/mallory')).body.email).toBe('mallory@example.com');
    await as('mallory').get('/admin/users').expect(403);
    expect((await as('mallory').post('/habits', { name: 'x', userId: 'alice' })).body.userId).toBe('mallory');
  });
  it('requires a valid token and a verified email', async () => {
    await request(app).get('/api/habits/alice').expect(401);
    await as('bad').get('/habits/bad').expect(401);
    await as('unverified').post('/users/profile', {}).expect(403);
  });
  it('admin works, but cannot see habit names', async () => {
    await makeHabit('alice', { name: 'Therapy' });
    expect((await as('admin').get('/admin/users').expect(200)).body).toHaveLength(2);
    expect(JSON.stringify((await as('admin').get('/admin/user-habits/alice').expect(200)).body)).not.toContain('Therapy');
  });
  it('protects the cron endpoint, by header only', async () => {
    const { config } = await import('../server/config.js');
    config.cronSecret = 's3cret';
    await request(app).get('/api/cron-notify').expect(401);
    await request(app).get('/api/cron-notify?secret=s3cret').expect(401);
    await request(app).get('/api/cron-notify').set('x-cron-secret', 's3cret').expect(200);
  });
});

describe('check-ins', () => {
  it('100 identical concurrent check-ins leave one record', async () => {
    const h = await makeHabit('alice');
    const rs = await Promise.all(Array.from({ length: 100 }, () => as('alice').post(`/habits/${h._id}/toggle`, { date: today, value: 1, completed: true })));
    expect(rs.every(r => r.status === 200)).toBe(true);
    expect((await stored('alice', h._id)).completions).toHaveLength(1);
  });
  it('concurrent changes to different days are all kept', async () => {
    const h = await makeHabit('alice');
    await as('alice').post(`/habits/${h._id}/toggle`, { date: addDays(today, -40), completed: true });
    await Promise.all([
      as('alice').post(`/habits/${h._id}/toggle`, { date: addDays(today, -40), completed: false }).expect(200),
      ...Array.from({ length: 30 }, (_, i) => as('alice').post(`/habits/${h._id}/toggle`, { date: addDays(today, -i), completed: true }).expect(200))
    ]);
    expect((await stored('alice', h._id)).completions).toHaveLength(30);
  });
  it('works out partial on the server, and skip clears the value', async () => {
    const h = await makeHabit('alice', { tracksValue: true, valueTarget: 2000, valueUnit: 'ml' });
    const t = (b) => as('alice').post(`/habits/${h._id}/toggle`, { date: today, ...b });
    expect((await t({ value: 1, status: 'completed' })).body.checkin.status).toBe('partial');
    expect((await t({ value: 2000 })).body.checkin.status).toBe('completed');
    expect((await t({ status: 'skipped' })).body.checkin).toMatchObject({ value: null, status: 'skipped' });
    await t({}).expect(400);
  });
  it.each([['banana'], ['2026-02-31'], ['2099-01-01'], [{ $gt: '' }], [undefined]])('rejects date %j', async (date) => {
    const h = await makeHabit('alice');
    await as('alice').post(`/habits/${h._id}/toggle`, { date }).expect(400);
  });
  it('rejects negative and enormous values', async () => {
    const h = await makeHabit('alice', { tracksValue: true });
    for (const value of [-1, 1e300]) await as('alice').post(`/habits/${h._id}/toggle`, { date: today, value }).expect(400);
  });
});

describe('habits', () => {
  it('cannot set protected fields, and limits input', async () => {
    const h = await makeHabit('alice', { completions: [{ date: today }], createdAt: '2001-01-01' });
    expect(h.completions).toEqual([]);
    const r = (await as('alice').put(`/habits/${h._id}`, { completions: [{ date: today }], createdAt: '2001-01-01', name: 'New' }).expect(200)).body;
    expect(r).toMatchObject({ name: 'New', completions: [], createdAt: h.createdAt });
    await as('alice').post('/habits', { name: 'A'.repeat(101) }).expect(400);
    await as('alice').post('/habits', { name: 'A'.repeat(400_000) }).expect(413);
    await as('alice').put(`/habits/${h._id}`, { frequency: { type: 'times_per_week', timesPerWeek: 500 } }).expect(400);
    await as('alice').put(`/habits/${h._id}`, { frequency: { type: 'specific_days', days: [] } }).expect(400);
    await as('alice').put('/habits/not-an-id', { name: 'x' }).expect(400);
  });
  it('creating twice with the same id is safe to retry', async () => {
    const _id = new mongoose.Types.ObjectId().toString();
    await as('alice').post('/habits', { _id, name: 'Read' }).expect(201);
    await as('alice').post('/habits', { _id, name: 'Read' }).expect(200);
    expect((await as('alice').get('/habits/alice')).body).toHaveLength(1);
    await as('mallory').post('/habits', { _id, name: 'Steal' }).expect(409);
  });
  it('archive hides a habit but keeps its history; restore brings it back', async () => {
    const h = await makeHabit('alice');
    await as('alice').post(`/habits/${h._id}/toggle`, { date: today }).expect(200);
    await as('alice').put(`/habits/${h._id}`, { archived: true }).expect(200);
    expect((await as('alice').get('/habits/alice')).body).toHaveLength(0);
    expect((await stored('alice', h._id)).completions).toHaveLength(1);
    await as('alice').put(`/habits/${h._id}`, { archived: false }).expect(200);
    expect((await as('alice').get('/habits/alice')).body).toHaveLength(1);
  });
  it('remembers the old schedule, and saves a custom order', async () => {
    const h = await makeHabit('alice');
    await mongoose.model('Habit').updateOne({ _id: h._id }, { createdAt: new Date(Date.now() - 10 * 864e5) });
    const r = (await as('alice').put(`/habits/${h._id}`, { frequency: { type: 'specific_days', days: [1] } }).expect(200)).body;
    expect(r.ruleHistory.map(x => x.frequency.type)).toEqual(['daily', 'specific_days']);
    const h2 = await makeHabit('alice', { name: 'Second' });
    await as('alice').put('/habits/order', { ids: [h2._id, h._id] }).expect(200);
    expect((await as('alice').get('/habits/alice')).body.map(x => x.name)).toEqual(['Second', 'Gym']);
  });
});

describe('accounts and the rest', () => {
  it('simultaneous first sign-ins create one default profile', async () => {
    await Promise.all(Array.from({ length: 8 }, () => join('newbie')));
    expect((await as('newbie').get('/profiles')).body).toHaveLength(1);
    expect((await as('newbie').get('/users/newbie')).body.profileHistory).toHaveLength(1);
  });
  it('deleting an account removes everything, and only for that user', async () => {
    await makeHabit('alice');
    await makeHabit('mallory');
    await as('alice').del('/users/alice').expect(200);
    for (const m of models) expect(await m.countDocuments({ $or: [{ userId: 'alice' }, { firebaseId: 'alice' }] })).toBe(0);
    expect((await as('mallory').get('/habits/mallory')).body).toHaveLength(1);
  });
  it('switching profiles keeps one open history entry, even under a race', async () => {
    const p = (await as('alice').post('/profiles', { name: 'Trip' })).body;
    await Promise.all(Array.from({ length: 5 }, () => as('alice').post(`/profiles/${p._id}/activate`).expect(200)));
    const u = (await as('alice').get('/users/alice')).body;
    expect(u.activeProfileId).toBe(p._id);
    expect(u.profileHistory).toHaveLength(2);
    expect(u.profileHistory.filter(h => !h.deactivatedAt)).toHaveLength(1);
    await as('alice').del(`/profiles/${p._id}`).expect(400);
    await as('alice').post('/profiles', { name: 'x', startDate: '2026-02-02', endDate: '2026-02-01' }).expect(400);
  });
  it('goal completion is absolute, so a retry does not undo it', async () => {
    const g = (await as('alice').post('/goals', { text: 'x', date: today })).body;
    for (let i = 0; i < 2; i++) await as('alice').put(`/goals/${g._id}/toggle`, { completed: true }).expect(200);
    expect((await as('alice').get(`/goals/alice/${today}`)).body[0].completed).toBe(true);
  });
  it('keeps one mood and one note per day', async () => {
    await Promise.all([1, 2, 3, 4, 5].map(score => as('alice').post('/moods', { date: today, score }).expect(200)));
    await Promise.all(['a', 'b', 'c'].map(content => as('alice').post('/notes', { date: today, content }).expect(200)));
    expect(await mongoose.model('Mood').countDocuments({ userId: 'alice' })).toBe(1);
    expect(await mongoose.model('Note').countDocuments({ userId: 'alice' })).toBe(1);
  });
  it('refuses push endpoints that are not push services, and hides stored ones', async () => {
    const send = (endpoint) => as('alice').post('/users/alice/push-subscription', { subscription: { endpoint, keys: { p256dh: 'a', auth: 'b' } } });
    for (const bad of ['http://fcm.googleapis.com/x', 'https://127.0.0.1/x', 'https://evil.com/fcm.googleapis.com', 'https://fcm.googleapis.com.evil.com/x']) await send(bad).expect(400);
    await send('https://fcm.googleapis.com/fcm/send/1').expect(200);
    await send('https://fcm.googleapis.com/fcm/send/1').expect(200);
    await send('https://updates.push.services.mozilla.com/2').expect(200);
    expect((await mongoose.model('User').findOne({ firebaseId: 'alice' })).pushSubscriptions).toHaveLength(2);
    expect(JSON.stringify((await as('alice').get('/users/alice')).body)).not.toContain('googleapis');
  });
  it('never leaks internals', async () => {
    const evil = await request(app).get('/api/ping').set('Origin', 'https://evil.example').expect(200);
    expect(evil.headers['access-control-allow-origin']).toBeUndefined();
    expect((await request(app).post('/api/habits').set('Authorization', 'Bearer alice').set('Content-Type', 'application/json').send('{bad').expect(400)).body).toEqual({ message: 'Invalid JSON' });
    await request(app).get('/api/health').expect(200);
    const limited = createApp({ verifyToken, requestsPerMinute: 2 });
    await request(limited).get('/api/ping');
    await request(limited).get('/api/ping');
    await request(limited).get('/api/ping').expect(429);
  });
});
