import { DISTRICTS } from './form-questions.js';
import { forgotPassword, showCard } from './login.js';
import { check, choices, field, form, h, passwordFields, send, upload } from './ui.js';

/** The supervisor's login (/login), first registration (/register) and /forgot-password. */
const MIN_DRONES = 2;
const MAX_DRONES = 20;
const nodes = (fields) => fields.map((item) => item.node);

function loginPage() {
  const mobile = field({ name: 'mobile', label: 'Mobile number', type: 'tel', autocomplete: 'username', inputMode: 'tel', check: check.mobile });
  const password = field({ name: 'password', label: 'Password', type: 'password', autocomplete: 'current-password' });
  const fields = [mobile, password];
  return [
    h('h1', {}, 'Supervisor login'),
    h('p', { className: 'muted' }, 'Send every farmer’s request to the right pilot.'),
    form({
      fields: () => fields,
      content: nodes(fields),
      button: 'Log in',
      busy: 'Logging in…',
      submit: async () => {
        await send('POST', '/api/login', { mobile: mobile.value, password: password.value });
        location.replace('/');
      },
    }),
    h('p', { className: 'switch' }, h('a', { href: '/forgot-password' }, 'Forgot password?')),
    h('p', { className: 'switch' }, 'New supervisor? ', h('a', { href: '/register' }, 'Register here')),
  ];
}

const ROLES = { SUPERVISOR: 'Supervisor (this website)', PILOT: 'Pilot (mobile app)' };
const forgotPage = () => forgotPassword({
  intro: 'For supervisors and pilots. Enter your registered mobile number.',
  login: '/login',
  accounts: async (mobile) => (await send('POST', '/api/password-reset/check', { mobile })).roles.map((id) => [id, ROLES[id]]),
  save: (role, mobile, newPassword) => send('POST', '/api/password-reset', { role, mobile, newPassword }),
  done: (role) => (role === 'PILOT' ? 'Log in to the mobile app with your new password.' : 'Log in with your new password.'),
});

function droneBlock(index) {
  const fields = [
    field({ name: `drones.${index}.uanNumber`, label: 'UAN number', placeholder: 'e.g. UA-2026-0001', check: check.uan }),
    field({ name: `drones.${index}.certificateNumber`, label: 'DGCA certificate number', check: check.certificate }),
    field({ name: `drones.${index}.certificate`, label: 'Upload DGCA certificate', help: 'PDF, JPG or PNG, up to 5 MB', type: 'file' }),
  ];
  return { fields, node: h('fieldset', { className: 'drone' }, h('legend', {}, `Drone ${index + 1}`), nodes(fields)) };
}

function registerPage() {
  const name = field({ name: 'name', label: 'Full name', autocomplete: 'name', maxLength: 60, check: check.name });
  const mobile = field({ name: 'mobile', label: 'Mobile number', type: 'tel', autocomplete: 'username', inputMode: 'tel', check: check.mobile });
  const district = choices({
    name: 'districtIds', label: 'Districts', options: DISTRICTS, className: 'many', filter: 'Type to find a district',
    help: 'Select every district you serve. You will see the farmers and pilots of these districts.',
    summary: (names) => (names.length ? `${names.length} selected: ${names.join(', ')}` : 'None selected yet'),
  });
  const count = field({
    name: 'drones', label: 'Number of drones you own', help: `At least ${MIN_DRONES} drones are required to register`,
    type: 'number', min: MIN_DRONES, max: MAX_DRONES, step: 1, value: String(MIN_DRONES),
    check: (v) => !(Number.isInteger(Number(v)) && Number(v) >= MIN_DRONES && Number(v) <= MAX_DRONES)
      && (Number(v) > MAX_DRONES ? `At most ${MAX_DRONES} drones can be added` : `At least ${MIN_DRONES} drones are required to register`),
  });
  const passwords = passwordFields('password');
  // Blocks are kept, so lowering and raising the number does not lose what was typed.
  const blocks = [];
  const list = h('div', { className: 'drones' });
  const shown = () => blocks.slice(0, Math.min(Math.max(Math.floor(Number(count.value)) || 0, 0), MAX_DRONES));
  const draw = () => {
    const wanted = Math.min(Math.floor(Number(count.value)) || 0, MAX_DRONES);
    while (blocks.length < wanted) blocks.push(droneBlock(blocks.length));
    list.replaceChildren(...shown().map((block) => block.node));
  };
  count.input.addEventListener('input', () => { draw(); count.ok(); });
  draw();

  return [
    h('h1', {}, 'Supervisor registration'),
    h('p', { className: 'muted' }, 'The admin reviews your details before you can log in.'),
    form({
      fields: () => [name, mobile, district, count, ...shown().flatMap((block) => block.fields), ...passwords],
      content: [
        h('h2', {}, 'Your details'), nodes([name, mobile, district]),
        h('h2', {}, 'Your drones'), count.node, list,
        h('h2', {}, 'Set a password'), nodes(passwords),
      ],
      button: 'Register',
      busy: 'Sending…',
      submit: async (progress) => {
        const drones = [];
        for (const [index, { fields: [uan, number, file] }] of shown().entries()) {
          progress(`Uploading certificate ${index + 1} of ${shown().length}…`);
          const certificate = await upload(file.value, 'DRONE_CERTIFICATE').catch((error) => {
            throw Object.assign(error, { details: [{ field: file.name, message: error.message }] });
          });
          drones.push({ uanNumber: uan.value, certificateNumber: number.value, certificate });
        }
        progress('Sending…');
        await send('POST', '/api/register', {
          name: name.value, mobile: mobile.value, districtIds: district.value, drones, password: passwords[0].value,
        });
        document.body.classList.remove('registering');
        showCard([
          h('h1', {}, 'Registration received'),
          h('p', { className: 'done', role: 'status' }, 'Your request is under process and will be reviewed by the admin within 24–48 hours. After approval, log in with your mobile number and password.'),
          h('p', { className: 'switch' }, h('a', { href: '/login' }, 'Go to login')),
        ], { step: true });
      },
    }),
    h('p', { className: 'switch' }, 'Already registered? ', h('a', { href: '/login' }, 'Log in')),
  ];
}

const page = location.pathname;
document.title = `${{ '/register': 'Register', '/forgot-password': 'Forgot password' }[page] ?? 'Log in'} · Krushi Shetra`;
document.body.classList.toggle('registering', page === '/register');
if (page === '/forgot-password') forgotPage();
else showCard(page === '/register' ? registerPage() : loginPage());
