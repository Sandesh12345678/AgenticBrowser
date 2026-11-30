import assert from 'node:assert/strict';
import http from 'node:http';
import { after, test } from 'node:test';
import express from 'express';
import agentRoutes, { validateAgentAction } from './agent.js';

const app = express();
app.use(express.json());
app.use('/api/agent', agentRoutes);

const server = app.listen(0, '127.0.0.1');
await new Promise(resolve => server.once('listening', resolve));
const { port } = server.address();
const originalFetch = globalThis.fetch;
const originalApiKey = process.env.GEMINI_API_KEY;

after(async () => {
  globalThis.fetch = originalFetch;
  if (originalApiKey === undefined) {
    delete process.env.GEMINI_API_KEY;
  } else {
    process.env.GEMINI_API_KEY = originalApiKey;
  }
  await new Promise((resolve, reject) => {
    server.close(error => error ? reject(error) : resolve());
  });
});

function postRespond(payload = { goal: 'Hello' }) {
  return new Promise((resolve, reject) => {
    const body = JSON.stringify(payload);
    const req = http.request(
      {
        hostname: '127.0.0.1',
        port,
        path: '/api/agent/respond',
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Content-Length': Buffer.byteLength(body)
        }
      },
      res => {
        let raw = '';
        res.setEncoding('utf8');
        res.on('data', chunk => { raw += chunk; });
        res.on('end', () => {
          resolve({
            status: res.statusCode,
            json: async () => JSON.parse(raw)
          });
        });
      }
    );
    req.on('error', reject);
    req.write(body);
    req.end();
  });
}

function mockGeminiText(text) {
  globalThis.fetch = async (url, options) => {
    if (url === 'https://generativelanguage.googleapis.com/v1beta/interactions') {
      return new Response(JSON.stringify({
        steps: [{ type: 'model_output', content: [{ type: 'text', text }] }]
      }), { status: 200 });
    }
    return originalFetch(url, options);
  };
}

test('uses the fallback model after a primary-model overload', async () => {
  process.env.GEMINI_API_KEY = 'test-key';
  const models = [];
  const upstreamResponses = [
    new Response(JSON.stringify({ error: { message: 'Model is overloaded.' } }), { status: 503 }),
    new Response(JSON.stringify({
      steps: [{ type: 'model_output', content: [{ type: 'text', text: JSON.stringify({ type: 'done', answer: 'Hello back.' }) }] }]
    }), { status: 200 })
  ];

  globalThis.fetch = async (url, options) => {
    if (url === 'https://generativelanguage.googleapis.com/v1beta/interactions') {
      models.push(JSON.parse(options.body).model);
      return upstreamResponses.shift();
    }
    return originalFetch(url, options);
  };

  const response = await postRespond();
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), {
    success: true,
    action: { type: 'done', answer: 'Hello back.', thought: '' },
    text: 'Hello back.'
  });
  assert.deepEqual(models, ['gemini-3.8-flash', 'gemini-3.6-flash']);
});

