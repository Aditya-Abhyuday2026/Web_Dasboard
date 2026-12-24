/**
 * Registers a test supervisor on a dashboard and approves it as the admin. Run it yourself:
 *   node scripts/add-test-supervisor.js https://your-dashboard.onrender.com
 * It asks for the passwords and saves them nowhere. Reject the supervisor in /admin after testing:
 * while approved, it can see the real farmers of its districts.
 */
import { createInterface } from 'node:readline';
import { Writable } from 'node:stream';

const BASE = new URL(process.argv[2] ?? 'http://localhost:4001').origin;
const TEST = { name: 'Test Supervisor', mobile: '9876500001', districtIds: ['GJ-D440', 'GJ-D438'] };

let hidden = false;
const screen = new Writable({
  write(chunk, _encoding, done) {
    if (!hidden) process.stdout.write(chunk);
    done();
  },
});
const input = createInterface({ input: process.stdin, output: screen, terminal: Boolean(process.stdin.isTTY) });
const lines = input[Symbol.asyncIterator]();
async function ask(question, secret = false) {
  process.stdout.write(question);
  hidden = secret;
  const { value = '' } = await lines.next();
  hidden = false;
  if (secret) process.stdout.write('\n');
  return value.trim();
}

async function call(method, path, body, headers = {}) {
  const file = Buffer.isBuffer(body);
  const response = await fetch(BASE + path, {
    method,
    headers: { ...(body ? { 'Content-Type': file ? 'application/octet-stream' : 'application/json' } : {}), ...headers },
    body: body && !file ? JSON.stringify(body) : body,
  });
  const json = await response.json();
  if (!json.success) {
    const details = (json.error.details ?? []).map((item) => item.message).join(', ');
    throw Object.assign(new Error(details || json.error.message), { code: json.error.code });
  }
  return { data: json.data, cookie: response.headers.get('set-cookie')?.split(';')[0] };
}

async function drone(number) {
  const path = `/api/uploads?purpose=DRONE_CERTIFICATE&fileName=test-${number}.pdf`;
  const { data } = await call('POST', path, Buffer.from('%PDF-1.4\n%test\n%%EOF\n'));
  return { uanNumber: `UA-TEST-000${number}`, certificateNumber: `DGCA/TEST/00${number}`, certificate: data };
}

try {
  console.log(`Dashboard: ${BASE}`);
  const adminPassword = await ask('Your admin password (not shown while typing): ', true);
  const { cookie: Cookie } = await call('POST', '/api/admin/login', { username: 'admin', password: adminPassword });
  const find = async () =>
    (await call('GET', '/api/admin/supervisors', undefined, { Cookie })).data.supervisors.find(
      (item) => item.mobile === `+91${TEST.mobile}`,
    );
  if ((await find())?.status === 'APPROVED') {
    console.log(`The test supervisor already exists. Log in with ${TEST.mobile} and the password you chose for it.`);
  } else {
    const password = await ask('Choose a password for the test supervisor (8 or more letters and numbers): ');
    await call('POST', '/api/register', { ...TEST, password, drones: [await drone(1), await drone(2)] });
    await call('PUT', `/api/admin/supervisors/${(await find()).id}/status`, { status: 'APPROVED' }, { Cookie });
    await call('POST', '/api/login', { mobile: TEST.mobile, password });
    console.log(`Ready. Log in at ${BASE}/login with ${TEST.mobile} and the password you just chose.`);
  }
} catch (error) {
  console.error(`Stopped: ${error.message}`);
  process.exitCode = 1;
} finally {
  input.close();
}
