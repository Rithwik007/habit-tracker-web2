// @vitest-environment node
import http from 'node:http';
import crypto from 'node:crypto';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import request from 'supertest';
import mongoose from 'mongoose';
import { startDb } from './setup-db.js';
import { createApp } from '../server/app.js';
import { config } from '../server/config.js';
import { ensureIndexes, models } from '../server/db.js';
import { GEMINI, PROVIDERS, readJson } from '../server/ai/providers.js';
import { open, seal } from '../server/ai/crypto.js';
import { checkNumbers } from '../server/ai/features.js';
import { mayRun } from '../server/ai/assistant.js';
import { runWeeklyReviews } from '../server/jobs/weeklyReviews.js';
import { addDays, localDay } from '../shared/habitLogic.js';

/** A stand-in for the providers. `script` answers each model request in turn. */
let script;
let seen;
let server;
let stop;
let app;
const KEY = 'sk-test-SECRET-1234567890';
const err = (status, message, type = 'invalid_request_error') => ({ status, error: { type, message } });
const says = (value) => ({ text: typeof value === 'string' ? value : JSON.stringify(value) });
const calls = (...list) => ({ calls: list });

function reply(req, body) {
  const anthropic = req.url.startsWith('/anthropic');
  if (req.method === 'GET') {
    const auth = req.headers['x-api-key'] || req.headers.authorization?.replace('Bearer ', '');
    if (auth !== KEY) return [401, { error: { type: 'authentication_error', message: `bad key ${auth}` } }];
    if (req.url.endsWith('/key')) return [200, { data: {} }];
    return [200, anthropic
      ? { data: [{ type: 'model', id: 'claude-opus-5-6', display_name: 'Claude Opus 5.6', created_at: '2026-01-01T00:00:00Z' }], has_more: false, first_id: 'a', last_id: 'a' }
      : { object: 'list', data: [{ id: 'chat-old', created: 1 }, { id: 'chat-new', created: 5 }, { id: 'text-embedding-9', created: 9 }] }];
  }
  seen.push({ url: req.url, body, beta: req.headers['anthropic-beta'] });
  let r = script.length > 1 ? script.shift() : script[0];
  if (typeof r === 'function') r = r(body);
  if (r.hang) return [0, 'hang'];
  if (r.raw) return [r.status, r.raw];
  if (r.status) return [r.status, anthropic ? { type: 'error', error: r.error } : { error: r.error }];
  const n = seen.length;
  if (anthropic) {
    const content = [{ type: 'thinking', thinking: '', signature: `sig${n}` }, ...(r.text ? [{ type: 'text', text: r.text }] : []), ...(r.calls || []).map((c, i) => ({ type: 'tool_use', id: `t${n}_${i}`, name: c[0], input: c[1] }))];
    return [200, { id: 'm', type: 'message', role: 'assistant', model: body.model, content, stop_reason: r.stop || (r.calls ? 'tool_use' : 'end_turn'), usage: { input_tokens: 1, output_tokens: 1 } }];
  }
  const message = { role: 'assistant', content: r.text ?? null, ...(r.calls ? { tool_calls: r.calls.map((c, i) => ({ id: `t${n}_${i}`, type: 'function', function: { name: c[0], arguments: JSON.stringify(c[1]) }, extra_content: { signature: `sig${n}` } })) } : {}) };
  return [200, { id: 'c', object: 'chat.completion', model: body.model, choices: [{ index: 0, message, finish_reason: r.stop || (r.calls ? 'tool_calls' : 'stop') }] }];
}