test('returns validated navigate, search_web, click, type, scrape, play_media, and ask_user actions', async () => {
  process.env.GEMINI_API_KEY = 'test-key';

  mockGeminiText('```json\n{"type":"navigate","url":"https://example.com","newTab":true,"thought":"Opening target site"}\n```');
  let response = await postRespond({ goal: 'Open example.com in a new tab', step: 1 });
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), {
    success: true,
    action: { type: 'navigate', url: 'https://example.com/', newTab: true, thought: 'Opening target site' },
    text: 'Opening target site'
  });

  mockGeminiText(JSON.stringify({ type: 'search_web', query: 'Electron 35 release notes', engine: 'duckduckgo', thought: 'Searching web' }));
  response = await postRespond({ goal: 'Search Electron 35 release notes' });
  assert.equal(response.status, 200);
  assert.deepEqual((await response.json()).action, {
    type: 'search_web',
    query: 'Electron 35 release notes',
    engine: 'duckduckgo',
    newTab: false,
    thought: 'Searching web'
  });

  mockGeminiText(JSON.stringify({ type: 'click', elementIndex: 4, thought: 'Clicking result' }));
  response = await postRespond({ goal: 'Click the fourth link' });
  assert.equal(response.status, 200);
  assert.deepEqual((await response.json()).action, {
    type: 'click',
    elementIndex: 4,
    thought: 'Clicking result'
  });

  mockGeminiText(JSON.stringify({ type: 'type', elementIndex: 1, text: 'Doraemon song', submit: true, thought: 'Entering search query' }));
  response = await postRespond({ goal: 'Type Doraemon song and submit' });
  assert.equal(response.status, 200);
  assert.deepEqual((await response.json()).action, {
    type: 'type',
    elementIndex: 1,
    text: 'Doraemon song',
    submit: true,
    clear: true,
    thought: 'Entering search query'
  });

  mockGeminiText(JSON.stringify({ type: 'scrape', mode: 'tables', format: 'csv', thought: 'Extracting table as CSV' }));
  response = await postRespond({ goal: 'Scrape the table as CSV' });
  assert.equal(response.status, 200);
  assert.deepEqual((await response.json()).action, {
    type: 'scrape',
    mode: 'tables',
    format: 'csv',
    thought: 'Extracting table as CSV'
  });

  mockGeminiText(JSON.stringify({ type: 'play_media', thought: 'Starting media playback' }));
  response = await postRespond({ goal: 'Play the video' });
  assert.equal(response.status, 200);
  assert.deepEqual((await response.json()).action, {
    type: 'play_media',
    thought: 'Starting media playback'
  });

  mockGeminiText(JSON.stringify({ type: 'ask_user', reason: 'auth', message: 'Please log in manually to continue.' }));
  response = await postRespond({ goal: 'Check my bank balance' });
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), {
    success: true,
    action: {
      type: 'ask_user',
      reason: 'auth',
      message: 'Please log in manually to continue.',
      thought: ''
    },
    text: 'Please log in manually to continue.'
  });
});

test('rejects unsafe navigation URLs and unsupported action types', async () => {
  process.env.GEMINI_API_KEY = 'test-key';

  mockGeminiText(JSON.stringify({ type: 'navigate', url: 'javascript:alert(1)' }));
  let response = await postRespond();
  assert.equal(response.status, 502);
  assert.equal((await response.json()).success, false);

  mockGeminiText(JSON.stringify({ type: 'youtube_search', query: 'Doraemon song' }));
  response = await postRespond();
  assert.equal(response.status, 502);
  assert.match((await response.json()).message, /Unsupported agent action type: youtube_search/);

  assert.ok(validateAgentAction({ type: 'scroll', direction: 'down', amount: 500 }).action);
  assert.ok(validateAgentAction({ type: 'tab', operation: 'back' }).action);
});

test('does not retry quota errors on another model', async () => {
  process.env.GEMINI_API_KEY = 'test-key';
  const models = [];

  globalThis.fetch = async (url, options) => {
    if (url === 'https://generativelanguage.googleapis.com/v1beta/interactions') {
      models.push(JSON.parse(options.body).model);
      return new Response(JSON.stringify({ error: { message: 'Quota exceeded.' } }), { status: 429 });
    }
    return originalFetch(url, options);
  };

  const response = await postRespond();
  assert.equal(response.status, 502);
  assert.deepEqual(await response.json(), { success: false, message: 'Quota exceeded.' });
  assert.deepEqual(models, ['gemini-3.8-flash']);
});

test('tries a lighter model when both primary and first fallback are overloaded', async () => {
  process.env.GEMINI_API_KEY = 'test-key';
  const models = [];
  const upstreamResponses = [
    new Response(JSON.stringify({ error: { message: 'Model is overloaded.' } }), { status: 503 }),
    new Response(JSON.stringify({ error: { message: 'Model is overloaded.' } }), { status: 503 }),
    new Response(JSON.stringify({
      steps: [{ type: 'model_output', content: [{ type: 'text', text: 'Hello back.' }] }]
    }), { status: 200 })
  ];

  globalThis.fetch = async (url, options) => {
    if (url === 'https://generativelanguage.googleapis.com/v1beta/interactions') {
      models.push(JSON.parse(options.body).model);
      return upstreamResponses.shift();
    }
    return originalFetch(url, options);
  };

  const response = await postRespond();
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), {
    success: true,
    action: { type: 'done', answer: 'Hello back.', thought: '' },
    text: 'Hello back.'
  });
  assert.deepEqual(models, ['gemini-3.8-flash', 'gemini-3.6-flash', 'gemini-3.5-flash-lite']);
});

