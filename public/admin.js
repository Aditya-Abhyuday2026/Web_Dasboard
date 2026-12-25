import { $, api, call, changePassword, dayTime, empty, field, form, h, send, toast } from './ui.js';

/** The admin panel (/admin). It is separate from the supervisor pages: neither links to the other. */
const STATUSES = { PENDING: 'Waiting for approval', APPROVED: 'Approved', REJECTED: 'Rejected' };
const TAGS = { PENDING: 'unassigned', APPROVED: 'completed', REJECTED: 'cancelled' };
const state = { data: null, status: 'PENDING', busy: false };

function showLogin() {
  state.data = null;
  $('tools').hidden = true;
  const username = field({ name: 'username', label: 'User name', autocomplete: 'username', autocapitalize: 'none' });
  const password = field({ name: 'password', label: 'Password', type: 'password', autocomplete: 'current-password' });
  $('page').replaceChildren(h('section', { className: 'panel login' },
    h('h2', {}, 'Admin login'),
    form({
      fields: () => [username, password],
      content: [username.node, password.node],
      button: 'Log in',
      busy: 'Logging in…',
      submit: async () => {
        await send('POST', '/api/admin/login', { username: username.value, password: password.value });
        await load();
      },
    })));
}

function alertText(text) {
  $('alert').hidden = !text;
  $('alert').textContent = text ?? '';
}

async function load() {
  try {
    show(await api('/api/admin/supervisors'));
  } catch (error) {
    if (error.status === 401) return showLogin();
    alertText(error.message);
    if (!state.data) $('page').replaceChildren(empty('Not connected', 'Press refresh to try again.'));
    $('tools').hidden = false;
  }
}

function show(data) {
  const changed = JSON.stringify(data) !== JSON.stringify(state.data);
  state.data = data;
  alertText(null);
  $('tools').hidden = false;
  if (changed) render();
}

async function decide(supervisor, status) {
  if (status === 'REJECTED' && !confirm(`Reject ${supervisor.name}? They will not be able to log in.`)) return;
  state.busy = true;
  render();
  try {
    state.data = await send('PUT', `/api/admin/supervisors/${supervisor.id}/status`, { status });
    toast(`${supervisor.name}: ${STATUSES[status].toLowerCase()}`);
  } catch (error) {
    if (error.status === 401) return showLogin();
    toast(error.message);
  } finally {
    state.busy = false;
    if (state.data) render();
  }
}

const card = (item) => h('article', { className: 'panel supervisor' },
  h('div', { className: 'head' }, h('h2', {}, item.name), h('span', { className: `tag ${TAGS[item.status]}` }, STATUSES[item.status])),
  h('dl', {}, [
    ['Mobile', call(item.mobile)],
    [item.districts.length === 1 ? 'District' : 'Districts', item.districts.map(({ name }) => name).join(', ')],
    ['Registered', dayTime(item.registeredAt)],
    ...(item.decidedAt ? [[item.status === 'APPROVED' ? 'Approved' : 'Rejected', dayTime(item.decidedAt)]] : []),
  ].flatMap(([label, value]) => [h('dt', {}, label), h('dd', {}, value)])),
  h('h3', {}, `${item.drones.length} drones`),
  h('table', {},
    h('thead', {}, h('tr', {}, ['UAN number', 'DGCA certificate number', 'Certificate'].map((label) => h('th', { scope: 'col' }, label)))),
    h('tbody', {}, item.drones.map((drone) => h('tr', {},
      h('td', { 'data-l': 'UAN number' }, drone.uanNumber),
      h('td', { 'data-l': 'Certificate no.' }, drone.certificateNumber),
      h('td', { 'data-l': 'Certificate' }, h('a', { href: `/api/admin/certificates/${drone.certificateUploadId}`, target: '_blank', rel: 'noopener', title: drone.certificateName }, 'View certificate')))))),
  h('div', { className: 'actions' },
    item.status !== 'APPROVED' && h('button', { type: 'button', className: 'primary', disabled: state.busy, onclick: () => void decide(item, 'APPROVED') }, 'Approve'),
    item.status !== 'REJECTED' && h('button', { type: 'button', className: 'plain', disabled: state.busy, onclick: () => void decide(item, 'REJECTED') }, 'Reject')));

function render() {
  const { supervisors, passwordChanged, withoutSupervisor } = state.data;
  const items = supervisors.filter((item) => item.status === state.status);
  $('page').replaceChildren(
    ...(passwordChanged ? [] : [h('p', { className: 'note' }, 'You are still using the first admin password, which is easy to guess. ',
      h('button', { type: 'button', className: 'plain', onclick: () => changePassword('/api/admin/change-password', load) }, 'Change it now'))]),
    ...(withoutSupervisor.length ? [h('p', { className: 'note' }, 'New farmer requests in districts without an approved supervisor: ',
      withoutSupervisor.map(({ district, requests }) => `${district} (${requests})`).join(', '), '. Nobody can assign them yet.')] : []),
    h('div', { id: 'statuses', className: 'filters', role: 'group', 'aria-label': 'Filter by status' }, Object.entries(STATUSES).map(([id, label]) =>
      h('button', { type: 'button', 'aria-pressed': String(state.status === id), onclick: () => { state.status = id; render(); } },
        `${label} ${supervisors.filter((item) => item.status === id).length}`))),
    h('div', { className: 'supervisors' }, items.length ? items.map(card)
      : empty('Nothing here', state.status === 'PENDING' ? 'New supervisor registrations appear here.' : 'No supervisor has this status.')));
}

$('refresh').addEventListener('click', () => void load());
$('password').addEventListener('click', () => changePassword('/api/admin/change-password', load));
$('logout').addEventListener('click', async () => {
  try {
    await send('POST', '/api/admin/logout', {});
    location.replace('/admin');
  } catch (error) {
    toast(error.message);
  }
});
setInterval(() => { if (!document.hidden && state.data && !state.busy) void load(); }, 30_000);
void load();