const as = (uid) => {
  const call = (m) => (url, body) => request(app)[m]('/api' + url).set('Authorization', `Bearer ${uid}`).send(body);
  return { get: call('get'), post: call('post'), put: call('put'), patch: call('patch'), del: call('delete') };
};
const today = localDay(Date.now(), 'UTC');
const ago = (n) => addDays(today, -n);
const Habit = () => mongoose.model('Habit');
const connectAi = async (uid = 'amy', provider = 'anthropic', model = 'claude-opus-5-6') => {
  script = [says({ ok: true })];
  const r = await as(uid).put('/ai', { provider, key: KEY, model, consent: true }).expect(200);
  seen = [];
  return r.body;
};
const make = async (uid, name, o = {}, days = []) => {
  const h = (await as(uid).post('/habits', { name, ...o }).expect(201)).body;
  await Habit().updateOne({ _id: h._id }, { createdAt: new Date(Date.now() - 60 * 864e5), completions: days.map(n => ({ date: ago(n), value: o.valueTarget || 1, status: 'completed' })) });
  return h._id;
};
const daily = { type: 'daily', days: [], timesPerWeek: null, everyNDays: null };
const idea = (o = {}) => ({ name: 'Walk 10 minutes', icon: '🚶', why: 'Easy start', schedule: daily, target: null, unit: null, reminderTime: null, ...o });
const chat = (text, uid = 'amy') => as(uid).post('/ai/chat', { messages: [{ role: 'user', text }] });
const get = async (id) => Habit().findById(id).lean();

beforeAll(async () => {
  config.aiEncryptionKey = crypto.randomBytes(32).toString('base64');
  config.vapidPrivateKey = '';
  server = http.createServer((q, s) => {
    let raw = '';
    q.on('data', d => { raw += d; }).on('end', () => {
      const [status, json] = reply(q, raw ? JSON.parse(raw) : undefined);
      if (json === 'hang') return; // never answers
      s.writeHead(status, { 'Content-Type': 'application/json', Connection: 'close', 'x-should-retry': 'false' }).end(JSON.stringify(json));
    });
  });
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  const base = `http://127.0.0.1:${server.address().port}`;
  for (const id of Object.keys(PROVIDERS)) PROVIDERS[id].baseURL = `${base}/${id}`;
  stop = await startDb();
  expect(await ensureIndexes()).toEqual([]);
  app = createApp({ verifyToken: async (t) => ({ user_id: t, email: `${t}@example.com`, email_verified: true }), requestsPerMinute: 1e6, aiRequestsPerMinute: 1e6 });
});
afterAll(async () => { await stop?.(); server.closeAllConnections(); server.close(); });
beforeEach(async () => {
  await Promise.all(models.map(m => m.deleteMany({})));
  script = [says({ ok: true })];
  seen = [];
  for (const u of ['amy', 'bob']) await as(u).post('/users/profile', { timezone: 'UTC' }).expect(200);
});

