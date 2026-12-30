import axios from 'axios';
import { auth } from './firebase';

/**
 * Talking to the server.
 *
 * Reads:  get() keeps the last good answer, and falls back to it when offline.
 * Writes: change() puts the write in an outbox saved on the device, then sends
 *         it. An item leaves the outbox only once the server has answered, so
 *         closing the tab or losing signal cannot lose it. Every queued write
 *         sets an absolute state or carries its own id, so resending is safe.
 *
 * Caches and outboxes are kept per user.
 */
const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:5000/api';
const READ_TIMEOUT = 70_000; // a sleeping free-tier server can take a minute to wake
const WRITE_TIMEOUT = 20_000;
const AI_TIMEOUT = 180_000; // several model calls can happen in one request
const MAX_SERVER_ERRORS = 8;

const http = axios.create({ baseURL: API_URL });
http.interceptors.request.use(async (config) => {
  const token = await auth.currentUser?.getIdToken();
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

export const errorMessage = (err, fallback = 'Something went wrong') =>
  err?.response?.data?.message || (err && !err.response ? 'Could not reach the server' : fallback);

/** A MongoDB-style id, so things created offline keep the same id forever. */
export function newId() {
  const bytes = crypto.getRandomValues(new Uint8Array(8));
  return Math.floor(Date.now() / 1000).toString(16).padStart(8, '0') + Array.from(bytes, b => b.toString(16).padStart(2, '0')).join('');
}

// --- Device storage ---------------------------------------------------------

let uid = null;
const cacheKey = (url) => `hm:cache:${uid}:${url}`;
const outboxKey = (user = uid) => `hm:outbox:${user}`;

function load(key, fallback) {
  try {
    return JSON.parse(localStorage.getItem(key)) ?? fallback;
  } catch {
    return fallback;
  }
}
export const readCache = (url) => (uid ? load(cacheKey(url), undefined) : undefined);
export function writeCache(url, data) {
  if (!uid) return;
  try {
    localStorage.setItem(cacheKey(url), JSON.stringify(data));
  } catch {
    localStorage.removeItem(cacheKey(url)); // full: no cache is better than a stale one
  }
}

function removeKeys(match) {
  for (const key of Object.keys(localStorage)) if (match(key)) localStorage.removeItem(key);
}

/** Points storage at a user. Pass null on sign-out to erase cached private data. */
export function setApiUser(next) {
  if (next === uid) return;
  if (!next && uid) removeKeys(k => k.startsWith(`hm:cache:${uid}:`));
  uid = next;
  if (uid) {
    adoptLegacyQueue();
    announce();
    flush();
  }
}

/** Carries unsent check-ins and notes over from the previous version of the app. */
function adoptLegacyQueue() {
  const old = load('offline_sync_queue', []);
  const items = old
    .filter(i => i?.method?.toLowerCase() === 'post' && (/^\/habits\/\w+\/toggle$/.test(i.url) || i.url === '/notes'))
    .map(({ url, data }) => ({ id: newId(), method: 'post', url, data }));
  if (items.length) localStorage.setItem(outboxKey(), JSON.stringify([...load(outboxKey(), []), ...items]));
  removeKeys(k => k === 'offline_sync_queue' || k === 'failed_sync_history' || k.startsWith('api_cache_') || k.startsWith('draft_val_'));
}

// --- Outbox -----------------------------------------------------------------

const waiting = new Map(); // item id -> the promise callbacks of whoever made the change
const listeners = new Set();
let inFlight = null;
let flushing = null;
let retryTimer = null;
let retryDelay = 5_000;

const readOutbox = (user) => load(outboxKey(user), []);
function writeOutbox(items, user = uid) {
  localStorage.setItem(outboxKey(user), JSON.stringify(items));
  announce();
}

let pending = 0;
function announce() {
  pending = uid ? readOutbox().length : 0;
  listeners.forEach(fn => fn());
}
export const pendingCount = () => pending;
export const subscribePending = (fn) => {
  listeners.add(fn);
  return () => listeners.delete(fn);
};
const emit = (name, detail) => window.dispatchEvent(new CustomEvent(name, { detail }));

/**
 * Queues a write and sends it. Resolves with the server's data, or with
 * { queued: true } if it is saved and will be sent later. Rejects only if the
 * server refused it.
 * `key`: a newer write with the same key replaces an unsent older one.
 */
function change(method, url, data, key) {
  const item = { id: newId(), method, url, data, key };
  const isReplaced = (i) => key && i.key === key && i.id !== inFlight;
  const before = readOutbox();
  const rest = before.filter(i => !isReplaced(i));
  try {
    writeOutbox([...rest, item]);
  } catch {
    return send(method, url, data); // storage is full or blocked: send without the safety net
  }
  for (const { id } of before.filter(isReplaced)) {
    waiting.get(id)?.resolve({ data: null, superseded: true });
    waiting.delete(id);
  }
  return new Promise((resolve, reject) => {
    waiting.set(item.id, { resolve, reject });
    flush();
  });
}

/** Sends everything waiting, oldest first. Resolves true when nothing is left. */
export function flush() {
  flushing ??= withLock(drain).finally(() => {
    flushing = null;
    // Something may have been added in the instant between finishing and here
    if (uid && !retryTimer && readOutbox().length) flush();
  });
  return flushing;
}

// Only one tab sends at a time
const withLock = (fn) => (globalThis.navigator?.locks ? navigator.locks.request('hm-outbox', fn) : fn());

async function drain() {
  const user = uid;
  if (!user) return true;
  clearTimeout(retryTimer);
  retryTimer = null;
  let delivered = 0;
  for (;;) {
    const item = readOutbox(user)[0];
    if (!item) break;
    if (uid !== user) return false; // signed out or switched account
    inFlight = item.id;
    let failure = null;
    let response;
    try {
      response = await http({ method: item.method, url: item.url, data: item.data, timeout: WRITE_TIMEOUT });
    } catch (err) {
      failure = err;
    }
    inFlight = null;
    const status = failure?.response?.status;
    const serverError = status >= 500;
    const errors = (item.errors || 0) + (serverError ? 1 : 0);

    if (failure && (!status || status === 401 || status === 408 || status === 429 || (serverError && errors < MAX_SERVER_ERRORS))) {
      // Not delivered, still wanted: keep it, and tell callers it is saved
      if (serverError) writeOutbox(readOutbox(user).map(i => (i.id === item.id ? { ...i, errors } : i)), user);
      for (const { resolve } of waiting.values()) resolve({ data: null, queued: true });
      waiting.clear();
      if (uid === user) {
        retryTimer = setTimeout(() => { retryTimer = null; flush(); }, retryDelay);
        retryDelay = Math.min(retryDelay * 2, 300_000);
      }
      return false;
    }

    // Answered. Remove exactly this item; others may have been added meanwhile
    writeOutbox(readOutbox(user).filter(i => i.id !== item.id), user);
    retryDelay = 5_000;
    const caller = waiting.get(item.id);
    waiting.delete(item.id);
    if (!failure) {
      delivered++;
      caller?.resolve({ data: response.data });
    } else if (caller) {
      caller.reject(failure);
    } else {
      emit('hm:sync-failed', { message: `A saved change was refused: ${errorMessage(failure)}` });
    }
  }
  if (delivered) emit('hm:synced');
  return true;
}

function retryNow() {
  clearTimeout(retryTimer);
  retryTimer = null;
  retryDelay = 5_000;
  if (uid && readOutbox().length) flush();
}
if (typeof window !== 'undefined') {
  window.addEventListener('online', retryNow);
  document.addEventListener('visibilitychange', () => document.visibilityState === 'visible' && retryNow());
}

// --- Requests ---------------------------------------------------------------

/** For actions that need an answer now and make no sense later (accounts, profiles). */
const send = (method, url, data, timeout = READ_TIMEOUT) => http({ method, url, data, timeout });

async function get(url) {
  const user = uid;
  if (readOutbox().length) await flush(); // otherwise the answer would miss our own changes
  try {
    const { data } = await http.get(url, { timeout: READ_TIMEOUT });
    if (uid !== user) return { data };
    if (readOutbox().length) { // changes are still waiting: our copy is newer than this answer
      const cached = readCache(url);
      return cached === undefined ? { data } : { data: cached, stale: true };
    }
    writeCache(url, data);
    return { data };
  } catch (err) {
    const cached = uid === user && (!err.response || err.response.status >= 500) ? readCache(url) : undefined;
    if (cached !== undefined) return { data: cached, stale: true };
    throw err;
  }
}

export const urls = {
  habits: (u) => `/habits/all/${u}`,
  profiles: () => '/profiles',
  user: (u) => `/users/${u}`,
  notes: (u) => `/notes/${u}`,
  tasks: () => '/tasks',
  ai: () => '/ai',
  aiReviews: () => '/ai/reviews'
};

export const habitApi = {
  getAll: (u) => get(urls.habits(u)),
  create: (habit) => change('post', '/habits', habit),
  update: (id, changes) => change('put', `/habits/${id}`, changes),
  reorder: (ids) => change('put', '/habits/order', { ids }, 'order'),
  delete: (id) => change('delete', `/habits/${id}`),
  /** entry: { value, status } or null to clear the day */
  checkIn: (id, date, entry) => change('post', `/habits/${id}/toggle`, entry ? { date, completed: true, ...entry } : { date, completed: false }, `checkin:${id}:${date}`)
};

export const noteApi = {
  getAll: (u) => get(urls.notes(u)),
  save: (date, content) => change('post', '/notes', { date, content }, `note:${date}`),
  delete: (u, date) => change('delete', `/notes/${u}/${date}`, undefined, `note:${date}`)
};

export const taskApi = {
  getAll: () => get(urls.tasks()),
  /** Sends the whole to-do, so a newer change can replace an unsent one */
  save: ({ _id, text, date, completed }) => change('put', `/tasks/${_id}`, { text, date, completed }, `task:${_id}`),
  delete: (id) => change('delete', `/tasks/${id}`, undefined, `task:${id}`)
};

export const userApi = {
  /** Creates the account on first sign-in and returns it */
  sync: (fields) => send('post', '/users/profile', fields),
  updateTheme: (u, theme) => send('patch', `/users/${u}/theme`, { theme }),
  addPushSubscription: (u, subscription) => send('post', `/users/${u}/push-subscription`, { subscription }),
  deleteUser: (u) => send('delete', `/users/${u}`)
};

export const profileApi = {
  getAll: () => get(urls.profiles()),
  create: (profile) => send('post', '/profiles', { _id: newId(), ...profile }),
  update: (id, changes) => send('patch', `/profiles/${id}`, changes),
  delete: (id) => send('delete', `/profiles/${id}`),
  activate: (id) => send('post', `/profiles/${id}/activate`),
  seedHabits: (id, habits) => send('post', `/profiles/${id}/seed-habits`, { habits })
};

/** Unsent check-ins go first, so the AI sees what the user sees. */
const ask = async (path, data) => {
  await flush();
  return send('post', `/ai/${path}`, data, AI_TIMEOUT);
};
export const aiApi = {
  get: () => get(urls.ai()),
  listModels: (provider, key) => send('post', '/ai/models', { provider, key }),
  connect: (connection) => send('put', '/ai', { ...connection, consent: true }, AI_TIMEOUT),
  update: (settings) => send('patch', '/ai', settings),
  listSavedModels: () => send('get', '/ai/models'),
  changeModel: (model) => send('put', '/ai/model', { model }, AI_TIMEOUT),
  disconnect: () => send('delete', '/ai'),
  plan: (goal) => ask('plan', { goal }),
  simplify: () => ask('simplify'),
  rescue: (habitId) => ask('rescue', { habitId }),
  chat: (messages) => ask('chat', { messages }),
  getReviews: () => get(urls.aiReviews()),
  writeReview: () => ask('reviews')
};

export const adminApi = {
  getAllUsers: () => send('get', '/admin/users'),
  getUserHabits: (id) => send('get', `/admin/user-habits/${id}`),
  deleteUser: (id) => send('delete', `/admin/user/${id}`)
};
