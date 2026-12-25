import { addPilot } from './add-pilot.js';
import { combobox } from './combobox.js';
import { $, api, call, changePassword, day, dayTime, empty, h, send, toast } from './ui.js';

const POLL_MS = 15_000;
const SERVICES = { SPRAYING: 'Spraying', SURVEILLANCE: 'Surveillance', SURVEILLANCE_AND_SPRAYING: 'Surveillance and spraying' };
const SEASONS = { kharif: 'Kharif', rabi: 'Rabi', zaid: 'Zaid / summer', other: 'Perennial / horticulture' };
const STAGES = { unassigned: 'To assign', waiting: 'Waiting for pilot', active: 'In progress', completed: 'Completed', cancelled: 'Cancelled' };
const SOURCES = { FORM: 'Google Form', APP: 'Mobile app', PILOT: 'Booked by pilot' };

const state = { data: null, tab: 'requests', stage: 'unassigned', district: '', search: '', openId: null, pick: null, pilotSearch: '', busy: false };

const districtFilter = combobox({
  id: 'district-filter',
  options: [['', 'All districts']],
  attributes: { 'aria-label': 'District' },
  onchange: (value) => { state.district = value; renderList(); },
});
$('district').append(districtFilter.node);

const rupees = (value) => `₹${value.toLocaleString('en-IN')}`;
const stageOf = (r) =>
  r.status === 'NEW' ? (r.pilotId ? 'waiting' : 'unassigned') : r.status === 'COMPLETED' ? 'completed' : r.status === 'CANCELLED' ? 'cancelled' : 'active';
const tag = (stage) => h('span', { className: `tag ${stage}` }, STAGES[stage]);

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
      if (!state.data) $('list').replaceChildren(empty('No data yet', 'Requests appear here once the backend answers.'));
    }
  } finally {
    $('refresh').disabled = false;
  }
}

