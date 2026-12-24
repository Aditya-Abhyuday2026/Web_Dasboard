import assert from 'node:assert/strict';
import { test } from 'node:test';
import { QUESTIONS } from '../public/form-questions.js';
import { createDashboard } from '../server.js';

const ID = '3f6c1b2e-8c1a-4f5e-9d2b-7a1c0e4b5d6f';
async function run(options, use) {
  const server = createDashboard(options).listen(0);
  await new Promise((done) => server.once('listening', done));
  try {
    await use(`http://127.0.0.1:${server.address().port}`);
  } finally {
    server.closeAllConnections();
    server.close();
  }
}

test('forwards calls with the key and never shows the key to the browser', async () => {
  const calls = [];
  const fetcher = async (url, init) => {
    calls.push([init.method, url, init.headers['X-Supervisor-Key'], init.body]);
    return Response.json({ success: true, data: {} });
  };
  await run({ backendUrl: 'https://api.test/api/v1/', apiKey: 'the-secret', fetcher }, async (base) => {
    await fetch(`${base}/api/overview`);
    await fetch(`${base}/api/requests/${ID}/assignment`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: '{"pilotId":"p"}',
    });
    await fetch(`${base}/api/requests/${ID}/assignment`, { method: 'DELETE' });
    for (const path of ['/', '/app.js', '/style.css']) {
      const answer = await fetch(base + path);
      assert.equal(answer.status, 200);
      assert.ok(!(await answer.text()).includes('the-secret'));
    }
  });
  const assignment = `https://api.test/api/v1/supervisor/requests/${ID}/assignment`;
  assert.deepEqual(calls, [
    ['GET', 'https://api.test/api/v1/supervisor/overview', 'the-secret', undefined],
    ['PUT', assignment, 'the-secret', '{"pilotId":"p"}'],
    ['DELETE', assignment, 'the-secret', undefined],
  ]);
});

test('passes form responses on with the form key only', async () => {
  const calls = [];
  const fetcher = async (url, init) => {
    calls.push([url, init.headers, init.body]);
    return Response.json({ success: true, data: { added: 1 } });
  };
  await run({ backendUrl: 'https://api.test', apiKey: 'the-secret', fetcher }, async (base) => {
    const post = (headers, body) => fetch(`${base}/api/form-responses`, { method: 'POST', headers, body });
    assert.equal((await post({}, '{}')).status, 401);
    assert.equal((await post({ 'X-Form-Key': 'k' }, 'x'.repeat(90_001))).status, 400);
    assert.equal((await post({ 'X-Form-Key': 'k' }, '{"name":"રમેશ"}')).status, 200);
  });
  assert.deepEqual(calls, [
    ['https://api.test/api/v1/forms/responses', { 'X-Form-Key': 'k', 'Content-Type': 'application/json' }, '{"name":"રમેશ"}'],
  ]);
});

test('sends a farmer form on and limits repeats', async () => {
  const calls = [];
  const fetcher = async (url, init) => {
    calls.push([url, init.headers['X-Supervisor-Key'], JSON.parse(init.body).responses[0]]);
    return Response.json({ success: true, data: { added: 1, unreadable: 0 } });
  };
  await run({ backendUrl: 'https://api.test', apiKey: 'the-secret', fetcher }, async (base) => {
    const post = (body) => fetch(`${base}/api/form`, { method: 'POST', body: JSON.stringify(body) });
    assert.equal((await fetch(`${base}/form`)).status, 200);
    assert.equal((await post({ id: ID, answers: { 1257597188: 'Asha' } })).status, 200);
    assert.equal((await post({ id: ID, answers: {}, website: 'spam' })).status, 200);
    assert.equal((await post({ id: 'x', answers: {} })).status, 400);
    for (let i = 0; i < 17; i += 1) await post({ id: 'x' });
    assert.equal((await post({ id: ID, answers: {} })).status, 429);
  });
  assert.equal(calls.length, 1);
  const [url, key, { id, answers }] = calls[0];
  assert.deepEqual([url, key, id], ['https://api.test/api/v1/supervisor/form-responses', 'the-secret', `web-${ID}`]);
  assert.deepEqual(answers, { 1257597188: 'Asha' });
});

test('has talukas and villages for every district of the form', async () => {
  const { options } = QUESTIONS.find((question) => question.key === 'district');
  assert.equal(new Set(options.map(([, , code]) => code)).size, 34);
  await run({}, async (base) => {
    for (const [, name, code] of options) {
      const { talukas } = await (await fetch(`${base}/api/places/${code}`)).json();
      assert.ok(talukas.length && talukas.every((taluka) => taluka.v.length), name);
    }
    const kheda = await (await fetch(`${base}/api/places/450`)).json();
    assert.ok(kheda.talukas.some((taluka) => taluka.en === 'Nadiad'));
    assert.equal((await fetch(`${base}/api/places/9999`)).status, 404);
  });
});

test('serves only its own files and routes', async () => {
  await run({ backendUrl: 'https://api.test', apiKey: 'k', fetcher: () => assert.fail('no call') }, async (base) => {
    for (const path of ['/.env', '/server.js', '/public/../.env', '/api/requests/x/assignment', '/api/auth/me']) {
      assert.equal((await fetch(base + path)).status, 404, path);
    }
  });
});

test('explains configuration and connection problems', async () => {
  const code = async (options) => {
    let result;
    await run(options, async (base) => {
      result = (await (await fetch(`${base}/api/overview`)).json()).error.code;
    });
    return result;
  };
  const backend = { backendUrl: 'https://api.test', apiKey: 'k' };
  assert.equal(await code({}), 'NOT_CONFIGURED');
  assert.equal(await code({ ...backend, fetcher: async () => { throw new Error('down'); } }), 'BACKEND_UNREACHABLE');
  assert.equal(await code({ ...backend, fetcher: async () => Response.json({}, { status: 401 }) }), 'BAD_KEY');
});
