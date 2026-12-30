import { forgotPassword, showCard } from './login.js';
import { facts, inPhases, line as row, newDot, PHASES, pie, pilotChoice, pilotsFor, requestAbout, requestFacts, rupees, SERVICES, sidebar, table } from './panel.js';
import { $, api, call, changePassword, check, confirmAction, day, dayTime, dialog, empty, field, form, h, newPilotPassword, phone, send, toast } from './ui.js';

/**
 * The admin panel (/admin). It is separate from the supervisor pages: neither links to the other.
 */
const STATUSES = { PENDING: 'Waiting for approval', APPROVED: 'Approved', STOPPED: 'Stopped', REJECTED: 'Rejected' };
const TAGS = { PENDING: 'unassigned', APPROVED: 'completed', STOPPED: 'stopped', REJECTED: 'cancelled' };
const STEPS = {
  RECEIVED: 'Request received', PILOT_REQUESTED: 'Supervisor asked for a pilot', ASSIGNED: 'Sent to pilot', ACCEPTED: 'Accepted by pilot', STARTED: 'Work started',
  SPRAYING: 'Spraying started', COMPLETED: 'Work completed', PAID: 'Payment received', CANCELLED: 'Cancelled by farmer',
};
const PASSWORD = '/api/admin/change-password';

const state = { data: null, status: 'ALL', phase: 'ALL', search: '', pilotSearch: '', group: 'ALL', unit: 'RUPEES', period: 'ALL', from: '', to: '', picks: new Map(), open: new Set(), busy: false };
const plural = (count, one) => `${count.toLocaleString('en-IN')} ${one}${count === 1 ? '' : 's'}`;
const tag = (label, kind) => h('span', { className: `tag ${kind}` }, label);
const PENDING = ({ status }) => status === 'PENDING';
/** Farmer requests that need the admin to choose a pilot. */
const TO_ASSIGN = ({ pilotId }) => !pilotId;
const SECTIONS = {
  dashboard: { label: 'Dashboard', draw: drawDashboard },
  farmers: { label: 'Farmer requests', draw: drawFarmerRequests, badge: (data) => data.farmerRequests.filter((r) => TO_ASSIGN(r) && !r.seen).length },
  requests: { label: 'New supervisors', draw: drawRequests, badge: (data) => data.supervisors.filter((item) => PENDING(item) && !item.seen).length },
  supervisors: { label: 'Supervisors', draw: drawSupervisors },
  pilots: { label: 'Pilots', draw: drawPilots },
  notifications: { label: 'Notifications', draw: drawNotifications, badge: (data) => data.unseenCount },
  profile: { label: 'Profile', draw: drawProfile },
};
const frame = sidebar(SECTIONS, 'Krushi Shetra admin', () => {
  render();
  return Boolean(state.data);
});

/* ---------- Login and loading ---------- */

function signedIn(yes) {
  document.body.classList.toggle('in', yes);
  if (yes) document.body.classList.remove('welcome-page');
  $('top').hidden = !yes;
}

const showForgot = () => forgotPassword({
  intro: 'Enter the mobile number that is saved in the admin profile.',
  login: '/admin',
  accounts: async (mobile) => {
    await send('POST', '/api/admin/password-reset/check', { mobile });
    return [['ADMIN', 'Admin']];
  },
  save: (_, mobile, newPassword) => send('POST', '/api/admin/password-reset', { mobile, newPassword }),
  done: () => 'Log in with your new password.',
}, true);

function showLogin() {
  state.data = null;
  signedIn(false);
  alertText(null);
  const username = field({ name: 'username', label: 'User name', autocomplete: 'username', autocapitalize: 'none' });
  const password = field({ name: 'password', label: 'Password', type: 'password', autocomplete: 'current-password' });
  showCard([
    h('h1', {}, 'Admin login'),
    h('p', { className: 'muted' }, 'Follow every field, pilot and supervisor from one place.'),
    form({
      fields: () => [username, password],
      content: [username.node, password.node],
      button: 'Log in',
      busy: 'Logging in…',
      submit: async () => {
        await send('POST', '/api/admin/login', { username: username.value, password: password.value });
        await load();
      },
    }),
    h('p', { className: 'switch' }, h('button', { type: 'button', className: 'link', onclick: showForgot }, 'Forgot password?')),
  ]);
}