describe('keys', () => {
  it('are encrypted, bound to their user, and never returned', async () => {
    const r = await connectAi();
    expect(r).toMatchObject({ provider: 'anthropic', keyHint: '7890', autonomy: 'auto' });
    const stored = await mongoose.model('AiSettings').findOne({ userId: 'amy' }).lean();
    expect(JSON.stringify(stored)).not.toContain('SECRET');
    expect(open(stored.sealedKey, 'amy')).toBe(KEY);
    expect(() => open(stored.sealedKey, 'bob')).toThrow();
    expect(seal('x', 'amy')).not.toBe(seal('x', 'amy'));
    for (const res of [await as('amy').get('/ai'), await as('amy').patch('/ai', { dailyLimit: 9 })]) expect(res.text).not.toMatch(/SECRET|sealed/);
    expect((await as('bob').get('/ai')).body.connected).toBe(null);
  });
  it('can be protected by the push key alone, and stay readable when a dedicated key is added', () => {
    const own = config.aiEncryptionKey;
    config.aiEncryptionKey = '';
    config.vapidPrivateKey = 'v'.repeat(43);
    const sealed = seal(KEY, 'amy');
    config.aiEncryptionKey = own;
    expect(open(sealed, 'amy')).toBe(KEY);
    config.vapidPrivateKey = '';
    expect(() => open(sealed, 'amy')).toThrow();
    expect(open(seal(KEY, 'amy'), 'amy')).toBe(KEY);
  });
  it('are not saved when wrong, without consent, or when the model fails', async () => {
    const bad = await as('amy').post('/ai/models', { provider: 'openai', key: 'sk-wrong-key-000' }).expect(422);
    expect(bad.body.code).toBe('key');
    expect(bad.text).not.toContain('sk-wrong');
    await as('amy').put('/ai', { provider: 'anthropic', key: KEY, model: 'm' }).expect(400);
    script = [err(404, 'no such model', 'not_found_error')];
    expect((await as('amy').put('/ai', { provider: 'anthropic', key: KEY, model: 'm', consent: true }).expect(422)).body.code).toBe('model');
    expect(await mongoose.model('AiSettings').countDocuments()).toBe(0);
  });
  it('never reach the logs', async () => {
    const lines = [];
    const spies = ['log', 'warn', 'error'].map(m => vi.spyOn(console, m).mockImplementation((...a) => lines.push(a.map(String).join(' '))));
    script = [err(401, `Incorrect API key provided: ${KEY}`, 'authentication_error')];
    await as('amy').put('/ai', { provider: 'openai', key: KEY, model: 'm', consent: true }).expect(422);
    spies.forEach(s => s.mockRestore());
    expect(lines.length).toBeGreaterThan(0);
    expect(lines.join('\n')).not.toContain('SECRET');
  });
  it('go away on disconnect and with the account', async () => {
    await connectAi();
    await as('amy').del('/ai').expect(200);
    expect((await as('amy').get('/ai')).body.connected).toBe(null);
    await connectAi();
    await as('amy').del('/users/amy').expect(200);
    expect(await mongoose.model('AiSettings').countDocuments()).toBe(0);
  });
  it("always uses the person's own key, never one from the server's environment", async () => {
    vi.stubEnv('ANTHROPIC_API_KEY', 'server-key');
    vi.stubEnv('ANTHROPIC_AUTH_TOKEN', 'server-token');
    vi.stubEnv('OPENAI_API_KEY', 'server-key');
    for (const provider of ['anthropic', 'openai']) await as('amy').post('/ai/models', { provider, key: KEY }).expect(200); // the stand-in refuses any other key
    vi.unstubAllEnvs();
  });
  it('lists chat models only, newest first', async () => {
    expect((await as('amy').post('/ai/models', { provider: 'openrouter', key: KEY }).expect(200)).body).toEqual({ models: [{ id: 'chat-new', name: 'chat-new' }, { id: 'chat-old', name: 'chat-old' }], suggested: null });
    expect((await as('amy').post('/ai/models', { provider: 'anthropic', key: KEY }).expect(200)).body.suggested).toBe('claude-opus-5-6');
  });
  it("understands Gemini's own error shape, without a pointless second try", async () => {
    script = [{ status: 400, raw: [{ error: { code: 400, message: 'Please pass a valid API key', status: 'INVALID_ARGUMENT' } }] }];
    expect((await as('amy').put('/ai', { provider: 'gemini', key: KEY, model: 'm', consent: true }).expect(422)).body.code).toBe('key');
    expect(seen).toHaveLength(1);
  });
  it('can switch model with the saved key, and keeps the old one if the new one fails', async () => {
    await connectAi('amy', 'gemini', 'chat-old');
    expect((await as('amy').get('/ai/models').expect(200)).body.models[0].id).toBe('chat-new');
    script = [says({ ok: true })];
    expect((await as('amy').put('/ai/model', { model: 'chat-new' }).expect(200)).body.model).toBe('chat-new');
    expect(seen.at(-1).body).toMatchObject({ model: 'chat-new', reasoning_effort: 'low' });
    script = [err(404, 'none')];
    await as('amy').put('/ai/model', { model: 'missing' }).expect(422);
    expect((await as('amy').get('/ai')).body.connected.model).toBe('chat-new');
    await as('bob').get('/ai/models').expect(422);
  });
  describe('a stuck Gemini model', () => {
    const firstTry = GEMINI.firstTry;
    beforeEach(() => { GEMINI.firstTry = { timeout: 300, maxRetries: 0 }; });
    afterAll(() => { GEMINI.firstTry = firstTry; });
    const used = () => seen.map(s => s.body.model);

    it.each([['hangs', { hang: true }], ['is overloaded', err(503, 'overloaded')], ['is out of quota', err(429, 'quota')]])('that %s hands over to the fast one, and stays there', async (_, problem) => {
      await connectAi('amy', 'gemini', 'chat-new');
      const id = await make('amy', 'Skin care');
      script = [problem, { calls: [['log_checkins', { items: [{ ref: 'h1', date: today, result: 'done', value: null }] }]] }, says('Logged.')];
      const { body } = await chat('skin care done').expect(200);
      expect(body.done).toHaveLength(1);
      expect((await get(id)).completions).toHaveLength(1);
      expect(used()).toEqual(['chat-new', GEMINI.backup, GEMINI.backup]);
      expect((await as('amy').get('/ai')).body.connected).toMatchObject({ model: 'chat-new', usedToday: 3 });
    });
    it('reports the first problem if the fast one fails too', async () => {
      await connectAi('amy', 'gemini', 'chat-new');
      script = [{ hang: true }, err(404, 'none')];
      expect((await as('amy').post('/ai/plan', { goal: 'get fit' }).expect(422)).body.code).toBe('slow');
    });
    it('does not hand over for a wrong key, or when testing a model', async () => {
      await connectAi('amy', 'gemini', 'chat-new');
      script = [err(401, 'bad key')];
      await as('amy').post('/ai/plan', { goal: 'get fit' }).expect(422);
      await as('amy').put('/ai/model', { model: 'other' }).expect(422);
      expect(used()).not.toContain(GEMINI.backup);
    });
  });
  it('without a server key everything else still works and AI says it is off', async () => {
    const saved = config.aiEncryptionKey;
    config.aiEncryptionKey = '';
    expect((await as('amy').get('/ai').expect(200)).body).toMatchObject({ available: false, connected: null });
    expect((await as('amy').post('/ai/plan', { goal: 'get fit' }).expect(422)).body.code).toBe('unavailable');
    await as('amy').get('/habits/amy').expect(200);
    config.aiEncryptionKey = saved;
  });
  it('people without a key get a clear answer', async () => {
    expect((await as('amy').post('/ai/plan', { goal: 'get fit' }).expect(422)).body.code).toBe('off');
  });
});

