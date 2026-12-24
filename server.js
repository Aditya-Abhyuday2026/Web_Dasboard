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
};
const HEADERS = {
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'DENY',
  'Referrer-Policy': 'no-referrer',
  'X-Robots-Tag': 'noindex, nofollow',
  'Content-Security-Policy':
    "default-src 'self'; style-src 'self' https://fonts.googleapis.com; font-src https://fonts.gstatic.com; frame-ancestors 'none'; base-uri 'none'; form-action 'none'",
};
const ASSIGNMENT = /^\/api\/requests\/([0-9a-f-]{36})\/assignment$/;

const PLACES = /^\/api\/places\/(\d{1,4})$/;
const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;
const FORM_WINDOW_MS = 10 * 60_000;
const FORM_LIMIT = 20;

/** Allows each address FORM_LIMIT form submissions per 10 minutes. */
function createLimiter() {
  let counts = new Map();
  let started = Date.now();
  return (address) => {
    if (Date.now() - started > FORM_WINDOW_MS) {
      counts = new Map();
      started = Date.now();
    }
    counts.set(address, (counts.get(address) ?? 0) + 1);
    return counts.get(address) <= FORM_LIMIT;
  };
}

const failure = (code, message) => ({ success: false, error: { code, message } });

async function readBody(req, limit) {
  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > limit) throw new Error('Body too large');
    chunks.push(chunk);
  }
  return Buffer.concat(chunks).toString('utf8');
}

export function createDashboard({ backendUrl, apiKey, fetcher = fetch }) {
  const origin = (backendUrl ?? '').trim().replace(/\/+$/, '').replace(/\/api\/v1$/, '');
  const assets = Object.fromEntries(
    Object.entries(FILES).map(([path, [name, type]]) => [path, { body: readFileSync(file(name)), type }]),
  );

  // Official list (Local Government Directory), the same file as in the backend and the app.
  const places = new Map(
    JSON.parse(readFileSync(file('data/gujarat-lgd.json'), 'utf8')).districts.map(({ c, t }) => [String(c), JSON.stringify({ talukas: t })]),
  );
  const allowForm = createLimiter();

  return createServer(async (req, res) => {
    const send = (status, body, type = 'application/json; charset=utf-8') => {
      res.writeHead(status, { ...HEADERS, 'Content-Type': type, 'Cache-Control': 'no-store' });
      res.end(typeof body === 'string' || Buffer.isBuffer(body) ? body : JSON.stringify(body));
    };
    const forward = async (path, method = 'GET', body, keyHeader = { 'X-Supervisor-Key': apiKey }) => {
      if (!origin || !apiKey) {
        return send(503, failure('NOT_CONFIGURED', 'Set BACKEND_URL and SUPERVISOR_API_KEY for the dashboard.'));
      }
      try {
        const answer = await fetcher(`${origin}/api/v1${path}`, {
          method,
          headers: { ...keyHeader, ...(body ? { 'Content-Type': 'application/json' } : {}) },
          body,
          // A sleeping Render backend takes up to a minute to wake.
          signal: AbortSignal.timeout(90_000),
        });
        const json = await answer.json();
        if (answer.status === 401 && keyHeader['X-Supervisor-Key']) {
          return send(502, failure('BAD_KEY', 'The backend refused the dashboard key. SUPERVISOR_API_KEY must be the same in both.'));
        }
        if (answer.status === 404 && json?.error?.message === 'Endpoint not found') {
          return send(502, failure('BACKEND_OFF', 'The backend has no supervisor access. Set SUPERVISOR_API_KEY in the backend and restart it.'));
        }
        return send(answer.status, json);
      } catch (error) {
        console.error('Backend call failed:', error?.message);
        return send(502, failure('BACKEND_UNREACHABLE', 'Cannot reach the Krushi Shetra backend. Check that it is running.'));
      }
    };

    try {
      const url = new URL(req.url ?? '/', 'http://dashboard');
      const method = req.method ?? 'GET';
      if (method === 'GET' && url.pathname === '/healthz') return send(200, { ok: true });
      if (method === 'GET' && assets[url.pathname]) {
        return send(200, assets[url.pathname].body, assets[url.pathname].type);
      }
      const district = places.get(PLACES.exec(url.pathname)?.[1]);
      if (method === 'GET' && district) return send(200, district);
      if (method === 'GET' && url.pathname === '/api/overview') {
        return await forward('/supervisor/overview');
      }
      // The farmers' own form page (/form): one submission, no key in the browser.
      if (method === 'POST' && url.pathname === '/api/form') {
        const address = String(req.headers['x-forwarded-for'] ?? req.socket.remoteAddress).split(',')[0];
        if (!allowForm(address)) return send(429, failure('RATE_LIMITED', 'Too many forms. Try again later.'));
        const { id, answers, website } = JSON.parse(await readBody(req, 30_000));
        // Only programs fill in the hidden "website" field.
        if (website) return send(200, { success: true, data: { added: 0, unreadable: 0 } });
        if (!UUID.test(id) || !answers || typeof answers !== 'object') throw new Error('Not a form');
        const response = { id: `web-${id}`, submittedAt: new Date().toISOString(), answers };
        return await forward('/supervisor/form-responses', 'POST', JSON.stringify({ responses: [response] }));
      }
      // The Google Form script. It sends its own key, which the backend checks.
      if (method === 'POST' && url.pathname === '/api/form-responses') {
        const formKey = req.headers['x-form-key'];
        if (!formKey) return send(401, failure('UNAUTHENTICATED', 'Send the form key as X-Form-Key.'));
        return await forward('/forms/responses', 'POST', await readBody(req, 90_000), { 'X-Form-Key': formKey });
      }
      const match = ASSIGNMENT.exec(url.pathname);
      if (match && method === 'DELETE') return await forward(`/supervisor/requests/${match[1]}/assignment`, 'DELETE');
      if (match && method === 'PUT') {
        if (!req.headers['content-type']?.startsWith('application/json')) {
          return send(415, failure('BAD_REQUEST', 'Send JSON.'));
        }
        return await forward(`/supervisor/requests/${match[1]}/assignment`, 'PUT', await readBody(req, 2000));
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