function alertText(text) {
  $('alert').hidden = !text;
  $('alert').textContent = text ?? '';
}

/** `version` stops a slow refresh from overwriting the result of a change made meanwhile. */
let version = 0;
async function load() {
  const mine = ++version;
  $('refresh').disabled = true;
  try {
    const data = await api('/api/admin/supervisors');
    if (mine === version) show(data);
  } catch (error) {
    if (error.status === 401) return showLogin();
    alertText(error.message);
    if (!state.data) {
      signedIn(true);
      $('page').replaceChildren(empty('Not connected', 'Press refresh to try again.'));
    }
  } finally {
    $('refresh').disabled = false;
  }
}

function show(data) {
  const changed = JSON.stringify(data) !== JSON.stringify(state.data);
  state.data = data;
  alertText(null);
  signedIn(true);
  // Redrawing only on change keeps the scroll position and what is being typed.
  if (changed) render();
}

/** Sends a change; the answer is the new state of everything. */
async function change(method, path, body, message) {
  state.busy = true;
  const mine = ++version;
  try {
    const data = await (body ? send(method, path, body) : api(path, { method }));
    if (mine === version) show(data);
    toast(message);
  } catch (error) {
    if (error.status === 401) showLogin();
    throw error;
  } finally {
    state.busy = false;
  }
}
/** Same for a button without a window that could show the error. */
async function quick(event, ...args) {
  const button = event.currentTarget;
  button.disabled = true;
  try {
    await change(...args);
  } catch (error) {
    toast(error.message);
    button.disabled = false;
  }
}

/* ---------- Frame ---------- */

function render() {
  if (!state.data) return;
  const { section } = frame.route();
  frame.draw(state.data);
  $('page').replaceChildren(...[SECTIONS[section].draw(state.data)].flat(Infinity).filter(Boolean));
}

/** A line that stays open after a refresh. `opened` runs when its details are shown. */
const line = (id, summary, ...details) => openLine(id, undefined, summary, ...details);
const openLine = (id, opened, ...content) => row({ open: state.open.has(id), toggle: (open, node) => {
  state.open[open ? 'add' : 'delete'](id);
  if (open) opened?.(node);
} }, ...content);

/* ---------- Dashboard ---------- */

const share = (value, total) => {
  const percent = total ? (value / total) * 100 : 0;
  return percent > 0 && percent < 0.1 ? '<0.1%' : `${percent.toLocaleString('en-IN', { maximumFractionDigits: 1 })}%`;
};

/** The pie has at most this many colours; the districts after them share a grey slice. */
const COLOURS = 8;
const short = new Intl.NumberFormat('en-IN', { notation: 'compact', maximumFractionDigits: 1 });

const PERIODS = { ALL: 'All time', SIX: '6 months', THREE: '3 months', CUSTOM: 'Custom' };
/** Today in India, like the days the backend sends: "2026-12-28". */
const today = () => new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
const showDay = (date) => day(`${date}T00:00:00`);

/** The first and last day of the chosen period; an empty one means no limit. */
function chosenDays(months) {
  if (state.period === 'CUSTOM') return [state.from, state.to];
  // Whole months: the present one and those before it.
  const first = { SIX: months.at(-6), THREE: months.at(-3) }[state.period];
  return first ? [`${first.month}-01`, today()] : ['', ''];
}

