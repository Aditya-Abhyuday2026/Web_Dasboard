import { $, check, field, form, h, passwordFields } from './ui.js';

/** The login pages of the supervisors and the admin: a card in front of a drone spraying a field. */
const SCENE = `<svg class="scene" viewBox="0 0 1440 900" preserveAspectRatio="xMidYMax slice" aria-hidden="true">
  <defs><linearGradient id="sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#0A454B"/><stop offset=".6" stop-color="#2E8480"/><stop offset="1" stop-color="#F6CF86"/></linearGradient></defs>
  <rect width="1440" height="570" fill="url(#sky)"/>
  <circle cx="690" cy="492" r="74" fill="#F2A93B"/>
  <path fill="#1F6B62" d="M0 520C170 440 330 470 520 505S880 470 1060 480s260-50 380-20v110H0z"/>
  <path fill="#17564F" d="M0 548C240 505 420 530 700 540s480-40 740-8v40H0z"/>
  <g><path class="row0" d="M-94 560H-20L-1780 900H-2030z"/><path class="row1" d="M-20 560H54L-1530 900H-1780z"/><path class="row0" d="M54 560H128L-1280 900H-1530z"/><path class="row1" d="M128 560H202L-1030 900H-1280z"/><path class="row0" d="M202 560H276L-780 900H-1030z"/><path class="row1" d="M276 560H350L-530 900H-780z"/><path class="row0" d="M350 560H424L-280 900H-530z"/><path class="row1" d="M424 560H498L-30 900H-280z"/><path class="row0" d="M498 560H572L220 900H-30z"/><path class="row1" d="M572 560H646L470 900H220z"/><path class="row0" d="M646 560H720L720 900H470z"/><path class="row1" d="M720 560H794L970 900H720z"/><path class="row0" d="M794 560H868L1220 900H970z"/><path class="row1" d="M868 560H942L1470 900H1220z"/><path class="row0" d="M942 560H1016L1720 900H1470z"/><path class="row1" d="M1016 560H1090L1970 900H1720z"/><path class="row0" d="M1090 560H1164L2220 900H1970z"/><path class="row1" d="M1164 560H1238L2470 900H2220z"/><path class="row0" d="M1238 560H1312L2720 900H2470z"/><path class="row1" d="M1312 560H1386L2970 900H2720z"/><path class="row0" d="M1386 560H1460L3220 900H2970z"/><path class="row1" d="M1460 560H1534L3470 900H3220z"/></g>
  <g class="flight"><g class="drone">
    <g class="spray"><path d="M-118 62 -183 250"/><path d="M-72 62 -112 250"/><path d="M-26 62 -40 250"/><path d="M26 62 40 250"/><path d="M72 62 112 250"/><path d="M118 62 183 250"/></g>
    <g class="arms"><path d="M0 0 -128 -34"/><path d="M0 0 128 -34"/><path d="M-150 60H150M-60 20-86 58M60 20 86 58"/></g>
    <path class="body" d="M-62-14Q-58-40-28-42H28Q58-40 62-14L52 22Q48 34 34 34H-34Q-48 34-52 22z"/>
    <rect x="-34" y="-28" width="68" height="34" rx="9" fill="#F2A93B"/>
    <circle cx="0" cy="22" r="7" fill="#0A454B"/>
    <g transform="translate(-128 -42)"><rect class="body" x="-7" y="-4" width="14" height="20" rx="4"/><ellipse class="rotor" cy="-8" rx="62" ry="7"/></g><g transform="translate(128 -42)"><rect class="body" x="-7" y="-4" width="14" height="20" rx="4"/><ellipse class="rotor" cy="-8" rx="62" ry="7"/></g>
  </g></g>
</svg>`;

function showScene() {
  document.body.classList.add('welcome-page');
  if (document.querySelector('.scene')) return;
  const holder = document.createElement('template');
  holder.innerHTML = SCENE;
  document.body.prepend(holder.content);
}

/** Shows a card with this content. After a step the heading gets the focus, so that it is read out. */
export function showCard(content, { step = false } = {}) {
  showScene();
  $('page').replaceChildren(h('section', { className: 'login-card' },
    h('div', { className: 'brand' }, h('img', { src: '/icon.svg', alt: '', width: 48, height: 48 }), h('strong', {}, 'Krushi Shetra')),
    content));
  if (!step) return;
  scrollTo(0, 0);
  const heading = $('page').querySelector('h1');
  heading.tabIndex = -1;
  heading.focus();
}

const mobileField = () => field({ name: 'mobile', label: 'Mobile number', type: 'tel', autocomplete: 'username', inputMode: 'tel', check: check.mobile });

/**
 * Forgot password: the mobile number first and, when it is known, a new password.
 * `accounts(mobile)` gives the accounts of a number as [id, label] and fails for an unknown one.
 * `save(id, mobile, password)` changes it and `done(id)` is the text shown at the end.
 */
export function forgotPassword({ intro, login, accounts, save, done }, step = false) {
  const mobile = mobileField();
  const again = () => forgotPassword({ intro, login, accounts, save, done }, true);
  showCard([
    h('h1', {}, 'Forgot password'),
    h('p', { className: 'muted' }, intro),
    form({
      fields: () => [mobile],
      content: mobile.node,
      button: 'Continue',
      busy: 'Checking…',
      submit: async () => newPassword(mobile.value, await accounts(mobile.value)),
    }),
    h('p', { className: 'switch' }, h('a', { href: login }, 'Back to login')),
  ], { step });

  function newPassword(number, found) {
    // The same number can have a supervisor and a pilot account.
    const choice = found.length > 1 && field({ name: 'role', label: 'Account', options: found });
    const passwords = passwordFields('newPassword', 'New password');
    const fields = [choice, ...passwords].filter(Boolean);
    showCard([
      h('h1', {}, 'Set a new password'),
      h('p', { className: 'muted' }, `Mobile number: ${number}${found.length > 1 ? '' : `. Account: ${found[0][1]}`}`),
      form({
        fields: () => fields,
        content: fields.map((item) => item.node),
        button: 'Save new password',
        busy: 'Saving…',
        submit: async () => {
          const id = choice ? choice.value : found[0][0];
          await save(id, number, passwords[0].value);
          showCard([
            h('h1', {}, 'Password changed'),
            h('p', { className: 'done', role: 'status' }, done(id)),
            h('p', { className: 'switch' }, h('a', { href: login }, 'Go to login')),
          ], { step: true });
        },
      }),
      h('p', { className: 'switch' }, h('button', { type: 'button', className: 'link', onclick: again }, 'Use another number')),
    ], { step: true });
  }
}