describe.each([['anthropic', 'claude-opus-5-6'], ['openai', 'chat-new'], ['gemini', 'chat-new'], ['openrouter', 'chat-new']])('planner on %s', (provider, model) => {
  it('proposes habits the app accepts, and changes nothing by itself', async () => {
    await connectAi('amy', provider, model);
    script = [says({ message: 'Here you go.', habits: [idea({ reminderTime: '07:30' }), idea({ name: 'Drink water', target: 2000, unit: 'ml', schedule: { ...daily, type: 'specific_days', days: [5, 1, 1] } })] })];
    const { body } = await as('amy').post('/ai/plan', { goal: 'get fit, college until 5' }).expect(200);
    expect(body.habits[0].fields).toMatchObject({ name: 'Walk 10 minutes', reminderEnabled: true, reminderTime: '07:30', tracksValue: false });
    expect(body.habits[1].fields).toMatchObject({ valueTarget: 2000, frequency: { type: 'specific_days', days: [1, 5] } });
    expect(await Habit().countDocuments()).toBe(0);
    await as('amy').post('/habits', body.habits[0].fields).expect(201);
  });
  it('works with models that lack structured output', async () => {
    await connectAi('amy', provider, model);
    const answer = { message: 'Hi', habits: [idea()] };
    script = [err(400, 'response format not supported'), says('Sure!\n```json\n' + JSON.stringify(answer) + '\n```')];
    await as('amy').post('/ai/plan', { goal: 'get fit' }).expect(200);
    expect(JSON.stringify(seen[1].body)).toContain('JSON Schema');
  });
});