/** Income of every district, in rupees or as a part of the whole, for the chosen period. */
function incomeChart(data) {
  const { districts } = data.analytics;
  const result = h('div');
  const draw = () => result.replaceChildren(...incomeResult(data).filter(Boolean));
  const date = (key, label) => h('label', {}, label, h('input', { type: 'date', value: state[key], max: today(),
    // Only the result is drawn again, so the date can be typed to its end.
    oninput: (event) => { state[key] = event.target.value; draw(); } }));
  const choose = (event) => {
    state.period = event.target.value;
    if (state.period === 'CUSTOM' && !state.from && !state.to) Object.assign(state, { from: `${today().slice(0, 7)}-01`, to: today() });
    render();
  };
  draw();
  return h('section', { className: 'panel income' },
    h('div', { className: 'head' }, h('h2', {}, 'Income by district'),
      h('div', { className: 'chart-options' }, filterButtons('Show income in', [['RUPEES', '₹ Rupees'], ['PERCENT', '% Percentage']], 'unit'),
        h('select', { 'aria-label': 'Period', onchange: choose }, Object.entries(PERIODS).map(([id, label]) => h('option', { value: id, selected: id === state.period }, label))))),
    state.period === 'CUSTOM' && h('div', { className: 'dates' }, date('from', 'From'), date('to', 'To')),
    result,
    districts.length > 0 && h('details', { className: 'all-figures', open: state.open.has('figures'), ontoggle: (event) => { state.open[event.target.open ? 'add' : 'delete']('figures'); } },
      h('summary', {}, 'Show all figures of each district'),
      table(['District', 'Requests', 'Completed', 'Income (all time)', 'Payment pending'],
        districts.map((d) => [d.district, String(d.requests), String(d.completed), rupees(d.received), rupees(d.pending)]), 1)));
}

/** The total and the pie of the chosen period. */
function incomeResult({ analytics: { months }, districtIncome }) {
  const [from, to] = chosenDays(months);
  if (from && to && from > to) return [h('p', { className: 'note' }, '“From” must be before “To”.')];
  const rows = districtIncome
    // By the income of all time, so that a district keeps its colour and place in every period.
    .toSorted((a, b) => b.total - a.total || a.district.localeCompare(b.district))
    .map((item) => ({ district: item.district, income: !from && !to ? item.total
      : item.days.filter((paid) => (!from || paid.day >= from) && (!to || paid.day <= to)).reduce((all, { amount }) => all + amount, 0) }));
  const total = rows.reduce((all, { income }) => all + income, 0);
  const earning = rows.filter(({ income }) => income > 0);
  const percent = state.unit === 'PERCENT';
  const figure = (income) => (percent ? share(income, total) : rupees(income));
  const part = (name, value, slot) => ({
    name, value, slot, text: figure(value), title: `${name}: ${rupees(value)}, ${share(value, total)} of the income`,
    short: percent ? share(value, total) : `₹${short.format(value)}`,
  });
  const own = rows.length > COLOURS ? COLOURS - 1 : COLOURS;
  const parts = rows.slice(0, own).map(({ district, income }, index) => part(district, income, index + 1)).filter(({ value }) => value > 0);
  const others = rows.slice(own).filter(({ income }) => income > 0).sort((a, b) => b.income - a.income);
  if (others.length) {
    parts.push({ ...part(plural(others.length, 'other district'), others.reduce((all, { income }) => all + income, 0), 0),
      more: others.map(({ district, income }) => [district, figure(income)]) });
  }
  const none = rows.length - earning.length;
  const dates = from && to ? (from === to ? showDay(from) : `${showDay(from)} to ${showDay(to)}`)
    : from ? `From ${showDay(from)}` : to ? `Until ${showDay(to)}` : 'All time';
  return [
    h('strong', { className: 'hero' }, rupees(Math.round(total * 100) / 100)),
    h('p', { className: 'muted' }, `Paid by farmers · ${dates}`),
    parts.length ? pie(`Income by district: ${parts.map(({ title }) => title).join('; ')}`, parts)
      : h('p', { className: 'none' }, rows.length ? 'No farmer has paid in this period.' : 'The income of each district appears here once farmers pay.'),
    earning.length > 0 && none > 0 && h('p', { className: 'muted' }, `${plural(none, 'more district')} with requests but no income in this period.`),
  ];
}

