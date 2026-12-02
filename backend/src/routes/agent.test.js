import assert from 'node:assert/strict';
import http from 'node:http';
import { after, test } from 'node:test';
import express from 'express';
import agentRoutes, {
  extractUsageMetadata,
  serializeHistory,
  serializeObservation,
  validateAgentAction
} from './agent.js';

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

test('serializes browser observations into compact structured text without verbose JSON', () => {
  const observation = {
    activeTab: {
      id: 'tab-1',
      title: 'Sign in - Example',
      url: 'https://example.com/login',
      isLoading: false,
      isIncognito: false
    },
    tabs: [
      { id: 'tab-1', title: 'Sign in - Example', url: 'https://example.com/login', isActive: true },
      { id: 'tab-2', title: 'Docs', url: 'https://example.com/docs', isActive: false }
    ],
    dom: {
      url: 'https://example.com/login',
      title: 'Sign in - Example',
      description: 'Account login page',
      headings: [{ level: 'h1', text: 'Welcome back' }],
      tablesCount: 0,
      linksCount: 2,
      media: [],
      interactiveElements: [
        { index: 0, tag: 'input', type: 'email', placeholder: 'Email', ariaLabel: 'Email', name: 'email', focused: true },
        { index: 1, tag: 'input', type: 'password', placeholder: 'Password', ariaLabel: 'Password', name: 'password' },
        { index: 2, tag: 'input', type: 'checkbox', ariaLabel: 'Remember me', checked: true },
        { index: 3, tag: 'button', type: 'submit', role: 'button', text: 'Sign in', name: 'header-signin' },
        { index: 4, tag: 'button', type: 'submit', role: 'button', text: 'Sign in', name: 'form-signin', disabled: true },
        { index: 5, tag: 'a', text: 'Forgot password?', href: 'https://example.com/reset' }
      ],
      textExcerpt: 'Please enter your email and password to continue.'
    }
  };

  const compact = serializeObservation(observation);
  assert.match(compact, /^ACTIVE_TAB: \[id=tab-1\] "Sign in - Example" <https:\/\/example\.com\/login>/);
  assert.match(compact, /OTHER_TABS:\n- \[id=tab-2\] "Docs" <https:\/\/example\.com\/docs>/);
  assert.match(compact, /textbox "Email" \[id=0\] \(focused\) type=email/);
  assert.match(compact, /textbox "Password" \[id=1\] type=password/);
  assert.match(compact, /checkbox "Remember me" \[id=2\] \(checked\)/);
  assert.match(compact, /button "Sign in" \[id=3\] name="header-signin"/);
  assert.match(compact, /button "Sign in" \[id=4\] \(disabled\) name="form-signin"/);
  assert.match(compact, /link "Forgot password\?" \[id=5\] -> https:\/\/example\.com\/reset/);
  assert.doesNotMatch(compact, /"interactiveElements"/);
  assert.doesNotMatch(compact, /"ariaLabel"/);
  assert.ok(compact.length < JSON.stringify(observation).length);
});

test('serializes Accessibility Tree node objects into compact role-name-id lines', () => {
  const axObservation = {
    nodes: [
      { role: 'button', name: 'Sign in', nodeId: '123', enabled: true, focused: false },
      { role: 'textbox', name: 'Email', nodeId: '15', enabled: true, focused: true },
      { role: 'button', name: 'Submit', nodeId: '16', enabled: false, focused: false }
    ]
  };

  const compact = serializeObservation(axObservation);
  assert.equal(
    compact,
    [
      'ELEMENTS:',
      'button "Sign in" [id=123]',
      'textbox "Email" [id=15] (focused)',
      'button "Submit" [id=16] (disabled)'
    ].join('\n')
  );
});

test('serializes action history concisely without historical thought strings', () => {
  const history = [
    {
      step: 1,
      action: {
        type: 'click',
        selector: '#login-button',
        thought: 'I should click the login button because the user wants to sign in'
      },
      result: 'success'
    },
    {
      step: 2,
      action: {
        type: 'type',
        elementIndex: 4,
        text: 'hello world',
        submit: true,
        thought: 'Typing query into search box'
      },
      error: 'Input element [id=4] was not found or became stale.'
    }
  ];

  const compact = serializeHistory(history);
  assert.equal(
    compact,
    [
      '1. click #login-button -> success',
      '2. type id=4 "hello world" [submit] -> ERROR: Input element [id=4] was not found or became stale.'
    ].join('\n')
  );
  assert.doesNotMatch(compact, /I should click the login button/);
  assert.doesNotMatch(compact, /Typing query into search box/);
});

