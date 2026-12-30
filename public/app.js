import { addPilot } from './add-pilot.js';
import { combobox } from './combobox.js';
import { facts, figure, incomePerMonth, inPhases, line, newDot, pilotChoice, pilotsFor, requestAbout, requestFacts, rupees, sidebar } from './panel.js';
import { $, api, call, changePassword, confirmAction, day, dayTime, empty, h, newPilotPassword, phone, send, toast } from './ui.js';

const POLL_MS = 15_000;
const STAGES = { unassigned: 'To assign', waiting: 'Waiting for pilot', active: 'In progress', completed: 'Completed', cancelled: 'Cancelled' };

const state = { data: null, stage: 'unassigned', district: '', search: '', openId: null, pick: null, openPilots: new Set(), busy: false };

const districtFilter = combobox({
  id: 'district-filter',
  options: [['', 'All districts']],
  attributes: { 'aria-label': 'District' },
  onchange: (value) => { state.district = value; renderList(); },
});
$('district').append(districtFilter.node);

const stageOf = (r) =>
  r.status === 'NEW' ? (r.pilotId ? 'waiting' : 'unassigned') : r.status === 'COMPLETED' ? 'completed' : r.status === 'CANCELLED' ? 'cancelled' : 'active';
const tag = (stage, label = STAGES[stage]) => h('span', { className: `tag ${stage}` }, label);
/** Still counts in the menu: nobody is assigned and the details were not opened. */
const isNew = (r) => stageOf(r) === 'unassigned' && !r.seen;
/** The admin was asked for a pilot and has not sent one yet. */
const withAdmin = (r) => Boolean(r.pilotRequestedAt) && stageOf(r) === 'unassigned';

/** `version` stops a slow poll from overwriting the result of an assignment made meanwhile. */
let version = 0;
async function load(force = false) {
  const mine = ++version;
  if (force || !state.data) $('sync').textContent = 'Loading…';
  $('refresh').disabled = force;
  try {
    const data = await api('/api/overview');
    if (mine === version) show(data);
  } catch (error) {
    if (error.status === 401) return location.replace('/login');
    if (mine === version) {
      alertText(error.message);
      $('sync').textContent = state.data ? 'Showing the last loaded data' : 'Not connected';
      if (!state.data) $('view-dashboard').replaceChildren(empty('No data yet', 'Your figures appear here once the server answers.'));
    }
  } finally {
    $('refresh').disabled = false;
  }
}

function show(data) {
  const shown = ({ requests, pilots, analytics, me }) => JSON.stringify([requests, pilots, analytics, me]);
  const changed = !state.data || shown(data) !== shown(state.data);
  state.data = data;
  alertText(null);
  const skipped = data.form.skipped ? ` · ${data.form.skipped} unreadable` : '';
  $('sync').textContent = data.form.lastReceivedAt
    ? `Form data received ${dayTime(data.form.lastReceivedAt)}${skipped}`
    : 'No form data received yet';
  // Redrawing only on change keeps the scroll position and what is being typed.
  if (changed) render();
}

function alertText(text) {
  $('alert').hidden = !text;
  $('alert').textContent = text ?? '';
}

/** Changes a request; `act` makes the call and gives the new overview. */
async function change(act, message) {
  state.busy = true;
  renderDetail();
  const mine = ++version;
  try {
    const data = await act();
    state.pick = null;
    if (mine === version) show(data);
    toast(message);
  } catch (error) {
    toast(error.message);
    void load();
  } finally {
    state.busy = false;
    renderDetail();
  }
}

/* ---------- Requests ---------- */

function visibleRequests() {
  const words = state.search.toLowerCase().split(/\s+/).filter(Boolean);
  return state.data.requests.filter((r) => {
    if (state.stage !== 'all' && stageOf(r) !== state.stage) return false;
    if (state.district && r.district !== state.district) return false;
    const text = [r.farmerName, r.farmerMobile, r.village, r.taluka, r.district, r.requestNumber, r.pilotName, r.crop].join(' ').toLowerCase();
    return words.every((word) => text.includes(word));
  });
}

function renderFilters() {
  const counts = Object.groupBy(state.data.requests, stageOf);
  $('statuses').replaceChildren(
    ...Object.entries({ ...STAGES, all: 'All' }).map(([id, label]) =>
      h('button', { type: 'button', 'aria-pressed': String(state.stage === id), onclick: () => { state.stage = id; renderRequests(); } },
        `${label} ${id === 'all' ? state.data.requests.length : (counts[id]?.length ?? 0)}`)),
  );
  const districts = [...new Set(state.data.requests.map((r) => r.district))].sort();
  if (state.district && !districts.includes(state.district)) districts.push(state.district);
  districtFilter.setOptions([['', 'All districts'], ...districts.map((name) => [name, name])]);
  districtFilter.value = state.district;
}

