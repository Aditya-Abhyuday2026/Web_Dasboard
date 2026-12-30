import assert from 'node:assert/strict';
import { test } from 'node:test';
import { filterOptions } from '../public/combobox.js';
import { QUESTIONS } from '../public/form-questions.js';
import { createDashboard } from '../server.js';

const ID = '3f6c1b2e-8c1a-4f5e-9d2b-7a1c0e4b5d6f';
async function run(options, use) {
  const server = createDashboard({ ping: async () => true, ...options }).listen(0);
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
    for (const path of ['/', '/app.js', '/style.css', '/login', '/register', '/forgot-password', '/admin', '/ui.js', '/combobox.js', '/account.js', '/admin.js', '/login.js', '/panel.js', '/panel.css', '/account.css', '/add-pilot.js']) {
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

test('waits for a sleeping backend and sends each call once', async () => {
  let pings = 0;
  let calls = 0;
  const options = {
    backendUrl: 'https://api.test',
    apiKey: 'the-secret',
    fetcher: async () => {
      calls += 1;
      return Response.json({ success: true, data: { token: 't' } });
    },
    wakeTimes: { pauseMs: 1, giveUpMs: 500 },
  };
  const login = (base) =>
    fetch(`${base}/api/login`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' });
  await run({ ...options, ping: async () => (pings += 1) >= 3 }, async (base) => {
    assert.equal((await fetch(`${base}/login`)).status, 200);
    assert.equal((await login(base)).status, 200);
    assert.equal((await login(base)).status, 200);
  });
  assert.deepEqual([pings, calls], [3, 2]);
  await run({ ...options, ping: async () => false, wakeTimes: { pauseMs: 1, giveUpMs: 20 } }, async (base) => {
    const answer = await login(base);
    assert.equal(answer.status, 502);
    assert.equal((await answer.json()).error.code, 'BACKEND_UNREACHABLE');
  });
  assert.equal(calls, 2);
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

test('keeps logins in protected cookies and sends each to its own part of the backend', async () => {
  const calls = [];
  const fetcher = async (url, init) => {
    calls.push([init.method, url.replace('https://api.test/api/v1/supervisor', ''), init.headers['X-Staff-Session']]);
    return Response.json({ success: true, data: { token: 'tok.en', expiresAt: 'x' } });
  };
  await run({ backendUrl: 'https://api.test', apiKey: 'the-secret', fetcher }, async (base) => {
    const post = (path, headers = {}) =>
      fetch(base + path, { method: 'POST', headers: { 'Content-Type': 'application/json', ...headers }, body: '{}' });
    const start = await fetch(`${base}/`, { redirect: 'manual' });
    assert.deepEqual([start.status, start.headers.get('location')], [302, '/login']);
    assert.equal((await fetch(`${base}/`, { headers: { Cookie: 'ks_supervisor=a.b' }, redirect: 'manual' })).status, 200);

    const login = await post('/api/login', { 'X-Forwarded-Proto': 'https' });
    assert.equal(login.headers.get('set-cookie'), 'ks_supervisor=tok.en; HttpOnly; SameSite=Strict; Path=/; Max-Age=43200; Secure');
    assert.deepEqual(await login.json(), { success: true, data: {} });
    assert.match((await post('/api/admin/login')).headers.get('set-cookie'), /^ks_admin=tok\.en; HttpOnly/);
    assert.match((await post('/api/logout')).headers.get('set-cookie'), /^ks_supervisor=; .*Max-Age=0/);

    const Cookie = 'ks_supervisor=sup.1; ks_admin=adm.1';
    await fetch(`${base}/api/overview`, { headers: { Cookie } });
    await post('/api/pilots', { Cookie });
    await post('/api/change-password', { Cookie });
    await fetch(`${base}/api/admin/supervisors`, { headers: { Cookie } });
    await fetch(`${base}/api/admin/supervisors/${ID}/status`, { method: 'PUT', headers: { Cookie, 'Content-Type': 'application/json' }, body: '{}' });
    await fetch(`${base}/api/admin/certificates/${ID}`, { headers: { Cookie } });
    for (const path of ['/api/login', '/api/register', '/api/pilots', '/api/logout', '/api/uploads']) {
      assert.equal((await post(path, { 'Content-Type': 'text/plain' })).status, 415, path);
    }
  });
  assert.deepEqual(calls, [
    ['POST', '/login', undefined],
    ['POST', '/admin/login', undefined],
    ['GET', '/overview', 'sup.1'],
    ['POST', '/pilots', 'sup.1'],
    ['POST', '/change-password', 'sup.1'],
    ['GET', '/admin/supervisors', 'adm.1'],
    ['PUT', `/admin/supervisors/${ID}/status`, 'adm.1'],
    ['GET', `/admin/certificates/${ID}`, 'adm.1'],
  ]);
});

test('resets passwords, and stops and removes accounts with the right session', async () => {
  const calls = [];
  const fetcher = async (url, init) => {
    calls.push([init.method, url.replace('https://api.test/api/v1/supervisor', ''), init.headers['X-Staff-Session'], init.body]);
    return Response.json({ success: true, data: {} });
  };
  await run({ backendUrl: 'https://api.test', apiKey: 'k', fetcher }, async (base) => {
    const call = (method, path, body, type = 'application/json') => fetch(base + path, {
      method, body, headers: { Cookie: 'ks_supervisor=sup; ks_admin=adm', ...(body ? { 'Content-Type': type } : {}) },
    });
    assert.equal((await call('POST', '/api/password-reset/check', '{"mobile":"1"}')).status, 200);
    const reset = await call('POST', '/api/password-reset', '{"mobile":"1"}');
    assert.equal(reset.headers.get('set-cookie'), null);
    await call('PUT', `/api/pilots/${ID}/status`, '{"status":"STOPPED"}');
    await call('DELETE', `/api/pilots/${ID}`);
    await call('PUT', `/api/pilots/${ID}/password`, '{"newPassword":"x"}');
    await call('PUT', `/api/admin/pilots/${ID}/password`, '{"newPassword":"x"}');
    await call('DELETE', `/api/admin/supervisors/${ID}`);
    await call('POST', '/api/admin/notifications/remove', '{"items":[]}');
    await call('POST', '/api/admin/notifications/seen', '{"items":[]}');
    await call('POST', '/api/admin/requests/seen', '{"items":[]}');
    await call('POST', '/api/requests/seen', '{"items":[]}');
    await call('POST', '/api/admin/recovery-mobile', '{}');
    await call('POST', '/api/admin/support-phone', '{}');
    await call('POST', '/api/admin/password-reset', '{}');
    assert.equal((await call('PUT', `/api/pilots/${ID}/status`, '{}', 'text/plain')).status, 415);
    assert.equal((await call('POST', '/api/password-reset', '{}', 'text/plain')).status, 415);
    assert.equal((await call('PUT', `/api/pilots/${ID}/password`, '{}', 'text/plain')).status, 415);
    assert.equal((await call('DELETE', `/api/pilots/${ID}/status`)).status, 404);
    for (let i = 0; i < 17; i += 1) await call('POST', '/api/password-reset/check', '{}');
    assert.equal((await call('POST', '/api/password-reset', '{}')).status, 429);
  });
  assert.deepEqual(calls.slice(0, 14), [
    ['POST', '/password-reset/check', undefined, '{"mobile":"1"}'],
    ['POST', '/password-reset', undefined, '{"mobile":"1"}'],
    ['PUT', `/pilots/${ID}/status`, 'sup', '{"status":"STOPPED"}'],
    ['DELETE', `/pilots/${ID}`, 'sup', undefined],
    ['PUT', `/pilots/${ID}/password`, 'sup', '{"newPassword":"x"}'],
    ['PUT', `/admin/pilots/${ID}/password`, 'adm', '{"newPassword":"x"}'],
    ['DELETE', `/admin/supervisors/${ID}`, 'adm', undefined],
    ['POST', '/admin/notifications/remove', 'adm', '{"items":[]}'],
    ['POST', '/admin/notifications/seen', 'adm', '{"items":[]}'],
    ['POST', '/admin/requests/seen', 'adm', '{"items":[]}'],
    ['POST', '/requests/seen', 'sup', '{"items":[]}'],
    ['POST', '/admin/recovery-mobile', 'adm', '{}'],
    ['POST', '/admin/support-phone', 'adm', '{}'],
    ['POST', '/admin/password-reset', undefined, '{}'],
  ]);
});

test('typing in a list filters it in both languages, matching beginnings first', () => {
  const options = [['1', 'Ahmedabad', 'અમદાવાદ'], ['2', 'Dahod', 'દાહોદ'], ['3', 'Devbhumi Dwarka', 'દેવભૂમિ દ્વારકા']];
  const found = (typed) => filterOptions(options, typed).map(([value]) => value);
  assert.deepEqual(found(''), ['1', '2', '3']);
  assert.deepEqual(found(' DAH'), ['2']);
  assert.deepEqual(found('d'), ['2', '3', '1']);
  assert.deepEqual(found('દાહ'), ['2']);
  assert.deepEqual(found('dwarka  dev'), ['3']);
  assert.deepEqual(found('zzz'), []);
});

test('passes files both ways and login errors on', async () => {
  let answer = Response.json({ success: true, data: { uploadId: ID } }, { status: 201 });
  const calls = [];
  const fetcher = async (url, init) => {
    calls.push([url, init.headers['Content-Type'], init.body?.length]);
    return answer;
  };
  await run({ backendUrl: 'https://api.test', apiKey: 'k', fetcher }, async (base) => {
    const upload = (body) => fetch(`${base}/api/uploads?purpose=DRONE_CERTIFICATE&fileName=a%20b.pdf&x=1`, {
      method: 'POST', headers: { 'Content-Type': 'application/octet-stream' }, body,
    });
    assert.equal((await upload(Buffer.from([0, 255, 1]))).status, 201);
    assert.equal((await upload(Buffer.alloc(5 * 1024 * 1024 + 1))).status, 400);
    answer = new Response(Buffer.from([1, 255]), { headers: { 'Content-Type': 'application/pdf' } });
    const file = await fetch(`${base}/api/admin/certificates/${ID}`);
    assert.equal(file.headers.get('content-type'), 'application/pdf');
    assert.deepEqual(Buffer.from(await file.arrayBuffer()), Buffer.from([1, 255]));
    answer = Response.json({ success: false, error: { code: 'TOKEN_EXPIRED' } }, { status: 401 });
    assert.equal((await fetch(`${base}/api/overview`)).status, 401);
  });
  assert.deepEqual(calls[0], [
    'https://api.test/api/v1/supervisor/uploads?purpose=DRONE_CERTIFICATE&fileName=a+b.pdf', 'application/octet-stream', 3,
  ]);
});

test('sends pilot requests as the supervisor and admin assignments as the admin', async () => {
  const calls = [];
  const fetcher = async (url, init) => {
    calls.push([init.method, url.split('/api/v1')[1], init.headers['X-Staff-Session'], init.body]);
    return Response.json({ success: true, data: {} });
  };
  await run({ backendUrl: 'https://api.test', apiKey: 'k', fetcher }, async (base) => {
    const headers = { Cookie: 'ks_supervisor=sup; ks_admin=adm' };
    const json = { ...headers, 'Content-Type': 'application/json' };
    for (const path of [`requests/${ID}/pilot-request`, `admin/requests/${ID}/assignment`]) {
      assert.equal((await fetch(`${base}/api/${path}`, { method: 'PUT', headers, body: '{}' })).status, 415);
      await fetch(`${base}/api/${path}`, { method: 'PUT', headers: json, body: '{}' });
      await fetch(`${base}/api/${path}`, { method: 'DELETE', headers });
    }
    assert.equal((await fetch(`${base}/api/admin/requests/${ID}/pilot-request`, { method: 'DELETE', headers })).status, 404);
  });
  assert.deepEqual(calls, [
    ['PUT', `/supervisor/requests/${ID}/pilot-request`, 'sup', '{}'],
    ['DELETE', `/supervisor/requests/${ID}/pilot-request`, 'sup', undefined],
    ['PUT', `/supervisor/admin/requests/${ID}/assignment`, 'adm', '{}'],
    ['DELETE', `/supervisor/admin/requests/${ID}/assignment`, 'adm', undefined],
  ]);
});