test('tries the fallback model when the primary model times out', async () => {
  process.env.GEMINI_API_KEY = 'test-key';
  const models = [];

  globalThis.fetch = async (url, options) => {
    if (url === 'https://generativelanguage.googleapis.com/v1beta/interactions') {
      const model = JSON.parse(options.body).model;
      models.push(model);
      if (model === 'gemini-3.8-flash') {
        throw new DOMException('The operation was aborted due to timeout', 'TimeoutError');
      }
      return new Response(JSON.stringify({
        steps: [{ type: 'model_output', content: [{ type: 'text', text: 'Fallback reply.' }] }]
      }), { status: 200 });
    }
    return originalFetch(url, options);
  };

  const response = await postRespond();
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), {
    success: true,
    action: { type: 'done', answer: 'Fallback reply.', thought: '' },
    text: 'Fallback reply.'
  });
  assert.deepEqual(models, ['gemini-3.8-flash', 'gemini-3.6-flash']);
});

test('tries the lighter fallback when the first fallback times out', async () => {
  process.env.GEMINI_API_KEY = 'test-key';
  const models = [];

  globalThis.fetch = async (url, options) => {
    if (url === 'https://generativelanguage.googleapis.com/v1beta/interactions') {
      const model = JSON.parse(options.body).model;
      models.push(model);
      if (model !== 'gemini-3.5-flash-lite') {
        throw new DOMException('The operation was aborted due to timeout', 'TimeoutError');
      }
      return new Response(JSON.stringify({
        steps: [{ type: 'model_output', content: [{ type: 'text', text: 'Lighter fallback reply.' }] }]
      }), { status: 200 });
    }
    return originalFetch(url, options);
  };

  const response = await postRespond();
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), {
    success: true,
    action: { type: 'done', answer: 'Lighter fallback reply.', thought: '' },
    text: 'Lighter fallback reply.'
  });
  assert.deepEqual(models, ['gemini-3.8-flash', 'gemini-3.6-flash', 'gemini-3.5-flash-lite']);
});

test('reports all models that timed out after exhausting fallbacks', async () => {
  process.env.GEMINI_API_KEY = 'test-key';
  const models = [];

  globalThis.fetch = async (url, options) => {
    if (url === 'https://generativelanguage.googleapis.com/v1beta/interactions') {
      const model = JSON.parse(options.body).model;
      models.push(model);
      throw new DOMException('The operation was aborted due to timeout', 'TimeoutError');
    }
    return originalFetch(url, options);
  };

  const response = await postRespond();
  assert.equal(response.status, 504);
  assert.deepEqual(await response.json(), {
    success: false,
    message: 'Gemini timed out while trying these models: gemini-3.8-flash, gemini-3.6-flash, gemini-3.5-flash-lite.'
  });
  assert.deepEqual(models, ['gemini-3.8-flash', 'gemini-3.6-flash', 'gemini-3.5-flash-lite']);
});

test('reports the transport error when a fallback request cannot connect', async () => {
  process.env.GEMINI_API_KEY = 'test-key';
  globalThis.fetch = async (url, options) => {
    if (url === 'https://generativelanguage.googleapis.com/v1beta/interactions') {
      const model = JSON.parse(options.body).model;
      if (model === 'gemini-3.8-flash') {
        return new Response(JSON.stringify({ error: { message: 'Model is overloaded.' } }), { status: 503 });
      }
      const error = new TypeError('fetch failed');
      error.cause = { code: 'ETIMEDOUT' };
      throw error;
    }
    return originalFetch(url, options);
  };

  const response = await postRespond();
  assert.equal(response.status, 502);
  assert.match((await response.json()).message, /fallback model gemini-3\.6-flash could not be reached \(ETIMEDOUT\)/);
});
