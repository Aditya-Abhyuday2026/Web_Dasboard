import { existsSync, readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { fileURLToPath } from 'node:url';

/**
 * Serves the dashboard page and forwards its few calls to the Krushi Shetra backend. The
 * supervisor key is added here, so it never reaches the browser. No packages to install.
 */
const file = (name) => fileURLToPath(new URL(name, import.meta.url));
const FILES = {
  '/': ['public/index.html', 'text/html; charset=utf-8'],
  '/app.js': ['public/app.js', 'text/javascript; charset=utf-8'],
  '/style.css': ['public/style.css', 'text/css; charset=utf-8'],
  '/form': ['public/form.html', 'text/html; charset=utf-8'],
  '/form.js': ['public/form.js', 'text/javascript; charset=utf-8'],
  '/form-questions.js': ['public/form-questions.js', 'text/javascript; charset=utf-8'],
  '/form.css': ['public/form.css', 'text/css; charset=utf-8'],
  '/icon.svg': ['public/icon.svg', 'image/svg+xml'],
  '/combobox.js': ['public/combobox.js', 'text/javascript; charset=utf-8'],
  '/panel.js': ['public/panel.js', 'text/javascript; charset=utf-8'],
  '/panel.css': ['public/panel.css', 'text/css; charset=utf-8'],
  '/login.js': ['public/login.js', 'text/javascript; charset=utf-8'],
  '/ui.js': ['public/ui.js', 'text/javascript; charset=utf-8'],
  '/add-pilot.js': ['public/add-pilot.js', 'text/javascript; charset=utf-8'],
  '/login': ['public/account.html', 'text/html; charset=utf-8'],
  '/register': ['public/account.html', 'text/html; charset=utf-8'],
  '/forgot-password': ['public/account.html', 'text/html; charset=utf-8'],
  '/account.js': ['public/account.js', 'text/javascript; charset=utf-8'],
  '/account.css': ['public/account.css', 'text/css; charset=utf-8'],
  // Not linked from any page: the admin opens the address directly.
  '/admin': ['public/admin.html', 'text/html; charset=utf-8'],
  '/admin.js': ['public/admin.js', 'text/javascript; charset=utf-8'],
};
const HEADERS = {
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'DENY',
  'Referrer-Policy': 'no-referrer',
  'X-Robots-Tag': 'noindex, nofollow',
  'Content-Security-Policy':
    "default-src 'self'; style-src 'self' https://fonts.googleapis.com; font-src https://fonts.gstatic.com; frame-ancestors 'none'; base-uri 'none'; form-action 'none'",
};
/** Assign a pilot or take the request back; a supervisor without a pilot asks the admin for one. */
const REQUEST = /^\/api\/(requests\/[0-9a-f-]{36}\/(?:assignment|pilot-request)|admin\/requests\/[0-9a-f-]{36}\/assignment)$/;

const PLACES = /^\/api\/places\/(\d{1,4})$/;
const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;
const WINDOW_MS = 10 * 60_000;
const UPLOAD_BYTES = 5 * 1024 * 1024;

/** Session cookies: page scripts cannot read them and other websites cannot use them. */
const SUPERVISOR = 'ks_supervisor';
const ADMIN = 'ks_admin';
/** Calls that need a login and only pass JSON on: "METHOD path" → backend path and whose session. */
const STAFF_ROUTES = {
  'GET /api/overview': ['/overview', SUPERVISOR],
  'POST /api/pilots': ['/pilots', SUPERVISOR],
  'POST /api/requests/seen': ['/requests/seen', SUPERVISOR],
  'GET /api/admin/supervisors': ['/admin/supervisors', ADMIN],
  'POST /api/admin/recovery-mobile': ['/admin/recovery-mobile', ADMIN],
  'POST /api/admin/support-phone': ['/admin/support-phone', ADMIN],
  'POST /api/admin/notifications/remove': ['/admin/notifications/remove', ADMIN],
  'POST /api/admin/notifications/seen': ['/admin/notifications/seen', ADMIN],
  'POST /api/admin/requests/seen': ['/admin/requests/seen', ADMIN],
};
/** Calls whose answer is a new session, which goes into the cookie. */
const SESSION_ROUTES = {
  '/api/login': ['/login', SUPERVISOR],
  '/api/change-password': ['/change-password', SUPERVISOR],
  '/api/admin/login': ['/admin/login', ADMIN],
  '/api/admin/change-password': ['/admin/change-password', ADMIN],
};
/** Forgot password: open calls, no login. */
const RESET_ROUTES = Object.fromEntries(
  ['/password-reset/check', '/password-reset', '/admin/password-reset/check', '/admin/password-reset'].map((path) => [`/api${path}`, path]),
);
const LOGOUTS = { '/api/logout': SUPERVISOR, '/api/admin/logout': ADMIN };
/** Stop, start and remove: PUT <account>/status and DELETE <account>. */
const ACCOUNT = /^\/api\/(admin\/supervisors|pilots)\/([0-9a-f-]{36})(\/status)?$/;
/** A new password for a pilot who forgot it, set by their supervisor or the admin. */
const PILOT_PASSWORD = /^\/api\/((?:admin\/)?pilots\/[0-9a-f-]{36}\/password)$/;
const CERTIFICATE = /^\/api\/admin\/certificates\/([0-9a-f-]{36})$/;

/** Allows each address `limit` calls per 10 minutes. */
function createLimiter(limit) {
  let counts = new Map();
  let started = Date.now();
  return (address) => {
    if (Date.now() - started > WINDOW_MS) {
      counts = new Map();
      started = Date.now();
    }
    counts.set(address, (counts.get(address) ?? 0) + 1);
    return counts.get(address) <= limit;
  };
}

const failure = (code, message) => ({ success: false, error: { code, message } });

const readText = async (req, limit) => (await readBody(req, limit)).toString('utf8');

function cookie(req, name) {
  const found = (req.headers.cookie ?? '').split(/;\s*/).find((part) => part.startsWith(`${name}=`));
  return found?.slice(name.length + 1);
}

async function readBody(req, limit) {
  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > limit) throw new Error('Body too large');
    chunks.push(chunk);
  }
  return Buffer.concat(chunks);
}