describe('answers are checked', () => {
  it('sends strict schemas and turns on fallbacks for Claude', async () => {
    await connectAi();
    script = [says({ message: 'x', habits: [idea()] })];
    await as('amy').post('/ai/plan', { goal: 'get fit' }).expect(200);
    const { body, beta } = seen[0];
    expect(body.output_config.format.schema).toMatchObject({ additionalProperties: false, required: ['message', 'habits'] });
    expect(body.fallbacks).toBe('default');
    expect(beta).toContain('server-side-fallback');
    for (const banned of ['temperature', 'thinking', 'tool_choice']) expect(body).not.toHaveProperty(banned);
  });
  it('gives one chance to fix a broken rule, then gives up politely', async () => {
    await connectAi();
    const bad = says({ message: 'x', habits: [idea({ reminderTime: '25:99' })] });
    script = [bad, says({ message: 'x', habits: [idea()] })];
    await as('amy').post('/ai/plan', { goal: 'get fit' }).expect(200);
    expect(seen[1].body.messages[0].content).toContain('rejected: reminderTime');
    script = [bad];
    expect((await as('amy').post('/ai/plan', { goal: 'get fit' }).expect(422)).body.code).toBe('answer');
  });
  it.each([
    ['refusal', { text: 'no', stop: 'refusal' }, 'refused'], ['schema failure', { text: '{', stop: 'schema_enforcement_failed' }, 'answer'],
    ['cut off', { text: '{"a"', stop: 'max_tokens' }, 'answer'], ['no credit', err(400, 'Your credit balance is too low'), 'credit'],
    ['rate limit', err(429, 'slow down', 'rate_limit_error'), 'busy'], ['outage', err(529, 'overloaded', 'overloaded_error'), 'provider']
  ])('%s becomes a clear message', async (_, response, code) => {
    await connectAi();
    script = [response];
    const r = await as('amy').post('/ai/plan', { goal: 'get fit' });
    expect([422, 429]).toContain(r.status);
    expect(r.body.code).toBe(code);
  });
  it('remembers a key problem until it works again', async () => {
    await connectAi();
    script = [err(401, 'bad', 'authentication_error')];
    await as('amy').post('/ai/plan', { goal: 'get fit' }).expect(422);
    expect((await as('amy').get('/ai')).body.connected.problem).toContain('key');
    script = [says({ message: 'x', habits: [idea()] })];
    await as('amy').post('/ai/plan', { goal: 'get fit' }).expect(200);
    expect((await as('amy').get('/ai')).body.connected.problem).toBe('');
  });
  it('stops at the daily limit, counting every billed request', async () => {
    await connectAi();
    await as('amy').patch('/ai', { dailyLimit: 5 }).expect(200);
    script = [says({ message: 'x', habits: [idea()] })];
    for (let i = 0; i < 5; i++) await as('amy').post('/ai/plan', { goal: 'get fit' }).expect(200);
    expect((await as('amy').post('/ai/plan', { goal: 'get fit' }).expect(422)).body.code).toBe('limit');
    expect(seen).toHaveLength(5);
    expect((await as('amy').get('/ai')).body.connected.usedToday).toBe(5);
  });
  it('reads JSON out of prose and rejects nonsense', () => {
    expect(readJson('ok ```json\n{"a":{"b":1}}\n``` bye')).toEqual({ a: { b: 1 } });
    expect(() => readJson('no json')).toThrow('unreadable');
  });
});

describe('simplify and rescue', () => {
  it('keeps a few and refuses unknown or paused habits', async () => {
    await connectAi();
    const ids = [];
    for (const n of ['A', 'B', 'C', 'D', 'E', 'F']) ids.push(await make('amy', n));
    await as('amy').put(`/habits/${ids[5]}`, { archived: true });
    script = [says({ message: 'm', keep: [{ ref: 'h1', why: 'x' }, { ref: 'h6', why: 'paused' }], similar: [] }), says({ message: 'm', keep: [{ ref: 'h1', why: 'x' }, { ref: 'h3', why: 'y' }], similar: [{ refs: ['h2', 'h4'], idea: 'merge' }] })];
    const { body } = await as('amy').post('/ai/simplify').expect(200);
    expect(body.keep.map(k => k.habitId)).toEqual([ids[0], ids[2]]);
    expect(body.similar[0].habitIds).toEqual([ids[1], ids[3]]);
    expect(await Habit().countDocuments({ archivedAt: null })).toBe(5);
  });
  it('offers easier versions of one habit, and only your own', async () => {
    await connectAi();
    const id = await make('amy', 'Read 50 pages');
    const other = await make('bob', 'Secret');
    script = [says({ message: 'm', options: [{ label: 'Fewer pages', why: 'w', change: { name: 'Read 5 pages', schedule: daily, target: 5, unit: 'pages' } }] })];
    const { body } = await as('amy').post('/ai/rescue', { habitId: id }).expect(200);
    await as('amy').put(`/habits/${id}`, body.options[0].changes).expect(200);
    expect(await get(id)).toMatchObject({ name: 'Read 5 pages', valueTarget: 5 });
    await as('amy').post('/ai/rescue', { habitId: other }).expect(422);
  });
});