function drawDashboard(data) {
  const { analytics: a, supervisors, pilots } = data;
  const stopped = pilots.filter((pilot) => pilot.stopped).length;
  const now = (label, value, note, href) => h('li', {}, h(href ? 'a' : 'div', { href }, h('span', {}, label, note && h('small', {}, note)), h('strong', {}, value)));
  return [
    h('div', { className: 'home' },
      incomeChart(data),
      h('section', { className: 'panel' }, h('h2', {}, 'Overview'), h('ul', { className: 'overview' },
        now('Payment pending', rupees(a.pending), 'For completed jobs'),
        now('Farmer requests', String(a.requests), `${inPhases(a, 'CANCELLED')} cancelled`, '#notifications'),
        now('Not accepted yet', String(inPhases(a, 'TO_ASSIGN', 'WAITING_PILOT')), 'No pilot has accepted'),
        now('Jobs in progress', String(inPhases(a, 'ACCEPTED', 'SURVEILLANCE', 'SPRAYING'))),
        now('Jobs completed', String(a.completed), `${a.vighas.toLocaleString('en-IN')} vigha sprayed`),
        now('Supervisors', String(supervisors.filter(({ status }) => status === 'APPROVED').length), 'Approved', '#supervisors'),
        now('Pilots', String(pilots.length), stopped ? `${stopped} stopped` : 'Registered', '#pilots')))),
  ];
}

/* ---------- Farmer requests: the admin chooses the pilot ---------- */

const REQUEST_GROUPS = {
  NO_SUPERVISOR: ['No supervisor', ({ hasSupervisor }) => !hasSupervisor],
  ASKED: ['Supervisor needs a pilot', ({ hasSupervisor }) => hasSupervisor],
};

function drawFarmerRequests({ farmerRequests }) {
  const inGroup = (key) => (key === 'ALL' ? farmerRequests : farmerRequests.filter(REQUEST_GROUPS[key][1]));
  // Those without a pilot first.
  const items = inGroup(state.group).toSorted((a, b) => TO_ASSIGN(b) - TO_ASSIGN(a));
  return [
    h('p', { className: 'muted' }, 'Requests from districts without a supervisor, and those for which a supervisor asks you for a pilot. Choose from all pilots. Once a pilot accepts, follow the work in Notifications.'),
    h('div', { className: 'tools' }, filterButtons('Filter by reason', [['ALL', `All ${farmerRequests.length}`], ...Object.entries(REQUEST_GROUPS).map(([key, [label]]) => [key, `${label} ${inGroup(key).length}`])], 'group')),
    items.length ? h('ul', { className: 'notices' }, items.map(farmerRequest))
      : empty('Nothing to assign', 'Requests that need a pilot from you appear here.'),
  ];
}

function farmerRequest(r) {
  const waiting = !TO_ASSIGN(r);
  const supervisors = state.data.supervisors.filter(({ status, districts }) => status === 'APPROVED' && districts.some(({ name }) => name === r.district));
  const pilots = pilotsFor(r, state.data.pilots.map((pilot) => ({ ...pilot, open: pilot.waiting + pilot.active })));
  const path = `/api/admin/requests/${r.id}/assignment`;
  const { list, button } = pilotChoice({
    r, pilots, pick: state.picks.get(r.id), busy: false,
    picked: (id) => { state.picks.set(r.id, id); },
    assign: (pilot) => {
      button.disabled = true;
      change('PUT', path, { pilotId: pilot.id }, `Sent to ${pilot.name}`)
        .then(() => state.picks.delete(r.id), (error) => { toast(error.message); void load(); })
        .finally(() => { button.disabled = false; });
    },
  });
  return openLine(`request-${r.id}`, (node) => { if (!waiting) void seen(r, node, 'requests', r.updatedAt); }, [
    !waiting && !r.seen && newDot(),
    h('strong', {}, r.farmerName),
    h('span', { className: 'about' }, requestAbout(r)),
    waiting ? tag('Waiting for pilot', 'waiting') : tag(r.hasSupervisor ? 'Supervisor needs a pilot' : 'No supervisor', 'unassigned'),
    h('time', { dateTime: r.createdAt }, dayTime(r.createdAt)),
  ],
    ...requestFacts(r),
    h('div', { className: 'assign' },
      h('h3', {}, waiting ? 'Change pilot' : 'Assign a pilot'),
      facts([
        ['Supervisor', supervisors.length ? supervisors.map(({ name, mobile }, index) => h('span', {}, index > 0 && ', ', `${name} `, call(mobile))) : 'None in this district'],
        ['Asked for a pilot', r.pilotRequestedAt && dayTime(r.pilotRequestedAt)],
        ['Pilot', r.pilotName], ['Pilot’s mobile', r.pilotMobile && call(r.pilotMobile)], ['Assigned', r.assignedAt && dayTime(r.assignedAt)],
      ]),
      r.declinedBy.length > 0 && h('p', { className: 'note' }, `Declined by ${r.declinedBy.map(({ name }) => name).join(', ')}.`),
      pilots.length ? list : h('p', { className: 'muted' }, 'No other pilot can take this request now.'),
      h('div', { className: 'actions' }, pilots.length > 0 && button,
        waiting && h('button', { type: 'button', className: 'plain', onclick: (event) => void quick(event, 'DELETE', path, null, 'Taken back from the pilot') }, `Take back from ${r.pilotName ?? 'pilot'}`))));
}