/** True once the backend itself answers. While a Render backend wakes, Render may answer with its own error page. */
async function pingBackend(origin) {
  try {
    const answer = await fetch(`${origin}/health`, { signal: AbortSignal.timeout(60_000) });
    await answer.arrayBuffer();
    return (answer.headers.get('content-type') ?? '').includes('json');
  } catch {
    return false;
  }
}

/**
 * Waits for a sleeping backend before a call is sent, so that no call has to be sent twice.
 * Render lets a free service sleep after 15 quiet minutes.
 */
function createWaker(ping, { quietMs = 10 * 60_000, giveUpMs = 75_000, pauseMs = 2_000 } = {}) {
  let lastAnswer = -Infinity;
  let waking;
  const wake = async () => {
    const started = Date.now();
    do {
      if (await ping()) {
        lastAnswer = Date.now();
        return;
      }
      await new Promise((done) => setTimeout(done, pauseMs));
    } while (Date.now() - started < giveUpMs);
    throw new Error('The backend did not wake up');
  };
  return {
    ready: async () => {
      if (Date.now() - lastAnswer < quietMs) return;
      waking ??= wake().finally(() => { waking = undefined; });
      await waking;
    },
    answered: () => { lastAnswer = Date.now(); },
    failed: () => { lastAnswer = -Infinity; },
  };
}