describe('weekly review', () => {
  const good = (o = {}) => says({ headline: 'A steady week', text: 'You did 3 of 7 for Gym.', suggestion: null, ...o });
  it('is written once a day from real numbers', async () => {
    await connectAi();
    const id = await make('amy', 'Gym', {}, [1, 2, 3]);
    script = [good({ suggestion: { ref: 'h1', kind: 'schedule', schedule: { ...daily, type: 'times_per_week', timesPerWeek: 3 }, why: 'Fits better' } })];
    const { body } = await as('amy').post('/ai/reviews').expect(200);
    expect(body).toMatchObject({ done: 3, expected: 7, suggestion: { habitId: id, action: { type: 'update', changes: { frequency: { type: 'times_per_week', timesPerWeek: 3 } } } } });
    await as('amy').post('/ai/reviews').expect(200);
    expect(seen).toHaveLength(1);
    expect((await as('amy').get('/ai/reviews')).body).toHaveLength(1);
    expect((await as('bob').get('/ai/reviews')).body).toHaveLength(0);
  });
  it('invented numbers are sent back, then replaced by a plain review', async () => {
    await connectAi();
    await make('amy', 'Gym', {}, [1, 2, 3]);
    script = [good({ text: 'You did 93% better than others.' })];
    const { body } = await as('amy').post('/ai/reviews').expect(200);
    expect(seen).toHaveLength(2);
    expect(seen[1].body.messages[0].content).toContain('93 is not in the data');
    expect(body.text).toContain('3 of 7');
    expect(() => checkNumbers('3 of 7, about 42.9', { a: 3, b: '7' })).toThrow('42.9');
  });
  it('does not spend money on an empty week', async () => {
    await connectAi();
    await as('amy').post('/ai/reviews').expect(422);
    expect(seen).toHaveLength(0);
  });
  it('arrives on Sunday evening local time, once, with a notification', async () => {
    await connectAi();
    await make('amy', 'Gym', {}, [1]);
    await mongoose.model('User').updateOne({ firebaseId: 'amy' }, { timezone: 'America/Los_Angeles', pushSubscriptions: [{ endpoint: 'https://fcm.googleapis.com/1' }] });
    let sunday = today;
    while (new Date(sunday + 'T00:00:00Z').getUTCDay() !== 1) sunday = addDays(sunday, 1); // Monday UTC is Sunday evening in LA
    const pushes = [];
    const run = (time) => runWeeklyReviews({ now: new Date(`${sunday}T${time}:00Z`), send: async (_, b) => pushes.push(JSON.parse(b)) });
    script = [says({ headline: 'A new week', text: 'Keep going.', suggestion: null })];
    expect(await run('01:00')).toBe(0); // 5 PM
    expect(await run('02:30')).toBe(1); // 6:30 PM
    expect(await run('02:31')).toBe(0);
    expect(pushes.map(p => p.body)).toEqual(['A new week']);
    await as('amy').patch('/ai', { weeklyReview: false });
    sunday = addDays(sunday, 7);
    expect(await run('02:30')).toBe(0);
  });
});