function renderList() {
  const items = visibleRequests();
  if (!items.length) {
    $('list').replaceChildren(h('li', {}, state.data.requests.length
      ? empty('Nothing here', 'No request matches these filters.')
      : empty('No requests yet', 'New form and mobile app requests appear here.')));
    return;
  }
  $('list').replaceChildren(...items.map((r) => {
    const isOpen = r.id === state.openId;
    return line({ name: 'request', open: isOpen, toggle: (open, node) => toggleRequest(r.id, open, node) }, [
      isNew(r) && newDot(),
      h('strong', {}, r.farmerName),
      h('span', { className: 'about' }, requestAbout(r)),
      withAdmin(r) ? tag('waiting', 'Asked admin for a pilot') : tag(stageOf(r)),
      h('time', { dateTime: r.createdAt }, day(r.createdAt)),
    ], isOpen && requestDetails(r));
  }));
}

/** One request is open at a time, because the chosen pilot belongs to it. */
function toggleRequest(id, open, node) {
  if (!open) {
    if (state.openId === id) state.openId = null;
    return;
  }
  void seen(state.data.requests.find((r) => r.id === id), node);
  if (state.openId === id) return;
  Object.assign(state, { openId: id, pick: null });
  renderDetail();
  // Closing a long one above moves this one; keep the clicked line in sight.
  if (node.getBoundingClientRect().top < 80) node.scrollIntoView();
}

/** The details are on screen: the request no longer counts in the menu, on any device. */
async function seen(r, node) {
  if (!r || !isNew(r)) return;
  r.seen = true;
  node.querySelector('.new')?.remove();
  frame.draw(state.data);
  // An answer already on its way does not know this yet.
  if (!state.busy) version += 1;
  try {
    await send('POST', '/api/requests/seen', { items: [{ id: r.id, at: r.updatedAt }] });
  } catch (error) {
    if (error.status === 401) return location.replace('/login');
    // The next refresh brings the right number back.
    toast(error.message);
  }
}

/** Fills the open request again. */
function renderDetail() {
  const r = state.data?.requests.find((item) => item.id === state.openId);
  const index = r ? visibleRequests().indexOf(r) : -1;
  $('list').children[index]?.querySelector('.more')?.replaceChildren(...requestDetails(r));
}

const requestDetails = (r) => [...requestFacts(r), assignBlock(r, stageOf(r))];

function assignBlock(r, stage) {
  const history = [
    ['Pilot', r.pilotName],
    ['Pilot’s mobile', r.pilotMobile && call(r.pilotMobile)],
    ['Assigned', r.assignedAt && dayTime(r.assignedAt)],
    ['Accepted', r.acceptedAt && dayTime(r.acceptedAt)],
    ['Started', r.startedAt && dayTime(r.startedAt)],
    ['Completed', r.completedAt && dayTime(r.completedAt)],
    ['Cancelled', r.cancelledAt && dayTime(r.cancelledAt)],
  ];
  if (r.status !== 'NEW') return h('div', { className: 'assign' }, h('h3', {}, 'Progress'), facts(history));

  const { pilots } = state.data;
  const others = pilotsFor(r, pilots.map((pilot) => ({ ...pilot, open: pilot.jobs.waiting + pilot.jobs.active })));
  const asked = withAdmin(r);
  const assignment = `/api/requests/${r.id}/assignment`;
  const pilotRequest = `/api/requests/${r.id}/pilot-request`;
  const { list, button } = pilotChoice({
    r, pilots: others, pick: state.pick, busy: state.busy,
    picked: (id) => { state.pick = id; },
    assign: (pilot) => void change(() => send('PUT', assignment, { pilotId: pilot.id }), `Sent to ${pilot.name}`),
  });
  const plain = (label, act, message) =>
    h('button', { type: 'button', className: 'plain', disabled: state.busy, onclick: () => void change(act, message) }, label);
  // The admin helps only when no own pilot is left to ask.
  const canAsk = stage === 'unassigned' && !asked && others.every(({ id }) => r.declinedBy.some((item) => item.id === id));
  return h('div', { className: 'assign' },
    h('h3', {}, stage === 'waiting' ? 'Change pilot' : 'Assign a pilot'),
    stage === 'waiting' && facts(history),
    asked && h('p', { className: 'note' }, `You asked the admin for a pilot on ${dayTime(r.pilotRequestedAt)}. The pilot’s name appears here once the admin has chosen one.`),
    r.declinedBy.length > 0 && stage === 'unassigned' && h('p', { className: 'note' }, `Declined by ${r.declinedBy.map((item) => item.name).join(', ')}.${asked ? '' : canAsk ? ' No other pilot of yours is free: ask the admin for one.' : ' Choose another pilot.'}`),
    others.length > 0 ? list : !asked && h('p', { className: 'muted' }, stage === 'waiting' ? 'You have no other pilot for this request.'
      : pilots.length ? 'None of your pilots can take this request now. The admin can send one from another district.'
        : 'No pilot is registered in your districts. The admin can send one from another district.'),
    h('div', { className: 'actions' }, others.length > 0 && button,
      canAsk && h('button', { type: 'button', className: others.length ? 'plain' : 'primary', disabled: state.busy,
        onclick: () => void change(() => send('PUT', pilotRequest, {}), 'The admin was asked for a pilot') }, state.busy ? 'Saving…' : 'Ask admin for a pilot'),
      asked && plain('Cancel request to admin', () => api(pilotRequest, { method: 'DELETE' }), 'Request to the admin cancelled'),
      stage === 'waiting' && plain(`Take back from ${r.pilotName ?? 'pilot'}`, () => api(assignment, { method: 'DELETE' }), 'Taken back from the pilot')));
}

