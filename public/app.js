const $ = (id) => document.getElementById(id);
const POLL_MS = 15_000;
const SERVICES = { SPRAYING: 'Spraying', SURVEILLANCE: 'Surveillance', SURVEILLANCE_AND_SPRAYING: 'Surveillance and spraying' };
const SEASONS = { kharif: 'Kharif', rabi: 'Rabi', zaid: 'Zaid / summer', other: 'Perennial / horticulture' };
const STAGES = { unassigned: 'To assign', waiting: 'Waiting for pilot', active: 'In progress', completed: 'Completed', cancelled: 'Cancelled' };
const SOURCES = { FORM: 'Google Form', APP: 'Mobile app', PILOT: 'Booked by pilot' };

const state = { data: null, tab: 'requests', stage: 'unassigned', district: '', search: '', openId: null, pick: null, pilotSearch: '', busy: false };

/** Builds elements with textContent only: what farmers typed is never treated as HTML. */
function h(tag, props = {}, ...children) {
  const node = document.createElement(tag);
  for (const [key, value] of Object.entries(props)) {
    if (value === undefined || value === null || value === false) continue;
    if (key.startsWith('on')) node.addEventListener(key.slice(2), value);
    else if (key in node && key !== 'list') node[key] = value;
    else node.setAttribute(key, value === true ? '' : value);
  }
  node.append(...children.flat().filter((child) => child !== null && child !== undefined && child !== false));
  return node;
}

const day = (iso) => new Date(iso).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
const dayTime = (iso) => new Date(iso).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });
const rupees = (value) => `₹${value.toLocaleString('en-IN')}`;
const phone = (mobile) => mobile.replace(/^\+91(\d{5})(\d{5})$/, '+91 $1 $2');
const call = (mobile) => h('a', { href: `tel:${mobile}` }, phone(mobile));
const stageOf = (r) =>
  r.status === 'NEW' ? (r.pilotId ? 'waiting' : 'unassigned') : r.status === 'COMPLETED' ? 'completed' : r.status === 'CANCELLED' ? 'cancelled' : 'active';
const tag = (stage) => h('span', { className: `tag ${stage}` }, STAGES[stage]);
const empty = (title, text) => h('div', { className: 'empty' }, h('strong', {}, title), text);

async function api(path, options = {}) {
  const response = await fetch(path, options);
  const body = await response.json().catch(() => null);
  if (!response.ok || !body?.success) throw new Error(body?.error?.message ?? 'Something went wrong. Try again.');
  return body.data;
}

/** `version` stops a slow poll from overwriting the result of an assignment made meanwhile. */
let version = 0;
async function load(force = false) {
  const mine = ++version;
  if (force || !state.data) $('sync').textContent = 'Loading…';
  $('refresh').disabled = force;
  try {
    const data = await api(`/api/overview${force ? '?refresh=1' : ''}`);
    if (mine === version) show(data);
  } catch (error) {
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
  const changed = JSON.stringify([data.requests, data.pilots, data.enquiries]) !==
    JSON.stringify(state.data && [state.data.requests, state.data.pilots, state.data.enquiries]);
  state.data = data;
  alertText(data.form.error);
  const skipped = data.form.skipped ? ` · ${data.form.skipped} unreadable` : '';
  $('sync').textContent = !data.form.configured
    ? 'Google Form not connected'
    : data.form.lastSyncedAt ? `Form checked ${dayTime(data.form.lastSyncedAt)}${skipped}` : '';
  // Redrawing only on change keeps the scroll position and what is being typed.
  if (changed) render();
}

function alertText(text) {
  $('alert').hidden = !text;
  $('alert').textContent = text ?? '';
}

let toastTimer;
function toast(text) {
  $('toast').textContent = text;
  $('toast').hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { $('toast').hidden = true; }, 4000);
}

async function change(requestId, pilotId, message) {
  state.busy = true;
  renderDetail();
  const mine = ++version;
  try {
    const data = await api(`/api/requests/${requestId}/assignment`, pilotId
      ? { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ pilotId }) }
      : { method: 'DELETE' });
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
  $('district').replaceChildren(h('option', { value: '' }, 'All districts'), ...districts.map((name) => h('option', { value: name }, name)));
  $('district').value = state.district;
}

function renderList() {
  const items = visibleRequests();
  if (!items.length) {
    $('list').replaceChildren(state.data.requests.length
      ? empty('Nothing here', 'No request matches these filters.')
      : empty('No requests yet', 'New Google Form and mobile app requests appear here.'));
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
      h('div', {}, h('h2', {}, r.farmerName), h('p', { className: 'muted' }, `${r.requestNumber} · ${SOURCES[r.source]} · ${dayTime(r.createdAt)}`)),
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
      ['Preferred date', f?.preferredDate && day(`${f.preferredDate}T00:00:00`)],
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
        h('small', { className: 'muted' }, `${pilot.jobs.waiting + pilot.jobs.active} open`))) : [empty('No pilot found', pilots.length ? 'Try another name or district.' : 'Pilots appear after they register in the mobile app.')]));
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

/* ---------- Pilots and questions ---------- */

function table(columns, rows) {
  return h('div', { className: 'panel' }, h('table', {},
    h('thead', {}, h('tr', {}, columns.map(([label, num]) => h('th', { className: num ? 'num' : '', scope: 'col' }, label)))),
    h('tbody', {}, rows.map((cells) => h('tr', {}, cells.map((cell, i) => h('td', { 'data-l': columns[i][0], className: columns[i][1] ? 'num' : '' }, cell ?? '–')))))));
}

function renderPilots() {
  const { pilots } = state.data;
  $('pilots').replaceChildren(pilots.length
    ? table([['Name'], ['Mobile'], ['District'], ['Drone UAN'], ['Drone size'], ['Registered'], ['Waiting', true], ['In progress', true], ['Completed', true]],
        pilots.map((p) => [h('strong', {}, p.name), call(p.mobile), p.district, p.uanNumber, p.categories.map((c) => c[0].toUpperCase() + c.slice(1)).join(', ') || null, day(p.registeredAt), String(p.jobs.waiting), String(p.jobs.active), String(p.jobs.completed)]))
    : empty('No pilots yet', 'Pilots appear here after they register in the mobile app.'));
}

function renderEnquiries() {
  const { enquiries } = state.data;
  $('enquiries').replaceChildren(enquiries.length
    ? table([['Farmer'], ['Mobile'], ['Place'], ['Question'], ['Received']],
        enquiries.map((q) => [h('strong', {}, q.name), call(q.mobile), `${q.village}, ${q.taluka}, ${q.district}`, q.question, dayTime(q.createdAt)]))
    : empty('No questions yet', 'Farmers who choose “Only ask a question” in the form appear here.'));
}

function render() {
  $('filters').hidden = false;
  $('detail').hidden = false;
  $('n-requests').textContent = state.data.requests.length;
  $('n-pilots').textContent = state.data.pilots.length;
  $('n-enquiries').textContent = state.data.enquiries.length;
  renderRequests();
  renderPilots();
  renderEnquiries();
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

for (const button of document.querySelectorAll('[data-tab]')) button.addEventListener('click', () => selectTab(button.dataset.tab));
$('refresh').addEventListener('click', () => void load(true));
$('search').addEventListener('input', (event) => { state.search = event.target.value; if (state.data) renderList(); });
$('district').addEventListener('change', (event) => { state.district = event.target.value; renderList(); });
setInterval(() => { if (!document.hidden && !state.busy) void load(); }, POLL_MS);
document.addEventListener('visibilitychange', () => { if (!document.hidden) void load(); });
selectTab('requests');
void load();