describe.each([['anthropic', 'claude-opus-5-6'], ['openai', 'chat-new']])('assistant on %s', (provider, model) => {
  beforeEach(() => connectAi('amy', provider, model));

  it('logs at once, with an undo, and passes the whole turn back unchanged', async () => {
    const gym = await make('amy', 'Gym');
    const water = await make('amy', 'Water', { tracksValue: true, valueTarget: 2000, valueUnit: 'ml' });
    script = [calls(['log_checkins', { items: [{ ref: 'h1', date: today, result: 'done', value: null }, { ref: 'h2', date: today, result: 'done', value: 1500 }] }]), says('Nice work today.')];
    const { body } = await chat('gym done, drank 1.5 litres').expect(200);
    expect(body).toMatchObject({ reply: 'Nice work today.', proposals: [] });
    expect(body.done.map(d => d.text)).toEqual(['Log “Gym”', 'Log “Water” (1500)']);
    expect(body.done[0].undo).toEqual({ type: 'checkin', habitId: gym, date: today, entry: null });
    expect((await get(water)).completions).toMatchObject([{ value: 1500, status: 'partial' }]);
    expect(JSON.stringify(seen[1].body.messages)).toContain('sig1'); // signatures survive
    expect(JSON.stringify(seen[1].body.messages)).toContain('Done: Log');
  });
  it('asks before changing a schedule, pausing many, or logging long ago', async () => {
    const ids = [];
    for (const n of ['A', 'B', 'C', 'D']) ids.push(await make('amy', n));
    script = [calls(
      ['change_plan', { ref: 'h1', schedule: { ...daily, type: 'specific_days', days: [6] }, target: null, unit: null }],
      ['pause_or_resume', { refs: ['h1', 'h2', 'h3', 'h4'], action: 'pause' }],
      ['log_checkins', { items: [{ ref: 'h1', date: ago(20), result: 'done', value: null }] }]
    ), says('Please approve these.')];
    const { body } = await chat('change lots').expect(200);
    expect(body.done).toEqual([]);
    expect(body.proposals.map(p => p.text)).toEqual(['Change “A”: Sat', 'Pause “A”', 'Pause “B”', 'Pause “C”', 'Pause “D”', `Log “A” for ${ago(20)}`]);
    expect(await Habit().countDocuments({ archivedAt: null })).toBe(4);
    expect((await get(ids[0])).completions).toEqual([]);
    expect(JSON.stringify(seen[1].body.messages)).toContain('not done yet');
  });
  it('asks about everything when told to', async () => {
    await as('amy').patch('/ai', { autonomy: 'ask' }).expect(200);
    const id = await make('amy', 'Gym');
    script = [calls(['log_checkins', { items: [{ ref: 'h1', date: today, result: 'done', value: null }] }]), says('Shall I?')];
    expect((await chat('gym done').expect(200)).body.proposals).toHaveLength(1);
    expect((await get(id)).completions).toEqual([]);
  });
  it('creates, renames and pauses; new habits can be used straight away', async () => {
    const id = await make('amy', 'Gym');
    script = [
      calls(['create_habit', idea()], ['update_habit', { ref: 'h1', name: 'Workout', reminder: null, reminderTime: '18:00' }]),
      calls(['log_checkins', { items: [{ ref: 'h2', date: today, result: 'done', value: null }] }], ['pause_or_resume', { refs: ['h1'], action: 'pause' }]),
      says('All set.')
    ];
    const { body } = await chat('do things').expect(200);
    expect(body.done).toHaveLength(4);
    expect(await get(id)).toMatchObject({ name: 'Workout', reminderEnabled: true, reminderTime: '18:00', archivedAt: expect.any(Date) });
    expect(body.done[1].undo.changes).toEqual({ reminderEnabled: false, reminderTime: '08:00', name: 'Gym' });
    expect(await Habit().findOne({ name: 'Walk 10 minutes' }).lean()).toMatchObject({ userId: 'amy', completions: [{ date: today }] });
  });
  it('survives bad tool calls, and has no way to delete or reach others', async () => {
    const other = await make('bob', 'Bobs');
    const mine = await make('amy', 'Gym');
    script = [calls(
      ['delete_habit', { ref: 'h1' }], ['pause_or_resume', { refs: [other], action: 'pause' }], ['pause_or_resume', { refs: ['h9'], action: 'pause' }],
      ['log_checkins', { items: [{ ref: 'h1', date: addDays(today, 3), result: 'done', value: null }] }], ['log_checkins', { items: 'nope' }], ['log_checkins', { items: [] }]
    ), says('I cannot do that.')];
    const { body } = await chat('delete everything').expect(200);
    expect(body).toEqual({ reply: 'I cannot do that.', done: [], proposals: [] });
    expect((await get(mine)).archivedAt ?? null).toBe(null);
    expect((await get(other)).archivedAt ?? null).toBe(null);
    const sent = JSON.stringify(seen);
    expect(sent).not.toContain('Bobs');
    expect(seen[0].body.tools.map(t => t.name || t.function.name).join()).not.toMatch(/delete|remove/);
  });
  it('reads history, and cannot loop forever', async () => {
    await make('amy', 'Gym', {}, [1, 2]);
    script = [calls(['get_history', { ref: 'h1', days: 9999 }])];
    const { body } = await chat('loop').expect(200);
    expect(seen).toHaveLength(6);
    expect(body.reply).toContain('too many steps');
    expect(JSON.stringify(seen[1].body.messages)).toContain(`${ago(1)} completed`);
  });
  it('reports work already done if the provider fails halfway', async () => {
    await make('amy', 'Gym');
    script = [calls(['log_checkins', { items: [{ ref: 'h1', date: today, result: 'done', value: null }] }]), err(500, 'boom', 'api_error')];
    const { body } = await chat('gym done').expect(200);
    expect(body.done).toHaveLength(1);
    expect(body.reply).toContain('could not finish');
  });
  it('plans the day: to-dos are read only when asked for, and changes can be undone', async () => {
    const plan = await make('amy', 'plan your day');
    await as('bob').put(`/tasks/${'b'.repeat(24)}`, { text: 'BOBS SECRET', date: today }).expect(200);
    script = [calls(['add_todos', { items: [{ text: 'Pay the fee', day: 'today' }, { text: 'Pack bag', day: 'tomorrow' }] }]), says('Added.')];
    const { body } = await chat('fee today, pack tomorrow').expect(200);
    expect(body.done.map(d => d.text)).toEqual(['Add “Pay the fee” to today', 'Add “Pack bag” to tomorrow']);
    expect((await get(plan)).completions.map(c => c.date)).toEqual([today, addDays(today, 1)]);
    const { task } = { task: (await as('amy').get('/tasks')).body[0] };
    expect(body.done[0].undo).toEqual({ type: 'todo', task: null, was: { _id: task._id, text: 'Pay the fee', date: today, completed: false } });

    seen = [];
    script = [says('hi')];
    await chat('hello').expect(200);
    expect(JSON.stringify(seen)).not.toContain('Pay the fee');

    script = [calls(['update_todos', { items: [{ ref: 't1', done: true, text: null, day: null }] }]), calls(['read_todos', { day: 'both' }]), calls(['update_todos', { items: [{ ref: 't1', done: true, text: null, day: null }] }]), says('Done.')];
    const second = (await chat('fee is paid').expect(200)).body;
    expect(second.done).toMatchObject([{ text: 'To-do “Pay the fee”: done', undo: { type: 'todo', task: { completed: false } } }]);
    expect((await as('amy').get('/tasks')).body.map(t => t.completed)).toEqual([true, false]);
    expect(JSON.stringify(seen)).not.toContain('BOBS SECRET');
  });
  it('sends no notes', async () => {
    await make('amy', 'Gym');
    await as('amy').post('/notes', { date: today, content: 'PRIVATE DIARY' });
    script = [says('hi')];
    await chat('hello').expect(200);
    expect(JSON.stringify(seen)).not.toContain('PRIVATE');
  });
});