function renderRequests() {
  renderFilters();
  renderList();
}

/* ---------- Pilots ---------- */

/** Runs a change to a pilot and shows the new overview. */
async function pilotChange(request, message) {
  state.busy = true;
  const mine = ++version;
  try {
    const data = await request();
    if (mine === version) show(data);
    toast(message);
  } finally {
    state.busy = false;
  }
}
const pilotStatus = (pilot, status, message) =>
  pilotChange(() => send('PUT', `/api/pilots/${pilot.id}/status`, { status }), message);

const jobs = (count) => `${count} ${count === 1 ? 'request' : 'requests'}`;
function pilotActions(pilot) {
  const { waiting, active } = pilot.jobs;
  const returned = waiting > 0 && `${jobs(waiting)} not accepted yet ${waiting === 1 ? 'comes' : 'come'} back to you to assign again.`;
  const stop = () => confirmAction({
    title: `Stop ${pilot.name}?`,
    text: ['They are logged out of the app and cannot log in or get new requests until you press "Start again". Nothing is deleted.',
      returned,
      active > 0 && `${jobs(active)} in progress ${active === 1 ? 'stays' : 'stay'} with this pilot, who can finish only after you start them again.`].filter(Boolean),
    button: 'Stop temporarily', busy: 'Stopping…',
    run: () => pilotStatus(pilot, 'STOPPED', `${pilot.name} is stopped`),
  });
  const remove = () => confirmAction({
    title: `Remove ${pilot.name}?`,
    text: ['Their account and RPCLI document are deleted. This cannot be undone. Completed work stays in the list.', returned].filter(Boolean),
    button: 'Remove completely', busy: 'Removing…', danger: true,
    run: () => pilotChange(() => api(`/api/pilots/${pilot.id}`, { method: 'DELETE' }), `${pilot.name} is removed`),
  });
  const start = (event) => {
    event.currentTarget.disabled = true;
    pilotStatus(pilot, 'ACTIVE', `${pilot.name} can work again`).catch((error) => { toast(error.message); renderPilots(); });
  };
  const password = () => newPilotPassword(pilot, (newPassword) =>
    pilotChange(() => send('PUT', `/api/pilots/${pilot.id}/password`, { newPassword }), `New password for ${pilot.name} saved`));
  return h('div', { className: 'actions' },
    h('button', { type: 'button', className: 'plain', onclick: password }, 'Set new password'),
    h('button', { type: 'button', className: 'plain', onclick: pilot.stopped ? start : stop }, pilot.stopped ? 'Start again' : 'Stop'),
    h('button', { type: 'button', className: 'remove', onclick: remove }, 'Remove'));
}