test('logs actual token usage metadata separately for primary and fallback model requests', async () => {
  process.env.GEMINI_API_KEY = 'test-key';
  const infoLogs = [];
  const originalInfo = console.info;
  console.info = (...args) => infoLogs.push(args.join(' '));

  try {
    let capturedPrompt = '';
    const upstreamResponses = [
      new Response(JSON.stringify({
        error: { message: 'Model is overloaded.' },
        usageMetadata: { promptTokenCount: 120, candidatesTokenCount: 0, totalTokenCount: 120 }
      }), { status: 503 }),
      new Response(JSON.stringify({
        usage: { total_input_tokens: 120, total_output_tokens: 25, total_tokens: 145 },
        steps: [{ type: 'model_output', content: [{ type: 'text', text: JSON.stringify({ type: 'click', elementIndex: 0 }) }] }]
      }), { status: 200 })
    ];

    globalThis.fetch = async (url, options) => {
      if (url === 'https://generativelanguage.googleapis.com/v1beta/interactions') {
        capturedPrompt = JSON.parse(options.body).input;
        return upstreamResponses.shift();
      }
      return originalFetch(url, options);
    };

    const response = await postRespond({
      taskId: 'task-usage-1',
      goal: 'Click Sign in',
      step: 2,
      history: [
        { step: 1, action: { type: 'navigate', url: 'https://example.com', thought: 'Secret verbose reasoning' }, result: 'Navigated' }
      ],
      observation: {
        activeTab: { id: 'tab-1', title: 'Example', url: 'https://example.com' },
        tabs: [{ id: 'tab-1', title: 'Example', url: 'https://example.com', isActive: true }],
        dom: {
          url: 'https://example.com',
          title: 'Example',
          interactiveElements: [{ index: 0, tag: 'button', text: 'Sign in' }]
        }
      }
    });

    assert.equal(response.status, 200);
    assert.doesNotMatch(capturedPrompt, /Secret verbose reasoning/);
    assert.match(capturedPrompt, /1\. navigate https:\/\/example\.com -> Navigated/);
    assert.match(capturedPrompt, /button "Sign in" \[id=0\]/);

    assert.equal(infoLogs.length, 2);
    assert.match(
      infoLogs[0],
      /\[Agent Usage\] taskId=task-usage-1 step=2 model=gemini-3\.8-flash status=503 promptTokenCount=120 candidatesTokenCount=0 totalTokenCount=120/
    );
    assert.match(
      infoLogs[1],
      /\[Agent Usage\] taskId=task-usage-1 step=2 model=gemini-3\.6-flash status=200 promptTokenCount=120 candidatesTokenCount=25 totalTokenCount=145/
    );

    assert.equal(extractUsageMetadata({}), null);
    assert.deepEqual(
      extractUsageMetadata({ usageMetadata: { promptTokenCount: 10, candidatesTokenCount: 5, totalTokenCount: 15 } }),
      { promptTokenCount: 10, candidatesTokenCount: 5, totalTokenCount: 15 }
    );
  } finally {
    console.info = originalInfo;
  }
});

test('validates window, dialog, and cross-tab/cross-window target routing actions', async () => {
  process.env.GEMINI_API_KEY = 'test-key';

  mockGeminiText(JSON.stringify({ type: 'click', elementIndex: 2, tabId: 'tab-2', thought: 'Clicking background tab button' }));
  let response = await postRespond({ goal: 'Click Confirm in background tab' });
  assert.equal(response.status, 200);
  assert.deepEqual((await response.json()).action, {
    type: 'click',
    elementIndex: 2,
    tabId: 'tab-2',
    thought: 'Clicking background tab button'
  });

  mockGeminiText(JSON.stringify({ type: 'type', elementIndex: 0, windowId: 3, text: 'test', submit: true }));
  response = await postRespond({ goal: 'Type into popup window input' });
  assert.equal(response.status, 200);
  assert.deepEqual((await response.json()).action, {
    type: 'type',
    elementIndex: 0,
    windowId: 3,
    text: 'test',
    submit: true,
    clear: true,
    thought: ''
  });

  mockGeminiText(JSON.stringify({ type: 'window', operation: 'focus', windowId: 3, thought: 'Focusing popup' }));
  response = await postRespond({ goal: 'Focus popup window 3' });
  assert.equal(response.status, 200);
  assert.deepEqual((await response.json()).action, {
    type: 'window',
    operation: 'focus',
    windowId: 3,
    thought: 'Focusing popup'
  });

  mockGeminiText(JSON.stringify({ type: 'dialog', decision: 'accept', promptText: 'yes', tabId: 'tab-2' }));
  response = await postRespond({ goal: 'Accept confirmation dialog' });
  assert.equal(response.status, 200);
  assert.deepEqual((await response.json()).action, {
    type: 'dialog',
    decision: 'accept',
    promptText: 'yes',
    tabId: 'tab-2',
    thought: ''
  });

  assert.ok(validateAgentAction({ type: 'window', operation: 'focus', windowId: 0 }).error);
  assert.ok(validateAgentAction({ type: 'dialog', decision: 'invalid' }).error);
});

