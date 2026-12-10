import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import http from 'node:http';
import { after, test } from 'node:test';
import express from 'express';
import chatsRoutes from './chats.js';
import { generateToken } from '../utils/security.js';

const app = express();
app.use(express.json());
app.use('/api/chats', chatsRoutes);

const server = app.listen(0, '127.0.0.1');
await new Promise(resolve => server.once('listening', resolve));
const { port } = server.address();

after(async () => {
  await new Promise((resolve, reject) => {
    server.close(error => (error ? reject(error) : resolve()));
  });
});

function requestJson(path, { method = 'GET', payload, token } = {}) {
  return new Promise((resolve, reject) => {
    const body = payload !== undefined ? JSON.stringify(payload) : null;
    const req = http.request(
      {
        hostname: '127.0.0.1',
        port,
        path,
        method,
        headers: {
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
          ...(body
            ? {
                'Content-Type': 'application/json',
                'Content-Length': Buffer.byteLength(body)
              }
            : {})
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
    if (body) req.write(body);
    req.end();
  });
}

test('creates, stores, renames, isolates, and deletes Co-Pilot chat history', async () => {
  const userAToken = generateToken({ id: crypto.randomUUID(), email: 'a@example.com', name: 'Alice' });
  const userBToken = generateToken({ id: crypto.randomUUID(), email: 'b@example.com', name: 'Bob' });

  const chatId = crypto.randomUUID();

  // Append user message directly (auto-creates chat and derives title)
  const msg1Res = await requestJson(`/api/chats/${chatId}/messages`, {
    method: 'POST',
    token: userAToken,
    payload: {
      role: 'user',
      content: 'Summarize the latest React 19 features for me'
    }
  });
  assert.equal(msg1Res.status, 201);
  const msg1Json = await msg1Res.json();
  assert.equal(msg1Json.success, true);
  assert.equal(msg1Json.chatTitle, 'Summarize the latest React 19 features for me');

  // Append assistant message with steps
  const msg2Res = await requestJson(`/api/chats/${chatId}/messages`, {
    method: 'POST',
    token: userAToken,
    payload: {
      role: 'assistant',
      status: 'done',
      content: 'React 19 introduces Actions, useActionState, and improved server components.',
      steps: [{ phase: 'act', summary: 'Searched React 19 release notes' }]
    }
  });
  assert.equal(msg2Res.status, 201);

  // List chats for user A
  const listARes = await requestJson('/api/chats', { method: 'GET', token: userAToken });
  assert.equal(listARes.status, 200);
  const listAJson = await listARes.json();
  assert.equal(listAJson.data.length, 1);
  assert.equal(listAJson.data[0].id, chatId);
  assert.equal(listAJson.data[0].message_count, 2);

  // User B should NOT see user A's chats
  const listBRes = await requestJson('/api/chats', { method: 'GET', token: userBToken });
  assert.equal(listBRes.status, 200);
  assert.equal((await listBRes.json()).data.length, 0);

  // Load full chat with messages
  const detailRes = await requestJson(`/api/chats/${chatId}`, { method: 'GET', token: userAToken });
  assert.equal(detailRes.status, 200);
  const detailJson = await detailRes.json();
  assert.equal(detailJson.data.messages.length, 2);
  assert.equal(detailJson.data.messages[0].role, 'user');
  assert.equal(detailJson.data.messages[1].role, 'assistant');
  assert.equal(detailJson.data.messages[1].steps.length, 1);

  // Rename chat
  const patchRes = await requestJson(`/api/chats/${chatId}`, {
    method: 'PATCH',
    token: userAToken,
    payload: { title: 'React 19 Overview' }
  });
  assert.equal(patchRes.status, 200);
  assert.equal((await patchRes.json()).data.title, 'React 19 Overview');

  // Delete chat
  const delRes = await requestJson(`/api/chats/${chatId}`, { method: 'DELETE', token: userAToken });
  assert.equal(delRes.status, 200);

  const afterDelRes = await requestJson(`/api/chats/${chatId}`, { method: 'GET', token: userAToken });
  assert.equal(afterDelRes.status, 404);
});