/** The same list as in the admin panel, with the buttons to manage each pilot. */
function renderPilots() {
  const { pilots } = state.data;
  const words = $('search-pilots').value.toLowerCase().split(/\s+/);
  const shown = pilots.filter((p) => words.every((word) => `${p.name} ${p.mobile} ${p.district ?? ''} ${p.uanNumber ?? ''}`.toLowerCase().includes(word)));
  $('pilot-list').replaceChildren(...(shown.length ? shown.map(pilotLine)
    : [h('li', {}, empty('Nothing here', pilots.length ? 'No pilot matches.' : 'Add a pilot here, or ask them to register in the mobile app.'))]));
}
const pilotLine = (p) => line({ open: state.openPilots.has(p.id), toggle: (open) => { state.openPilots[open ? 'add' : 'delete'](p.id); } }, [
  h('strong', {}, p.name),
  h('span', { className: 'about' }, [phone(p.mobile), p.district].filter(Boolean).join(' · ')),
  p.stopped ? h('span', { className: 'tag stopped' }, 'Stopped') : h('span', { className: 'tag completed' }, 'Working'),
], facts([
  ['Mobile', call(p.mobile)], ['District', p.district], ['Registered', day(p.registeredAt)],
  ['Drone (UAN)', p.uanNumber], ['Drone size', p.categories.map((c) => c[0].toUpperCase() + c.slice(1)).join(', ')],
  ['Waiting', p.jobs.waiting], ['In progress', p.jobs.active], ['Completed', p.jobs.completed],
]), pilotActions(p));
$('search-pilots').addEventListener('input', () => { if (state.data) renderPilots(); });

/* ---------- Dashboard and profile ---------- */

function renderDashboard() {
  const { analytics: a, pilots, me } = state.data;
  const stopped = pilots.filter((pilot) => pilot.stopped).length;
  /** Opens the requests with this filter. */
  const requests = (stage) => ({ href: '#requests', onclick: () => {
    Object.assign(state, { stage, district: '', search: '', openId: null });
    $('search').value = '';
    renderRequests();
  } });
  $('view-dashboard').replaceChildren(
    h('p', { className: 'muted hello' }, `Welcome, ${me.name}. These figures are for ${me.districts.map(({ name }) => name).join(', ')}.`),
    h('div', { className: 'figures' },
      figure('Total income', rupees(a.received), 'Paid by farmers'),
      figure('Payment pending', rupees(a.pending), 'For completed jobs'),
      figure('All requests', String(a.requests), `${inPhases(a, 'CANCELLED')} cancelled`, requests('all')),
      figure('Pilots', String(pilots.length), stopped ? `${stopped} stopped` : 'In your districts', { href: '#pilots' }),
      figure('Jobs completed', String(a.completed), `${a.vighas.toLocaleString('en-IN')} vigha sprayed`, requests('completed')),
      figure('Jobs in progress', String(inPhases(a, 'ACCEPTED', 'SURVEILLANCE', 'SPRAYING')), 'Accepted by a pilot', requests('active')),
      figure('Waiting for pilot', String(inPhases(a, 'WAITING_PILOT')), 'Not accepted yet', requests('waiting')),
      figure('To assign', String(inPhases(a, 'TO_ASSIGN')), 'Requests without a pilot', requests('unassigned'))),
    incomePerMonth(a.months));
}

function renderProfile() {
  const { me } = state.data;
  $('view-profile').replaceChildren(h('section', { className: 'panel' }, h('h2', {}, me.name),
    facts([['Role', 'Supervisor'], ['Mobile', phone(me.mobile)], [me.districts.length === 1 ? 'District' : 'Districts', me.districts.map(({ name }) => name).join(', ')]]),
    h('div', { className: 'actions' },
      h('button', { type: 'button', className: 'primary', onclick: () => changePassword('/api/change-password') }, 'Change password'),
      h('button', { type: 'button', className: 'plain', onclick: logout }, 'Log out'))));
}

const SECTIONS = {
  dashboard: { label: 'Dashboard' },
  requests: { label: 'Requests', badge: (data) => data.requests.filter(isNew).length },
  pilots: { label: 'Pilots' },
  profile: { label: 'Profile' },
};
const frame = sidebar(SECTIONS, 'Krushi Shetra', () => {
  if (state.data) showSection();
  return Boolean(state.data);
});

function showSection() {
  frame.draw(state.data);
  for (const key of Object.keys(SECTIONS)) $(`view-${key}`).hidden = key !== frame.route().section;
}

function render() {
  $('filters').hidden = false;
  showSection();
  renderDashboard();
  renderProfile();
  renderRequests();
  renderPilots();
}

$('add-pilot').addEventListener('click', () => {
  if (!state.data) return;
  addPilot(state.data.me.districts, (pilot, own) => {
    toast(`${pilot.name} is added and can log in to the mobile app${own ? '' : '. Only supervisors of that district see this pilot'}`);
    void load(true);
  });
});
async function logout() {
  await send('POST', '/api/logout', {}).catch(() => undefined);
  location.replace('/login');
}
$('logout').addEventListener('click', logout);
$('refresh').addEventListener('click', () => void load(true));
$('search').addEventListener('input', (event) => { state.search = event.target.value; if (state.data) renderList(); });
setInterval(() => { if (!document.hidden && !state.busy) void load(); }, POLL_MS);
document.addEventListener('visibilitychange', () => { if (!document.hidden) void load(); });
void load();
