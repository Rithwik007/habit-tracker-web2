import Anthropic from '@anthropic-ai/sdk';
import OpenAI from 'openai';
import { z } from 'zod';
import { HttpError } from '../middleware/errors.js';

/**
 * One small interface over every provider:
 *   listModels()                          -> [{ id, name }]
 *   ask({ system, user, schema })         -> an object matching the zod schema
 *   chat({ system, messages, tools })     -> a session; next() runs one model turn
 *
 * Addresses are fixed here. Users choose a provider, never a URL.
 */
export const PROVIDERS = {
  anthropic: { name: 'Anthropic (Claude)', keyUrl: 'https://platform.claude.com/settings/keys', baseURL: 'https://api.anthropic.com' },
  openai: { name: 'OpenAI', keyUrl: 'https://platform.openai.com/api-keys', baseURL: 'https://api.openai.com/v1' },
  gemini: { name: 'Google Gemini', keyUrl: 'https://aistudio.google.com/apikey', baseURL: 'https://generativelanguage.googleapis.com/v1beta/openai' },
  openrouter: { name: 'OpenRouter (many models)', keyUrl: 'https://openrouter.ai/keys', baseURL: 'https://openrouter.ai/api/v1' }
};

const REQUEST = { timeout: 75_000, maxRetries: 1 };
// Some Gemini models hang for minutes at busy times. Waiting or asking the same one
// again does not help, so a stuck or overloaded model hands over to this fast one.
export const GEMINI = { backup: 'models/gemini-3.5-flash-lite', request: { timeout: 30_000, maxRetries: 1 }, firstTry: { timeout: 20_000, maxRetries: 0 } };
const MAX_TOKENS = 16_000; // room for models that think before answering
// Preselected when the key can use them; people can pick anything else
const SUGGESTED = { anthropic: 'claude-opus-5-6', gemini: GEMINI.backup };

export class AiError extends HttpError {
  constructor(code, message) {
    super(code === 'busy' ? 429 : 422, message);
    this.code = code;
  }
}

// Providers disagree on the shape of errors, so look at all of it
const errorText = (err) => `${err?.code || ''} ${err?.message || ''} ${JSON.stringify(err?.error ?? '')}`.toLowerCase();
const BAD_KEY = /api[ _]key not valid|valid api key|invalid api key|api_key_invalid/;

/** Turns any provider failure into a message for the user. Nothing here may include the key. */
function explain(err) {
  if (err instanceof AiError) return err;
  const status = err?.status;
  const text = errorText(err);
  console.warn(`[ai] provider error status=${status ?? 'none'} type=${err?.constructor?.name}`);
  if (status === 402 || /insufficient_quota|credit balance|billing/.test(text)) return new AiError('credit', 'Your AI account has no credit left. Add credit with your provider, then try again.');
  if (status === 401 || status === 403 || BAD_KEY.test(text)) return new AiError('key', 'Your AI provider did not accept the key. Check it in the AI settings.');
  if (status === 404) return new AiError('model', 'That AI model is not available with your key. Pick another one in the AI settings.');
  if (/Timeout/.test(err?.constructor?.name)) return new AiError('slow', 'Your AI took too long to answer. Try again, or pick a faster model in the AI settings.');
  if (status === 429) return new AiError('busy', 'Your AI provider says you are sending too much right now. Wait a minute and try again.');
  if (status === undefined || status >= 500) return new AiError('provider', 'Your AI provider is not responding. Please try again shortly.');
  return new AiError('model', 'This AI model could not handle the request. Try another model in the AI settings.');
}
async function guarded(fn) {
  try {
    return await fn();
  } catch (err) {
    throw explain(err);
  }
}

function jsonSchema(schema) {
  const { $schema, ...rest } = z.toJSONSchema(schema); // eslint-disable-line no-unused-vars
  return rest;
}

/** Reads JSON even when a model wraps it in prose or a code fence. */
export function readJson(text) {
  const start = text.indexOf('{');
  const end = text.lastIndexOf('}');
  if (start === -1 || end < start) throw new AiError('answer', 'The AI gave an unreadable answer. Please try again.');
  try {
    return JSON.parse(text.slice(start, end + 1));
  } catch {
    throw new AiError('answer', 'The AI gave an unreadable answer. Please try again.');
  }
}
const inPrompt = (schema) => `\n\nReply with one JSON object only, matching this JSON Schema:\n${JSON.stringify(jsonSchema(schema))}`;