/* ---------- New supervisors ---------- */

function drawRequests({ supervisors }) {
  const items = supervisors.filter(PENDING);
  return [
    h('p', { className: 'muted' }, 'New supervisors who want to join. Check their details and certificates, then approve or reject them.'),
    items.length ? h('ul', { className: 'notices' }, items.map((item) => openLine(item.id, (node) => void seen(item, node, 'requests', item.registeredAt), [
      !item.seen && newDot(),
      h('strong', {}, item.name),
      h('span', { className: 'about' }, `${districtsOf(item)} · ${plural(item.drones.length, 'drone')}`),
      tag(STATUSES[item.status], TAGS[item.status]),
      h('time', { dateTime: item.registeredAt }, dayTime(item.registeredAt)),
    ], accountFacts(item), h('h3', {}, plural(item.drones.length, 'drone')), droneTable(item), actions(item))))
      : empty('No new supervisors', 'When a supervisor registers, the request appears here.'),
  ];
}

/* ---------- Supervisors ---------- */

const districtsOf = (item) => item.districts.map(({ name }) => name).join(', ');
const matches = (text, search) => search.toLowerCase().split(/\s+/).every((word) => text.toLowerCase().includes(word));

function searchField(key, label, draw) {
  return h('input', { type: 'search', placeholder: label, 'aria-label': label, value: state[key], oninput: (event) => { state[key] = event.target.value; draw(); } });
}
function filterButtons(label, options, key) {
  return h('div', { id: 'statuses', role: 'group', 'aria-label': label }, options.map(([id, text]) =>
    h('button', { type: 'button', 'aria-pressed': String(state[key] === id), onclick: () => { state[key] = id; render(); } }, text)));
}

function drawSupervisors(data) {
  // New registrations are in their own section.
  const supervisors = data.supervisors.filter((item) => !PENDING(item));
  const statuses = Object.entries(STATUSES).filter(([key]) => key !== 'PENDING');
  const list = h('ul', { className: 'notices' });
  const draw = () => {
    const items = supervisors
      .filter((item) => (state.status === 'ALL' || item.status === state.status) && matches(`${item.name} ${item.mobile} ${districtsOf(item)}`, state.search));
    list.replaceChildren(...(items.length ? items.map((item) => supervisorLine(data, item))
      : [h('li', {}, empty('Nothing here', supervisors.length ? 'No supervisor matches.' : 'Supervisors appear here once you approve them in New supervisors.'))]));
  };
  draw();
  return [
    h('div', { className: 'tools' },
      filterButtons('Filter by status', [['ALL', `All ${supervisors.length}`], ...statuses.map(([key, label]) => [key, `${label} ${supervisors.filter((item) => item.status === key).length}`])], 'status'),
      searchField('search', 'Search name, mobile or district', draw)),
    list,
  ];
}

const accountFacts = (item) => facts([
  ['Mobile', call(item.mobile)],
  [item.districts.length === 1 ? 'District' : 'Districts', districtsOf(item)],
  ['Registered', dayTime(item.registeredAt)],
  [STATUSES[item.status], item.decidedAt && dayTime(item.decidedAt)],
]);
const droneTable = (item) => table(['UAN number', 'DGCA certificate number', 'Certificate'], item.drones.map((drone) => [drone.uanNumber, drone.certificateNumber,
  h('a', { href: `/api/admin/certificates/${drone.certificateUploadId}`, target: '_blank', rel: 'noopener', title: drone.certificateName }, 'View certificate')]));

