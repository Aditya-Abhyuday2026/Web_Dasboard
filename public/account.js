import { QUESTIONS } from './form-questions.js';
import { $, check, choices, field, form, h, passwordFields, send, upload } from './ui.js';

/** The supervisor's login (/login) and first registration (/register). */
const MIN_DRONES = 2;
const MAX_DRONES = 20;
const districts = QUESTIONS.find((question) => question.key === 'district').options
  .map(([, name, code]) => [`GJ-D${code}`, name]).sort((a, b) => a[1].localeCompare(b[1]));
const nodes = (fields) => fields.map((item) => item.node);

function loginPage() {
  const mobile = field({ name: 'mobile', label: 'Mobile number', type: 'tel', autocomplete: 'username', inputMode: 'tel', check: check.mobile });
  const password = field({ name: 'password', label: 'Password', type: 'password', autocomplete: 'current-password' });
  const fields = [mobile, password];
  return [
    h('h1', {}, 'Supervisor login'),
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
    h('p', { className: 'switch' }, 'New supervisor? ', h('a', { href: '/register' }, 'Register here')),
  ];
}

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
    name: 'districtIds', label: 'Districts', options: districts, className: 'many',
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
        const done = h('section', { className: 'done', tabIndex: -1, role: 'status' },
          h('h1', {}, 'Registration received'),
          h('p', {}, 'Your request is under process and will be reviewed by the admin within 24–48 hours.'),
          h('p', {}, 'After approval, log in with your mobile number and password.'),
          h('a', { href: '/login', className: 'plain' }, 'Go to login'));
        $('page').replaceChildren(done);
        scrollTo(0, 0);
        done.focus();
      },
    }),
    h('p', { className: 'switch' }, 'Already registered? ', h('a', { href: '/login' }, 'Log in')),
  ];
}

const registering = location.pathname === '/register';
document.body.classList.toggle('registering', registering);
document.title = `${registering ? 'Register' : 'Log in'} · Krushi Shetra`;
$('page').replaceChildren(...(registering ? registerPage() : loginPage()));