/**
 * Not every model supports strict output. If the full request is refused as
 * invalid, try once more in the plainest form.
 */
async function withFallback(full, plain) {
  try {
    return await full();
  } catch (err) {
    if ((err?.status !== 400 && err?.status !== 422) || BAD_KEY.test(errorText(err))) throw err;
    return plain();
  }
}

// --- Anthropic --------------------------------------------------------------

// Models that accept server-side fallbacks when a safety check declines a harmless request
const FALLBACK_MODELS = /^claude-(fable-5-[12]|opus-5(-[56])?|sonnet-5-[56])$/;

function anthropicProvider({ apiKey, model, baseURL, beforeRequest }) {
  const client = new Anthropic({ apiKey, authToken: null, baseURL, ...REQUEST });
  const create = async (body, plain) => {
    await beforeRequest();
    if (!plain && FALLBACK_MODELS.test(model)) {
      return client.beta.messages.create({ ...body, betas: ['server-side-fallback-2026-07-01'], fallbacks: 'default' });
    }
    return client.messages.create(body);
  };
  const textOf = (content) => content.filter(b => b.type === 'text').map(b => b.text);
  const checkStop = (response) => {
    if (response.stop_reason === 'refusal') throw new AiError('refused', 'The AI declined that request. Try wording it differently.');
    if (!['end_turn', 'tool_use', 'stop_sequence'].includes(response.stop_reason)) throw new AiError('answer', 'The AI could not finish its answer. Please try again.');
    return response;
  };

  return {
    async listModels() {
      const models = [];
      for await (const m of client.models.list({ limit: 100 })) models.push({ id: m.id, name: m.display_name || m.id });
      return { models, suggested: models.find(m => m.id === SUGGESTED.anthropic)?.id ?? null };
    },
    async ask({ system, user, schema }) {
      const base = { model, max_tokens: MAX_TOKENS, messages: [{ role: 'user', content: user }] };
      const response = checkStop(await withFallback(
        () => create({ ...base, system, output_config: { format: { type: 'json_schema', schema: jsonSchema(schema) } } }),
        () => create({ ...base, system: system + inPrompt(schema) }, true)
      ));
      return readJson(textOf(response.content).at(-1) || '');
    },
    chat({ system, messages, tools }) {
      const history = messages.map(m => ({ role: m.role, content: m.text }));
      const definitions = (strict) => tools.map(t => ({ name: t.name, description: t.description, input_schema: jsonSchema(t.schema), ...(strict ? { strict: true } : {}) }));
      return {
        async next() {
          const body = { model, max_tokens: MAX_TOKENS, system, messages: history };
          const response = checkStop(await withFallback(
            () => create({ ...body, tools: definitions(true) }),
            () => create({ ...body, tools: definitions(false) }, true)
          ));
          history.push({ role: 'assistant', content: response.content }); // whole turn, unchanged
          const calls = response.stop_reason === 'tool_use' ? response.content.filter(b => b.type === 'tool_use').map(b => ({ id: b.id, name: b.name, input: b.input })) : [];
          return { text: textOf(response.content).join('\n').trim(), calls };
        },
        answer(results) {
          history.push({ role: 'user', content: results.map(r => ({ type: 'tool_result', tool_use_id: r.id, content: r.text, ...(r.failed ? { is_error: true } : {}) })) });
        }
      };
    }
  };
}

// --- OpenAI and services that speak its protocol ----------------------------

const NOT_CHAT = /embed|whisper|tts|audio|image|dall-e|moderation|realtime|transcri|sora|veo|imagen|lyria|aqa|live/i;