function supervisorLine({ work, pilots }, item) {
  const own = pilots.filter(({ districtId }) => item.districtIds.includes(districtId));
  const figures = work[item.id];
  return line(item.id, [
    h('strong', {}, item.name),
    h('span', { className: 'about' }, `${phone(item.mobile)} · ${districtsOf(item)}`),
    tag(STATUSES[item.status], TAGS[item.status]),
  ],
    accountFacts(item),
    h('h3', {}, 'Work in their districts'),
    facts([['Requests', figures.requests], ['Jobs completed', figures.completed], ['Income', rupees(figures.received)], ['Payment pending', rupees(figures.pending)]]),
    h('h3', {}, plural(item.drones.length, 'drone')), droneTable(item),
    h('h3', {}, `${plural(own.length, 'pilot')} in their districts`),
    own.length ? pilotTable(own) : h('p', { className: 'muted' }, 'No pilot is registered in these districts.'),
    actions(item));
}

const accountOf = (item) => `/api/admin/supervisors/${item.id}`;
const setStatus = (item, status) => change('PUT', `${accountOf(item)}/status`, { status }, `${item.name}: ${STATUSES[status].toLowerCase()}`);
const reject = (item) => confirmAction({
  title: `Reject ${item.name}?`,
  text: ['They cannot log in. They can correct their details and register again.'],
  button: 'Reject', busy: 'Rejecting…', danger: true,
  run: () => setStatus(item, 'REJECTED'),
});
const stop = (item) => confirmAction({
  title: `Stop ${item.name}?`,
  text: ['They are logged out and cannot log in until you press "Start again". Nothing is deleted.',
    'Meanwhile the requests of their districts come to you in Farmer requests, unless another supervisor has the same district.'],
  button: 'Stop temporarily', busy: 'Stopping…',
  run: () => setStatus(item, 'STOPPED'),
});
const remove = (item) => confirmAction({
  title: `Remove ${item.name}?`,
  text: ['Their account, drones and certificates are deleted. This cannot be undone.',
    'Requests and pilots of their districts are kept; new requests come to you, unless another supervisor has the same district. To work again they have to register as new.'],
  button: 'Remove completely', busy: 'Removing…', danger: true,
  run: () => change('DELETE', accountOf(item), null, `${item.name}: removed`),
});

function actions(item) {
  const button = (label, className, onclick) => h('button', { type: 'button', className, onclick }, label);
  return h('div', { className: 'actions' },
    item.status !== 'APPROVED' && button(item.status === 'STOPPED' ? 'Start again' : 'Approve', 'primary',
      (event) => void quick(event, 'PUT', `${accountOf(item)}/status`, { status: 'APPROVED' }, `${item.name}: approved`)),
    item.status === 'PENDING' && button('Reject', 'plain', () => reject(item)),
    item.status === 'APPROVED' && button('Stop temporarily', 'plain', () => stop(item)),
    item.status !== 'PENDING' && button('Remove', 'remove', () => remove(item)));
}

/* ---------- Pilots ---------- */

const pilotTag = ({ stopped }) => (stopped ? tag('Stopped', 'stopped') : tag('Working', 'completed'));
const pilotTable = (pilots) => table(['Name', 'Mobile', 'District', 'Account', 'In progress', 'Completed'],
  pilots.map((pilot) => [h('strong', {}, pilot.name), call(pilot.mobile), pilot.district, pilotTag(pilot), String(pilot.active), String(pilot.completed)]), 4);
const pilotPassword = (pilot) => newPilotPassword(pilot, (newPassword) =>
  change('PUT', `/api/admin/pilots/${pilot.id}/password`, { newPassword }, `New password for ${pilot.name} saved`));
const pilotLine = (pilot) => line(pilot.id, [
  h('strong', {}, pilot.name),
  h('span', { className: 'about' }, [phone(pilot.mobile), pilot.district].filter(Boolean).join(' · ')),
  pilotTag(pilot),
], facts([['Mobile', call(pilot.mobile)], ['District', pilot.district ?? 'Not given'], ['Account', pilot.stopped ? 'Stopped' : 'Working'],
  ['Waiting to accept', pilot.waiting], ['Jobs in progress', pilot.active], ['Jobs completed', pilot.completed]]),
  h('div', { className: 'actions' }, h('button', { type: 'button', className: 'plain', onclick: () => pilotPassword(pilot) }, 'Set new password')));