export function createDashboard({ backendUrl, apiKey, fetcher = fetch, ping = pingBackend, wakeTimes }) {
  const origin = (backendUrl ?? '').trim().replace(/\/+$/, '').replace(/\/api\/v1$/, '');
  const assets = Object.fromEntries(
    Object.entries(FILES).map(([path, [name, type]]) => [path, { body: readFileSync(file(name)), type }]),
  );

  // Official list (Local Government Directory), the same file as in the backend and the app.
  const places = new Map(
    JSON.parse(readFileSync(file('data/gujarat-lgd.json'), 'utf8')).districts.map(({ c, t }) => [String(c), JSON.stringify({ talukas: t })]),
  );
  const waker = createWaker(() => ping(origin), wakeTimes);
  const allowForm = createLimiter(20);
  const allowAccount = createLimiter(40);
  const allowReset = createLimiter(20);
  const allowUpload = createLimiter(80);

  return createServer(async (req, res) => {
    const send = (status, body, type = 'application/json; charset=utf-8') => {
      res.writeHead(status, { ...HEADERS, 'Content-Type': type, 'Cache-Control': 'no-store' });
      res.end(typeof body === 'string' || Buffer.isBuffer(body) ? body : JSON.stringify(body));
    };
    const address = String(req.headers['x-forwarded-for'] ?? req.socket.remoteAddress).split(',')[0];
    const session = (name) => {
      const token = cookie(req, name);
      return token ? { 'X-Staff-Session': token } : {};
    };
    const setSession = (name, token) => {
      const secure = req.headers['x-forwarded-proto'] === 'https' ? '; Secure' : '';
      res.setHeader('Set-Cookie', `${name}=${token}; HttpOnly; SameSite=Strict; Path=/; Max-Age=${token ? 12 * 3600 : 0}${secure}`);
    };
    /** Calls the backend and answers with what it says. `onData` may change the data first. */
    const forward = async (path, { method = 'GET', body, headers = {}, key = { 'X-Supervisor-Key': apiKey }, onData } = {}) => {
      if (!origin || !apiKey) {
        return send(503, failure('NOT_CONFIGURED', 'Set BACKEND_URL and SUPERVISOR_API_KEY for the dashboard.'));
      }
      try {
        await waker.ready();
        const answer = await fetcher(`${origin}/api/v1${path}`, {
          method,
          headers: { ...key, ...(body ? { 'Content-Type': 'application/json' } : {}), ...headers },
          body,
          signal: AbortSignal.timeout(90_000),
        });
        const type = answer.headers.get('content-type') ?? '';
        if (answer.ok) waker.answered();
        if (answer.ok && /^(application\/pdf|image\/(png|jpeg))$/.test(type)) {
          return send(200, Buffer.from(await answer.arrayBuffer()), type);
        }
        const json = await answer.json();
        const code = json?.error?.code;
        if (answer.status === 401 && key['X-Supervisor-Key'] && !['TOKEN_EXPIRED', 'INVALID_CREDENTIALS'].includes(code)) {
          return send(502, failure('BAD_KEY', 'The backend refused the dashboard key. SUPERVISOR_API_KEY must be the same in both.'));
        }
        if (answer.status === 404 && json?.error?.message === 'Endpoint not found') {
          return send(502, failure('BACKEND_OFF', 'The backend is an older version or has no supervisor access. Update it and set SUPERVISOR_API_KEY there.'));
        }
        if (answer.ok && onData) json.data = onData(json.data);
        return send(answer.status, json);
      } catch (error) {
        waker.failed();
        console.error('Backend call failed:', error?.message);
        return send(502, failure('BACKEND_UNREACHABLE', 'The server is not answering yet. It may still be starting: wait a minute, then try again.'));
      }
    };
    const tooMany = () => send(429, failure('RATE_LIMITED', 'Too many tries. Try again in 10 minutes.'));

    try {
      const url = new URL(req.url ?? '/', 'http://dashboard');
      const method = req.method ?? 'GET';
      if (method === 'GET' && url.pathname === '/healthz') return send(200, { ok: true });
      if (method === 'GET' && url.pathname === '/' && !cookie(req, SUPERVISOR)) {
        res.writeHead(302, { ...HEADERS, Location: '/login', 'Cache-Control': 'no-store' });
        return res.end();
      }
      if (method === 'GET' && assets[url.pathname]) {
        // Start waking the backend while the person is still reading or typing.
        if (origin && assets[url.pathname].type.startsWith('text/html')) waker.ready().catch(() => {});
        return send(200, assets[url.pathname].body, assets[url.pathname].type);
      }
      const district = places.get(PLACES.exec(url.pathname)?.[1]);
      if (method === 'GET' && district) return send(200, district);

      /* Everything that changes something must be JSON (or a file), which other websites cannot send. */
      const type = req.headers['content-type'] ?? '';
      if (method === 'POST' && url.pathname === '/api/uploads') {
        if (type !== 'application/octet-stream') return send(415, failure('BAD_REQUEST', 'Send a file.'));
        if (!allowUpload(address)) return tooMany();
        const query = new URLSearchParams({
          purpose: url.searchParams.get('purpose') ?? '',
          fileName: url.searchParams.get('fileName') ?? '',
        });
        return await forward(`/supervisor/uploads?${query}`, {
          method, body: await readBody(req, UPLOAD_BYTES), headers: { 'Content-Type': type, ...session(SUPERVISOR) },
        });
      }
      const certificate = CERTIFICATE.exec(url.pathname);
      if (method === 'GET' && certificate) {
        return await forward(`/supervisor/admin/certificates/${certificate[1]}`, { headers: session(ADMIN) });
      }
      const staff = STAFF_ROUTES[`${method} ${url.pathname}`];
      const change = method === 'POST' && SESSION_ROUTES[url.pathname];
      const account = ACCOUNT.exec(url.pathname);
      const status = method === 'PUT' && account?.[3];
      const remove = method === 'DELETE' && account && !account[3];
      const reset = method === 'POST' && RESET_ROUTES[url.pathname];
      const logout = method === 'POST' && LOGOUTS[url.pathname];
      const register = method === 'POST' && url.pathname === '/api/register';
      if ((staff && method !== 'GET') || change || status || logout || register || reset) {
        if (!type.startsWith('application/json')) return send(415, failure('BAD_REQUEST', 'Send JSON.'));
      }
      if (logout) {
        setSession(logout, '');
        return send(200, { success: true, data: {} });
      }
      if ((change || register) && !allowAccount(address)) return tooMany();
      if (reset) {
        if (!allowReset(address)) return tooMany();
        return await forward(`/supervisor${reset}`, { method, body: await readText(req, 2000) });
      }
      if (register) {
        return await forward('/supervisor/register', { method, body: await readText(req, 30_000) });
      }
      if (change) {
        return await forward(`/supervisor${change[0]}`, {
          method,
          body: await readText(req, 2000),
          headers: session(change[1]),
          onData: ({ token }) => {
            setSession(change[1], token);
            return {};
          },
        });
      }
      if (status || remove) {
        const [, kind, id] = account;
        return await forward(`/supervisor/${kind}/${id}${status ? '/status' : ''}`, {
          method, body: status ? await readText(req, 2000) : undefined, headers: session(kind === 'pilots' ? SUPERVISOR : ADMIN),
        });
      }
      if (staff) {
        return await forward(`/supervisor${staff[0]}`, {
          method, body: method === 'GET' ? undefined : await readText(req, 30_000), headers: session(staff[1]),
        });
      }
      // The farmers' own form page (/form): one submission, no key in the browser.
      if (method === 'POST' && url.pathname === '/api/form') {
        if (!allowForm(address)) return send(429, failure('RATE_LIMITED', 'Too many forms. Try again later.'));
        const { id, answers, website } = JSON.parse(await readText(req, 30_000));
        // Only programs fill in the hidden "website" field.
        if (website) return send(200, { success: true, data: { added: 0, unreadable: 0 } });
        if (!UUID.test(id) || !answers || typeof answers !== 'object') throw new Error('Not a form');
        const response = { id: `web-${id}`, submittedAt: new Date().toISOString(), answers };
        return await forward('/supervisor/form-responses', { method, body: JSON.stringify({ responses: [response] }) });
      }
      // The Google Form script. It sends its own key, which the backend checks.
      if (method === 'POST' && url.pathname === '/api/form-responses') {
        const formKey = req.headers['x-form-key'];
        if (!formKey) return send(401, failure('UNAUTHENTICATED', 'Send the form key as X-Form-Key.'));
        return await forward('/forms/responses', { method, body: await readText(req, 90_000), key: { 'X-Form-Key': formKey } });
      }
      const pilotPassword = method === 'PUT' && PILOT_PASSWORD.exec(url.pathname)?.[1];
      if (pilotPassword) {
        if (!type.startsWith('application/json')) return send(415, failure('BAD_REQUEST', 'Send JSON.'));
        return await forward(`/supervisor/${pilotPassword}`, {
          method, body: await readText(req, 2000), headers: session(pilotPassword.startsWith('admin/') ? ADMIN : SUPERVISOR),
        });
      }
      const request = REQUEST.exec(url.pathname)?.[1];
      if (request && (method === 'PUT' || method === 'DELETE')) {
        if (method === 'PUT' && !type.startsWith('application/json')) return send(415, failure('BAD_REQUEST', 'Send JSON.'));
        return await forward(`/supervisor/${request}`, {
          method,
          body: method === 'PUT' ? await readText(req, 2000) : undefined,
          headers: session(request.startsWith('admin/') ? ADMIN : SUPERVISOR),
        });
      }
      return send(404, failure('NOT_FOUND', 'Not found'));
    } catch {
      return send(400, failure('BAD_REQUEST', 'Bad request'));
    }
  });
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  if (existsSync(file('.env'))) process.loadEnvFile(file('.env'));
  const port = Number(process.env.PORT) || 4000;
  createDashboard({
    backendUrl: process.env.BACKEND_URL,
    apiKey: process.env.SUPERVISOR_API_KEY?.trim(),
  }).listen(port, () => console.log(`Supervisor dashboard: http://localhost:${port}`));
}