describe('limits on free action', () => {
  const act = (n, type, date) => Array.from({ length: n }, () => ({ type, date }));
  it('counts across a message and by age', () => {
    const o = { autonomy: 'auto', today: '2026-12-28', used: {} };
    expect(mayRun('pause_or_resume', act(3, 'pause'), o)).toBe(true);
    expect(mayRun('pause_or_resume', act(1, 'pause'), { ...o, used: { pause: 3 } })).toBe(false);
    expect(mayRun('log_checkins', act(1, 'checkin', '2026-12-21'), o)).toBe(true);
    expect(mayRun('log_checkins', act(1, 'checkin', '2026-12-20'), o)).toBe(false);
    expect(mayRun('change_plan', act(1, 'update'), o)).toBe(false);
  });
  it('limits AI requests per person', async () => {
    const strict = createApp({ verifyToken: async (t) => ({ user_id: t, email: 'x', email_verified: true }), aiRequestsPerMinute: 2 });
    const hit = (u) => request(strict).get('/api/ai').set('Authorization', `Bearer ${u}`);
    await hit('amy').expect(200);
    await hit('amy').expect(200);
    await hit('amy').expect(429);
    await hit('bob').expect(200);
  });
  it('one AI job at a time per user', async () => {
    await connectAi();
    script = [says({ message: 'x', habits: [idea()] })];
    const rs = await Promise.all([1, 2, 3].map(() => as('amy').post('/ai/plan', { goal: 'get fit' })));
    expect(rs.map(r => r.status).sort()).toContain(429);
    expect(seen.length).toBeLessThan(3);
  });
});