function drawPilots({ pilots }) {
  const list = h('ul', { className: 'notices' });
  const draw = () => {
    const items = pilots.filter((pilot) => matches(`${pilot.name} ${pilot.mobile} ${pilot.district ?? ''}`, state.pilotSearch));
    list.replaceChildren(...(items.length ? items.map(pilotLine) : [h('li', {}, empty('Nothing here', pilots.length ? 'No pilot matches.' : 'Pilots appear here once they register.'))]));
  };
  draw();
  return [
    h('p', { className: 'muted' }, 'Supervisors add, stop and remove the pilots of their districts. If a pilot forgets the password, you or their supervisor can set a new one.'),
    h('div', { className: 'tools' }, searchField('pilotSearch', 'Search name, mobile or district', draw)),
    list,
  ];
}

/* ---------- Notifications ---------- */

const GROUPS = {
  NEW: ['New', ['TO_ASSIGN', 'WAITING_PILOT']],
  WORK: ['In progress', ['ACCEPTED', 'SURVEILLANCE', 'SPRAYING']],
  PAYMENT: ['Payment pending', ['PAYMENT_PENDING']],
  DONE: ['Finished', ['PAID', 'CANCELLED']],
};
const removeNotices = (items) => ['POST', '/api/admin/notifications/remove', { items: items.map(({ id, at }) => ({ id, at })) },
  items.length === 1 ? 'Notification removed' : `${items.length} notifications removed`];

/** The details are on screen: the item no longer counts in the menu, on any device. `list` is 'notifications' or 'requests'. */
async function seen(item, node, list, at) {
  if (item.seen) return;
  item.seen = true;
  if (list === 'notifications') state.data.unseenCount -= 1;
  node.querySelector('.new')?.remove();
  frame.draw(state.data);
  // An answer already on its way does not know this yet.
  if (!state.busy) version += 1;
  try {
    await send('POST', `/api/admin/${list}/seen`, { items: [{ id: item.id, at }] });
  } catch (error) {
    if (error.status === 401) return showLogin();
    // The next refresh brings the right number back.
    toast(error.message);
  }
}

/** One line per notification; clicking it opens everything about the request below. */
function notice(item) {
  const place = `${item.village}, ${item.district}`;
  return openLine(item.id, (node) => void seen(item, node, 'notifications', item.at), [
    !item.seen && newDot(),
    h('strong', {}, item.farmerName),
    h('span', { className: 'about' }, `${SERVICES[item.serviceType]} · ${place}`),
    tag(...PHASES[item.phase]),
    h('time', { dateTime: item.at }, dayTime(item.at)),
  ],
    facts([
      ['Request number', item.requestNumber], ['Service', SERVICES[item.serviceType]], ['Place', place],
      item.amount === null ? ['Estimated cost', rupees(item.estimatedCost)] : ['Amount', rupees(item.amount)],
      ['Farmer’s mobile', call(item.farmerMobile)], ['Supervisor', item.supervisors.join(', ') || 'None in this district'], ['Pilot', item.pilotName ?? 'Not assigned'],
      ...(item.phase === 'TO_ASSIGN' && item.declined > 0 ? [['Declined by', plural(item.declined, 'pilot')]] : []),
      ['Last change', dayTime(item.at)],
    ]),
    h('ol', { className: 'steps' }, item.steps.map(({ step, at }) => h('li', {}, STEPS[step], h('time', { dateTime: at }, dayTime(at))))),
    h('div', { className: 'actions' }, h('button', { type: 'button', className: 'plain', 'aria-label': `Remove the notification of ${item.farmerName}`, onclick: (event) => void quick(event, ...removeNotices([item])) }, 'Remove')));
}