function show(data) {
  const changed = JSON.stringify([data.requests, data.pilots]) !==
    JSON.stringify(state.data && [state.data.requests, state.data.pilots]);
  state.data = data;
  $('me').textContent = data.me.name;
  $('my-districts').textContent = `Your districts: ${data.me.districts.map(({ name }) => name).join(', ')}`;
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

async function change(requestId, pilotId, message) {
  state.busy = true;
  renderDetail();
  const mine = ++version;
  try {
    const path = `/api/requests/${requestId}/assignment`;
    const data = await (pilotId ? send('PUT', path, { pilotId }) : api(path, { method: 'DELETE' }));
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
    $('list').replaceChildren(state.data.requests.length
      ? empty('Nothing here', 'No request matches these filters.')
      : empty('No requests yet', 'New form and mobile app requests appear here.'));
    return;
  }
  $('list').replaceChildren(...items.map((r) =>
    h('button', { type: 'button', className: 'row', 'aria-current': r.id === state.openId ? 'true' : null, onclick: () => open(r.id) },
      h('strong', {}, r.farmerName), tag(stageOf(r)),
      h('span', {}, [r.crop ?? r.form?.crops.join(', '), SERVICES[r.serviceType]].filter(Boolean).join(' · ')),
      h('small', {}, day(r.createdAt)),
      h('small', {}, `${r.village}, ${r.taluka}, ${r.district}`),
      h('small', {}, r.pilotName ?? ''))));
}

function open(id) {
  state.openId = id;
  state.pick = null;
  state.pilotSearch = '';
  renderList();
  renderDetail();
  document.querySelector('.split').classList.toggle('open', id !== null);
  if (matchMedia('(max-width: 860px)').matches) window.scrollTo(0, 0);
}

function facts(rows) {
  return h('dl', {}, rows.filter(([, value]) => value !== null && value !== undefined && value !== '').flatMap(([label, value]) => [h('dt', {}, label), h('dd', {}, value)]));
}

function renderDetail() {
  const r = state.data?.requests.find((item) => item.id === state.openId);
  if (!r) {
    $('detail').replaceChildren(empty('Select a request', 'Choose a farmer to see the details and assign a pilot.'));
    return;
  }
  const f = r.form;
  const stage = stageOf(r);
  const maps = f?.mapsLink ?? (r.coordinates && `https://www.google.com/maps?q=${r.coordinates.latitude},${r.coordinates.longitude}`);
  const vighas = r.vighas === null ? null : `${r.vighas} vigha`;
  const area = f?.area ? `${f.area} ${f.areaUnit}${vighas && !['vigha', 'bigha'].includes(f.areaUnit) ? ` (about ${vighas})` : ''}` : vighas;
  $('detail').replaceChildren(
    h('button', { type: 'button', className: 'plain back', onclick: () => open(null) }, 'Back to list'),
    h('div', { className: 'head' },
      h('div', {}, h('h2', {}, r.farmerName), h('p', { className: 'muted' }, `${r.requestNumber} · ${f?.responseId.startsWith('web-') ? 'Web form' : SOURCES[r.source]} · ${dayTime(r.createdAt)}`)),
      tag(stage)),
    assignBlock(r, stage),
    h('h3', {}, 'Farmer'),
    facts([
      ['Mobile', call(r.farmerMobile)],
      ['Email', f?.email && h('a', { href: `mailto:${f.email}` }, f.email)],
      ['Aadhaar', f?.maskedAadhaar],
      ['Village', r.village],
      ['Taluka', r.taluka],
      ['District', r.district],
    ]),
    h('h3', {}, 'Work requested'),
    facts([
      ['Service', SERVICES[r.serviceType]],
      ['Date of spraying', f?.preferredDate && day(`${f.preferredDate}T00:00:00`)],
      ['Season', SEASONS[r.cropSeason]],
      ['Crop', f?.crops.join(', ') || r.crop],
      ['What to spray', f?.sprays.join(', ') || r.spray],
      ['Spray material', f?.materialBy],
      ['Area', area],
      ['Field', f ? f.surveyNumber : r.landmark],
      ['Location', maps && h('a', { href: maps, target: '_blank', rel: 'noopener noreferrer' }, 'Open in Google Maps')],
      ['Other details', f?.notes],
      ['Estimated cost', rupees(r.estimatedCost)],
    ]),
  );
}

function assignBlock(r, stage) {
  const history = [
    ['Pilot', r.pilotName],
    ['Assigned', r.assignedAt && dayTime(r.assignedAt)],
    ['Accepted', r.acceptedAt && dayTime(r.acceptedAt)],
    ['Started', r.startedAt && dayTime(r.startedAt)],
    ['Completed', r.completedAt && dayTime(r.completedAt)],
    ['Cancelled', r.cancelledAt && dayTime(r.cancelledAt)],
  ];
  if (r.status !== 'NEW') return h('div', { className: 'assign' }, h('h3', {}, 'Progress'), facts(history));

  const pilots = state.data.pilots;
  const others = pilots.filter((pilot) => pilot.id !== r.pilotId);
  const box = h('div', { className: 'pick', role: 'radiogroup', 'aria-label': 'Pilots' });
  const button = h('button', { type: 'button', className: 'primary' });
  const updateButton = () => {
    const pilot = pilots.find((item) => item.id === state.pick);
    button.disabled = state.busy || !pilot;
    button.textContent = state.busy ? 'Saving…' : pilot ? `Assign to ${pilot.name}` : 'Choose a pilot';
  };
  const drawPilots = () => {
    const query = state.pilotSearch.toLowerCase();
    const near = (pilot) => pilot.district === r.district;
    const shown = others
      .filter((pilot) => `${pilot.name} ${pilot.mobile} ${pilot.district ?? ''}`.toLowerCase().includes(query))
      .sort((a, b) => near(b) - near(a) || a.jobs.waiting + a.jobs.active - (b.jobs.waiting + b.jobs.active));
    box.replaceChildren(...(shown.length ? shown.map((pilot) =>
      h('label', {},
        h('input', { type: 'radio', name: 'pilot', value: pilot.id, checked: state.pick === pilot.id, disabled: state.busy, onchange: () => { state.pick = pilot.id; updateButton(); } }),
        h('span', {}, h('strong', {}, pilot.name), h('br'),
          h('small', { className: near(pilot) ? 'near' : 'muted' }, near(pilot) ? `${pilot.district}, same district` : (pilot.district ?? 'District not given')),
          r.declinedBy.some((item) => item.id === pilot.id) && h('small', { className: 'muted' }, ' · declined this request')),
        h('small', { className: 'muted' }, `${pilot.jobs.waiting + pilot.jobs.active} open`))) : [empty('No pilot found', pilots.length ? 'Try another name or district.' : 'No pilot is registered in your districts. Add one in the Pilots section, or ask them to register in the mobile app.')]));
  };
  drawPilots();
  updateButton();
  button.addEventListener('click', () => {
    const pilot = pilots.find((item) => item.id === state.pick);
    if (pilot) void change(r.id, pilot.id, `Sent to ${pilot.name}`);
  });
  return h('div', { className: 'assign' },
    h('h3', {}, stage === 'waiting' ? 'Change pilot' : 'Assign a pilot'),
    stage === 'waiting' && facts(history),
    r.declinedBy.length > 0 && stage === 'unassigned' && h('p', { className: 'note' }, `Declined by ${r.declinedBy.map((item) => item.name).join(', ')}. Choose another pilot.`),
    pilots.length > 5 && h('input', { id: 'pilot-search', type: 'search', placeholder: 'Search pilots', 'aria-label': 'Search pilots', value: state.pilotSearch, oninput: (event) => { state.pilotSearch = event.target.value; drawPilots(); } }),
    pilots.length > 0 && !others.length ? h('p', { className: 'muted' }, 'No other pilot is registered.') : box,
    h('div', { className: 'actions' }, others.length > 0 && button,
      stage === 'waiting' && h('button', { type: 'button', className: 'plain', disabled: state.busy, onclick: () => void change(r.id, null, 'Taken back from the pilot') }, `Take back from ${r.pilotName ?? 'pilot'}`)));
}

function renderRequests() {
  renderFilters();
  renderList();
  renderDetail();
}

/* ---------- Pilots ---------- */

function table(columns, rows) {
  return h('div', { className: 'panel' }, h('table', {},
    h('thead', {}, h('tr', {}, columns.map(([label, num]) => h('th', { className: num ? 'num' : '', scope: 'col' }, label)))),
    h('tbody', {}, rows.map((cells) => h('tr', {}, cells.map((cell, i) => h('td', { 'data-l': columns[i][0], className: columns[i][1] ? 'num' : '' }, cell ?? '–')))))));
}

function renderPilots() {
  const { pilots } = state.data;
  $('pilot-list').replaceChildren(pilots.length
    ? table([['Name'], ['Mobile'], ['District'], ['Drone UAN'], ['Drone size'], ['Registered'], ['Waiting', true], ['In progress', true], ['Completed', true]],
        pilots.map((p) => [h('strong', {}, p.name), call(p.mobile), p.district, p.uanNumber, p.categories.map((c) => c[0].toUpperCase() + c.slice(1)).join(', ') || null, day(p.registeredAt), String(p.jobs.waiting), String(p.jobs.active), String(p.jobs.completed)]))
    : empty('No pilots in your districts yet', 'Add a pilot here, or ask them to register in the mobile app.'));
}

function render() {
  $('filters').hidden = false;
  $('detail').hidden = false;
  $('n-requests').textContent = state.data.requests.length;
  $('n-pilots').textContent = state.data.pilots.length;
  renderRequests();
  renderPilots();
}

function selectTab(tab) {
  state.tab = tab;
  for (const button of document.querySelectorAll('[data-tab]')) {
    const current = button.dataset.tab === tab;
    if (current) button.setAttribute('aria-current', 'page');
    else button.removeAttribute('aria-current');
    $(button.dataset.tab).hidden = !current;
  }
}

/** The name at the top leads to the requests that still have to be assigned. */
function goHome(event) {
  // A new tab or window opens as usual.
  if (event.ctrlKey || event.metaKey || event.shiftKey) return;
  event.preventDefault();
  Object.assign(state, { stage: 'unassigned', district: '', search: '' });
  $('search').value = '';
  selectTab('requests');
  if (state.data) {
    renderFilters();
    open(null);
  }
  window.scrollTo(0, 0);
}

$('home').addEventListener('click', goHome);
for (const button of document.querySelectorAll('[data-tab]')) button.addEventListener('click', () => selectTab(button.dataset.tab));
$('add-pilot').addEventListener('click', () => {
  if (!state.data) return;
  addPilot(state.data.me.districts, (pilot, own) => {
    toast(`${pilot.name} is added and can log in to the mobile app${own ? '' : '. Only supervisors of that district see this pilot'}`);
    void load(true);
  });
});
$('password').addEventListener('click', () => { $('menu').open = false; changePassword('/api/change-password'); });
$('logout').addEventListener('click', async () => {
  await send('POST', '/api/logout', {}).catch(() => undefined);
  location.replace('/login');
});
document.addEventListener('click', (event) => { if (!$('menu').contains(event.target)) $('menu').open = false; });
$('refresh').addEventListener('click', () => void load(true));
$('search').addEventListener('input', (event) => { state.search = event.target.value; if (state.data) renderList(); });
setInterval(() => { if (!document.hidden && !state.busy) void load(); }, POLL_MS);
document.addEventListener('visibilitychange', () => { if (!document.hidden) void load(); });
selectTab('requests');
void load();