test('serializes multi-tab, popup window, webpage modal, and JS dialog observations compactly', () => {
  const globalObs = {
    activeTab: { id: 'tab-1', title: 'Workspace', url: 'https://app.example.com', isLoading: false, isIncognito: false },
    tabs: [
      { id: 'tab-1', title: 'Workspace', url: 'https://app.example.com', isActive: true },
      {
        id: 'tab-2',
        title: 'Auth Popup Tab',
        url: 'https://accounts.example.com/consent',
        isActive: false,
        isPopup: true,
        dom: {
          dialogs: [{ role: 'dialog', label: 'Grant Access', isModal: true, textExcerpt: 'Allow app access?' }],
          interactiveElements: [
            { index: 0, tag: 'button', text: 'Allow', inDialog: true }
          ]
        }
      }
    ],
    windows: [
      { windowId: 1, type: 'main', title: 'AI-Browser', isCurrentWindow: true },
      {
        windowId: 4,
        type: 'popup',
        title: 'Payment Verification',
        url: 'https://pay.example.com/verify',
        isCurrentWindow: false,
        isPopup: true,
        dom: {
          jsDialogs: [{ type: 'confirm', message: 'Proceed with verification?', outcome: 'dismissed (auto-safe)' }],
          interactiveElements: [{ index: 0, tag: 'button', text: 'Continue' }]
        }
      }
    ],
    recentPopups: [{ kind: 'window', windowId: 4, title: 'Payment Verification', url: 'https://pay.example.com/verify' }],
    unloadDialogs: [{ url: 'https://app.example.com', message: 'Unsaved changes.' }],
    dom: {
      url: 'https://app.example.com',
      title: 'Workspace',
      dialogs: [{ role: 'alertdialog', label: 'Session Timeout', isModal: true, textExcerpt: 'Extend session?' }],
      jsDialogs: [{ type: 'alert', message: 'Saved!', outcome: 'accepted' }],
      interactiveElements: [
        { index: 0, tag: 'button', text: 'Extend', inDialog: true },
        { index: 1, tag: 'a', text: 'Dashboard', href: 'https://app.example.com/dash' }
      ],
      textExcerpt: 'Workspace content'
    }
  };

  const text = serializeObservation(globalObs);
  assert.match(text, /UNLOAD_DIALOGS:/);
  assert.match(text, /RECENT_POPUPS:/);
  assert.match(text, /OTHER_TABS:/);
  assert.match(text, /\[id=tab-2\] "Auth Popup Tab" <https:\/\/accounts\.example\.com\/consent> \(popup\)/);
  assert.match(text, /OTHER_WINDOWS:/);
  assert.match(text, /\[windowId=4\] \(popup\) "Payment Verification" <https:\/\/pay\.example\.com\/verify>/);
  assert.match(text, /DIALOGS:\n- alertdialog "Session Timeout" \(modal\): Extend session\?/);
  assert.match(text, /JS_DIALOGS:\n- alert "Saved!" -> accepted/);
  assert.match(text, /button "Extend" \[id=0\] \(in-dialog\)/);

  const hist = serializeHistory([
    { step: 1, action: { type: 'click', elementIndex: 0, tabId: 'tab-2', thought: 'Hidden' }, result: 'Clicked "Allow"' },
    { step: 2, action: { type: 'window', operation: 'focus', windowId: 4 }, result: 'Focused window 4' },
    { step: 3, action: { type: 'dialog', decision: 'accept', windowId: 4 }, result: 'Prepared JS dialog policy' }
  ]);
  assert.equal(
    hist,
    [
      '1. click id=0 [tab=tab-2] -> Clicked "Allow"',
      '2. window focus 4 -> Focused window 4',
      '3. dialog accept [win=4] -> Prepared JS dialog policy'
    ].join('\n')
  );
});