function drawNotifications({ notifications, notificationCount }) {
  const inGroup = (key) => notifications.filter(({ phase }) => key === 'ALL' || GROUPS[key][1].includes(phase));
  const items = inGroup(state.phase);
  return [
    h('p', { className: 'muted' }, 'Every farmer’s request and where it is now. The number in the menu counts those you have not opened yet; they have a dot. A removed notification returns only when its request moves on. The request itself is never deleted.'),
    h('div', { className: 'tools' },
      filterButtons('Filter by phase', [['ALL', `All ${notifications.length}`], ...Object.entries(GROUPS).map(([key, [label]]) => [key, `${label} ${inGroup(key).length}`])], 'phase'),
      items.length > 1 && h('button', { type: 'button', className: 'plain', onclick: () => confirmAction({
        title: `Remove ${items.length} notifications?`,
        text: ['They leave this list. The requests themselves stay, and one that moves on appears here again.'],
        button: 'Remove all shown', busy: 'Removing…',
        run: () => change(...removeNotices(items)),
      }) }, 'Remove all shown')),
    items.length ? h('ul', { className: 'notices' }, items.map(notice)) : empty('No notifications', 'New farmer requests and their progress appear here.'),
    notificationCount > notifications.length && h('p', { className: 'muted' }, `The latest ${notifications.length} of ${notificationCount} are shown.`),
  ];
}

/* ---------- Profile ---------- */

function saveMobile(known) {
  dialog(known ? 'Change mobile number' : 'Add mobile number', (close) => {
    const mobile = field({ name: 'mobile', label: 'Mobile number', help: '“Forgot password” on the admin login asks for this number. Keep it private.', type: 'tel', inputMode: 'tel', autocomplete: 'off', check: check.mobile });
    const password = field({ name: 'currentPassword', label: 'Current password', type: 'password', autocomplete: 'current-password' });
    return form({
      fields: () => [mobile, password],
      content: [mobile.node, password.node],
      button: 'Save',
      busy: 'Saving…',
      submit: async () => {
        await change('POST', '/api/admin/recovery-mobile', { mobile: mobile.value, currentPassword: password.value }, 'Mobile number saved');
        close();
      },
    });
  });
}

/** The number behind "Call now" on the Help & Support page of the pilot app. */
function saveSupport(known) {
  dialog(known ? 'Change support number' : 'Add support number', (close) => {
    const number = field({ name: 'phone', label: 'Help & Support number', help: 'Pilots see this number in the mobile app and can call it. Check it twice.', type: 'tel', inputMode: 'tel', autocomplete: 'off', value: known ?? '', check: check.support });
    return form({
      fields: () => [number],
      content: [number.node],
      button: 'Save',
      busy: 'Saving…',
      submit: async () => {
        await change('POST', '/api/admin/support-phone', { phone: number.value }, 'Support number saved. The app shows it when pilots open Help & Support');
        close();
      },
    });
  });
}

function drawProfile(data) {
  return [
    h('section', { className: 'panel' }, h('h2', {}, 'Help & Support in the mobile app'),
      facts([['Support number', data.supportPhone ? phone(data.supportPhone) : 'Not saved yet. Pilots cannot call for help from the app.']]),
      h('div', { className: 'actions' },
        h('button', { type: 'button', className: 'primary', onclick: () => saveSupport(data.supportPhone) }, data.supportPhone ? 'Change support number' : 'Add support number'))),
    h('section', { className: 'panel' }, h('h2', {}, data.username),
      facts([['Role', 'Admin'], ['Account made', dayTime(data.createdAt)], ['Password', data.passwordChanged ? 'Changed by you' : 'First password, please change it'],
        ['Forgot password number', data.recoveryMobile ? phone(data.recoveryMobile) : 'Not saved yet. Without it, “Forgot password” does not work.']]),
      h('div', { className: 'actions' },
        h('button', { type: 'button', className: 'primary', onclick: () => changePassword(PASSWORD, load) }, 'Change password'),
        h('button', { type: 'button', className: 'plain', onclick: () => saveMobile(data.recoveryMobile) }, data.recoveryMobile ? 'Change mobile number' : 'Add mobile number'),
        h('button', { type: 'button', className: 'plain', onclick: logout }, 'Log out'))),
  ];
}

async function logout() {
  try {
    await send('POST', '/api/admin/logout', {});
    location.replace('/admin');
  } catch (error) {
    toast(error.message);
  }
}

$('refresh').addEventListener('click', () => void load());
$('logout').addEventListener('click', logout);
setInterval(() => { if (!document.hidden && state.data && !state.busy) void load(); }, 30_000);
void load();