function openAiProvider({ provider, apiKey, model: chosen, baseURL, beforeRequest, useBackup }) {
  let model = chosen; // may move to the backup, and then stays there for this job
  const client = new OpenAI({ apiKey, baseURL, organization: null, project: null, ...(provider === 'gemini' ? GEMINI.request : REQUEST) });
  const strict = provider !== 'gemini'; // its compatibility layer does not document strict tools
  const cap = provider === 'openai' ? { max_completion_tokens: MAX_TOKENS }
    : { max_tokens: MAX_TOKENS, ...(provider === 'gemini' ? { reasoning_effort: 'low' } : {}) }; // these tasks are small; deep thinking only adds waiting
  const send = async (body) => {
    if (provider !== 'gemini' || !useBackup || model === GEMINI.backup) return client.chat.completions.create({ ...body, model });
    try {
      return await client.chat.completions.create({ ...body, model }, GEMINI.firstTry);
    } catch (err) {
      if (err?.status !== undefined && err.status !== 429 && err.status < 500) throw err;
      console.warn(`[ai] gemini model stuck or overloaded, status=${err?.status ?? 'none'}; using the backup model`);
      await beforeRequest();
      let answer;
      try {
        answer = await client.chat.completions.create({ ...body, model: GEMINI.backup });
      } catch {
        throw err; // the first problem is the one the user can act on
      }
      model = GEMINI.backup;
      return answer;
    }
  };
  const create = async (body) => {
    await beforeRequest();
    const choice = (await send(body)).choices?.[0];
    if (!choice?.message) throw new AiError('answer', 'The AI sent an empty answer. Please try again.');
    if (choice.message.refusal || choice.finish_reason === 'content_filter') throw new AiError('refused', 'The AI declined that request. Try wording it differently.');
    if (choice.finish_reason === 'length') throw new AiError('answer', 'The AI could not finish its answer. Please try again.');
    return choice;
  };

  return {
    async listModels() {
      if (provider === 'openrouter') await client.get('/key'); // its model list may not check the key
      const models = [];
      for await (const m of client.models.list()) if (!NOT_CHAT.test(m.id)) models.push({ id: m.id, name: m.name || m.id.replace(/^models\//, ''), created: m.created || 0 });
      models.sort((a, b) => b.created - a.created);
      return { models: models.map(({ id, name }) => ({ id, name })), suggested: models.find(m => m.id === SUGGESTED[provider])?.id ?? null };
    },
    async ask({ system, user, schema }) {
      const messages = (sys) => [{ role: 'system', content: sys }, { role: 'user', content: user }];
      const choice = await withFallback(
        () => create({ ...cap, messages: messages(system), response_format: { type: 'json_schema', json_schema: { name: 'answer', strict: true, schema: jsonSchema(schema) } } }),
        () => create({ messages: messages(system + inPrompt(schema)) })
      );
      return readJson(choice.message.content || '');
    },
    chat({ system, messages, tools }) {
      const history = [{ role: 'system', content: system }, ...messages.map(m => ({ role: m.role, content: m.text }))];
      const definitions = (isStrict) => tools.map(t => ({ type: 'function', function: { name: t.name, description: t.description, parameters: jsonSchema(t.schema), ...(isStrict ? { strict: true } : {}) } }));
      return {
        async next() {
          const { message } = await withFallback(
            () => create({ ...cap, messages: history, tools: definitions(strict) }),
            () => create({ messages: history, tools: definitions(false) })
          );
          history.push(message); // unchanged: some providers attach signatures they need back
          const calls = (message.tool_calls || []).filter(c => c.type === 'function').map(c => {
            let input;
            try { input = JSON.parse(c.function.arguments || '{}'); } catch { input = undefined; }
            return { id: c.id, name: c.function.name, input };
          });
          return { text: (message.content || '').trim(), calls };
        },
        answer(results) {
          for (const r of results) history.push({ role: 'tool', tool_call_id: r.id, content: r.text });
        }
      };
    }
  };
}

/**
 * beforeRequest runs before every billed request; it enforces the daily limit.
 * useBackup lets a stuck Gemini model hand over; off when testing one exact model.
 */
export function connect({ provider, apiKey, model, beforeRequest = async () => {}, useBackup = false }) {
  const { baseURL } = PROVIDERS[provider];
  const ai = provider === 'anthropic'
    ? anthropicProvider({ apiKey, model, baseURL, beforeRequest })
    : openAiProvider({ provider, apiKey, model, baseURL, beforeRequest, useBackup });
  return {
    listModels: () => guarded(() => ai.listModels()),
    ask: (request) => guarded(() => ai.ask(request)),
    chat(request) {
      const session = ai.chat(request);
      return { next: () => guarded(() => session.next()), answer: session.answer };
    }
  };
}
