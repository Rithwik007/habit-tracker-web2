// @vitest-environment node
import http from 'node:http';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../src/firebase', () => ({ auth: { currentUser: { getIdToken: async () => 'token' } } }));

let store;
let api;
let events;
let server;
let calls;
let respond;

function storage() {
  const data = {};
  Object.defineProperties(data, {
    getItem: { value: k => (Object.hasOwn(data, k) ? data[k] : null) },
    setItem: { value: (k, v) => { data[k] = String(v); } },
    removeItem: { value: k => { delete data[k]; } }
  });
  return data;
}
const PORT = 5987;
const online = () => new Promise(r => {
  server = http.createServer((q, s) => {
    let body = '';
    q.on('data', d => { body += d; }).on('end', async () => {
      const call = { method: q.method, url: q.url.replace('/api', ''), data: body ? JSON.parse(body) : undefined };
      calls.push(call);
      const { status = 200, json = {} } = (await respond(call)) || {};
      s.writeHead(status, { 'Content-Type': 'application/json', Connection: 'close' }).end(JSON.stringify(json));
    });
  }).listen(PORT, '127.0.0.1', r);
});
const offline = () => new Promise(r => { if (!server) return r(); server.closeAllConnections(); server.close(() => r()); server = null; });
const outbox = () => JSON.parse(store.getItem('hm:outbox:u') || '[]');

beforeEach(async () => {
  vi.resetModules();
  vi.stubEnv('VITE_API_URL', `http://127.0.0.1:${PORT}/api`);
  store = storage();
  events = [];
  calls = [];
  respond = () => {};
  vi.stubGlobal('localStorage', store);
  vi.stubGlobal('window', { location: { href: 'http://localhost/' }, addEventListener() {}, dispatchEvent: e => events.push(e) });
  vi.stubGlobal('document', { addEventListener() {} });
  vi.stubGlobal('navigator', {});
  api = await import('../src/api.js');
  api.setApiUser('u');
});
afterEach(async () => { api.setApiUser(null); await offline(); vi.unstubAllGlobals(); vi.unstubAllEnvs(); });

describe('outbox', () => {
  it('keeps changes when the server is unreachable, however often it retries', async () => {
    expect(await api.habitApi.checkIn('h1', '2026-12-20', { value: 1 })).toMatchObject({ queued: true });
    await api.noteApi.save('2026-12-20', 'my diary');
    for (let i = 0; i < 3; i++) expect(await api.flush()).toBe(false);
    expect(outbox()).toHaveLength(2);
    expect(events).toHaveLength(0); // never claims to have synced
    await online();
    expect(await api.flush()).toBe(true);
    expect(calls.map(c => c.url)).toEqual(['/habits/h1/toggle', '/notes']);
    expect(outbox()).toHaveLength(0);
    expect(events.map(e => e.type)).toContain('hm:synced');
  });
  it('sends changes made while a sync is running', async () => {
    let release;
    respond = (c) => c.url.includes('h1') && new Promise(r => { release = r; });
    await online();
    const first = api.habitApi.checkIn('h1', '2026-12-20', { value: 1 });
    await vi.waitFor(() => expect(release).toBeTypeOf('function'));
    const second = api.habitApi.checkIn('h2', '2026-12-20', { value: 1 });
    release();
    await Promise.all([first, second]);
    expect(calls).toHaveLength(2);
    expect(outbox()).toHaveLength(0);
  });
  it('rapid toggles end on the last state, in order', async () => {
    respond = () => new Promise(r => setTimeout(r, Math.random() * 20));
    await online();
    const jobs = [];
    for (let i = 0; i < 9; i++) jobs.push(api.habitApi.checkIn('h1', '2026-12-20', i % 2 ? null : { value: 1 }));
    await Promise.all(jobs); // every caller gets an answer, replaced ones too
    expect(calls.at(-1).data.completed).toBe(true);
    expect(calls.length).toBeLessThan(9);
    expect(outbox()).toHaveLength(0);
  });
  it('a refused change is reported and does not block the rest', async () => {
    respond = (c) => (c.url.includes('bad') ? { status: 403, json: { message: 'Forbidden' } } : {});
    await online();
    await expect(api.habitApi.checkIn('bad', '2026-12-20', { value: 1 })).rejects.toMatchObject({ response: { status: 403 } });
    await api.habitApi.checkIn('ok', '2026-12-20', { value: 1 });
    expect(outbox()).toHaveLength(0);
  });
  it('waits through expired sessions, rate limits and server errors', async () => {
    let status = 401;
    respond = () => ({ status });
    await online();
    expect(await api.habitApi.checkIn('h1', '2026-12-20', { value: 1 })).toMatchObject({ queued: true });
    for (status of [429, 503]) await api.flush();
    expect(outbox()).toHaveLength(1);
    status = 200;
    await api.flush();
    expect(outbox()).toHaveLength(0);
  });
  it("never sends one user's changes as another, and clears cached data on sign-out", async () => {
    await api.noteApi.save('2026-12-20', 'secret');
    api.writeCache('/notes/u', [{ content: 'secret' }]);
    api.setApiUser(null);
    expect(Object.keys(store).filter(k => k.startsWith('hm:cache'))).toEqual([]);
    await online();
    api.setApiUser('other');
    await api.flush();
    expect(calls).toHaveLength(0);
    api.setApiUser('u');
    await api.flush();
    expect(calls).toHaveLength(1);
  });
  it('rescues changes left behind by the old version', async () => {
    api.setApiUser(null);
    store.setItem('offline_sync_queue', JSON.stringify([
      { method: 'post', url: '/habits/abc/toggle', data: { date: '2026-12-20', value: 1, completed: true } },
      { method: 'put', url: '/goals/g/toggle', data: null }]));
    store.setItem('api_cache_/habits/u', '[]');
    await online();
    api.setApiUser('u');
    await api.flush();
    expect(calls.map(c => c.url)).toEqual(['/habits/abc/toggle']);
    expect(Object.keys(store).some(k => k.startsWith('api_cache_') || k === 'offline_sync_queue')).toBe(false);
  });
  it('reads fall back to the last answer when offline', async () => {
    respond = () => ({ json: [{ _id: 1 }] });
    await online();
    await api.noteApi.getAll('u');
    await offline();
    expect(await api.noteApi.getAll('u')).toEqual({ data: [{ _id: 1 }], stale: true });
    await expect(api.goalApi.getHistory('u')).rejects.toBeTruthy();
  });
});
