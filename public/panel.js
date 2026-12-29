import { combobox } from './combobox.js';
import { $, call, day, dayTime, h } from './ui.js';

/** Sidebar, figures and request details shared by the supervisor dashboard and the admin panel. */
export const ICONS = {
  dashboard: 'M4 13h6V4H4zM14 20h6V4h-6zM4 20h6v-3H4z',
  requests: 'M4 4h16v16H4zM4 14h5l1.500 2.500h3L15 14h5M8 8h8',
  farmers: 'M12 21V11M12 13c0-4-3-6-7-6 0 4 3 6 7 6zM12 11c0-4 3-7 7-7 0 4-3 7-7 7zM5 21h14',
  supervisors: 'M12 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4 21c0-4 3.500-6.500 8-6.500s8 2.500 8 6.500',
  pilots: 'M9 9h6v6H9zM9 9 6 6M15 9l3-3M9 15l-3 3M15 15l3 3M3 5h6M15 5h6M3 19h6M15 19h6',
  notifications: 'M6 17V11a6 6 0 0 1 12 0v6l2 2H4zM10 21h4',
  profile: 'M3 5h18v14H3zM9 12a2 2 0 1 0 0-4 2 2 0 0 0 0 4zM6 16c.500-2 5.500-2 6 0M15 10h3M15 14h3',
};
/** Where a farmer's request is: label and colour of its tag. */
export const PHASES = {
  TO_ASSIGN: ['Pilot to be assigned', 'unassigned'],
  WAITING_PILOT: ['Waiting for pilot', 'waiting'],
  ACCEPTED: ['Accepted by pilot', 'active'],
  SURVEILLANCE: ['Surveillance going on', 'active'],
  SPRAYING: ['Spraying going on', 'active'],
  PAYMENT_PENDING: ['Done, payment pending', 'unassigned'],
  PAID: ['Done and paid', 'completed'],
  CANCELLED: ['Cancelled by farmer', 'cancelled'],
};
export const SERVICES = { SPRAYING: 'Spraying', SURVEILLANCE: 'Surveillance', SURVEILLANCE_AND_SPRAYING: 'Surveillance and spraying' };
const SEASONS = { kharif: 'Kharif', rabi: 'Rabi', zaid: 'Zaid / summer', other: 'Perennial / horticulture' };
const SOURCES = { FORM: 'Google Form', APP: 'Mobile app', PILOT: 'Booked by pilot' };
export const rupees = (value) => `₹${value.toLocaleString('en-IN')}`;
/** One line in a list; clicking it opens the details below. Lines with the same `name` open one at a time. */
export const line = ({ open, toggle, name }, summary, ...details) => h('li', {},
  h('details', { className: 'notice', name, open, ontoggle: (event) => toggle(event.target.open, event.target) },
    h('summary', {}, summary), h('div', { className: 'more' }, details)));
/** The dot of a line that still counts in the menu. */
export const newDot = () => h('span', { className: 'new', role: 'img', 'aria-label': 'Not opened yet', title: 'Not opened yet' });
export const facts = (rows) => h('dl', {}, rows.filter(([, value]) => value || value === 0).flatMap(([label, value]) => [h('dt', {}, label), h('dd', {}, value)]));

function svg(tag, attributes, ...children) {
  const node = document.createElementNS('http://www.w3.org/2000/svg', tag);
  for (const [name, value] of Object.entries(attributes)) node.setAttribute(name, value);
  node.append(...children);
  return node;
}
const icon = (path) => svg('svg', { viewBox: '0 0 24 24', 'aria-hidden': 'true' }, svg('path', { d: path }));

/**
 * The sidebar. `sections` are { key: { label, badge? } } and the address says which one is open:
 * #dashboard, #supervisors/<id>, … `changed` runs when that changes.
 */
export function sidebar(sections, name, changed) {
  const route = () => {
    const [section, id] = location.hash.slice(1).split('/');
    return Object.hasOwn(sections, section) ? { section, id } : { section: 'dashboard' };
  };
  const menu = (open) => {
    document.body.classList.toggle('open-menu', open);
    $('menu').setAttribute('aria-expanded', String(open));
  };
  $('menu').addEventListener('click', () => { menu(true); $('sections').querySelector('a')?.focus(); });
  $('shade').addEventListener('click', () => menu(false));
  $('sidebar').addEventListener('click', (event) => { if (event.target.closest('a')) menu(false); });
  document.addEventListener('keydown', (event) => { if (event.key === 'Escape') menu(false); });
  addEventListener('hashchange', () => {
    menu(false);
    if (!changed()) return;
    scrollTo(0, 0);
    $('title').focus({ preventScroll: true });
  });
  return {
    route,
    draw(data) {
      const { section } = route();
      $('sections').replaceChildren(...Object.entries(sections).map(([key, { label, badge }]) => {
        const count = badge?.(data) ?? 0;
        return h('a', { href: `#${key}`, 'aria-current': key === section ? 'page' : null }, icon(ICONS[key]), label,
          count > 0 && h('span', { className: 'badge', 'aria-label': `${count} new` }, count > 99 ? '99+' : String(count)));
      }));
      $('title').textContent = sections[section].label;
      document.title = `${sections[section].label} · ${name}`;
    },
  };
}

/** One number. With `link` ({ href, onclick }) it leads to the details. */
export const figure = (label, value, note, link) =>
  h(link ? 'a' : 'div', { className: 'figure', ...link }, h('span', {}, label), h('strong', {}, value), note && h('small', {}, note));

/** The height is set by script: the page's security rules do not allow style attributes. */
function column(value, most) {
  const mark = h('i', { 'aria-hidden': 'true', hidden: !value });
  mark.style.height = `calc((100% - 54px) * ${most ? value / most : 0})`;
  mark.style.minHeight = '3px';
  return mark;
}

/**
 * A pie chart with its list. `parts` are { name, value, text, short, title, slot, more? }: `text` is
 * shown in the list, `short` on the slice, `slot` is the colour (1–8, or 0 for grey) and `more`
 * holds [name, text] of what a grey part consists of. Pointing at a part marks it in both places.
 */
export function pie(label, parts) {
  const total = parts.reduce((all, { value }) => all + value, 0);
  const point = (turn, radius) => [Math.sin(turn * 2 * Math.PI) * radius, -Math.cos(turn * 2 * Math.PI) * radius].map((n) => n.toFixed(2)).join(' ');
  let from = 0;
  const slices = parts.map(({ value, short, title, slot }) => {
    const size = value / total;
    const to = from + size;
    const shape = size > 0.9999 ? svg('circle', { r: 100 })
      : svg('path', { d: `M0 0L${point(from, 100)}A100 100 0 ${size > 0.5 ? 1 : 0} 1 ${point(to, 100)}Z` });
    const [x, y] = (size > 0.9999 ? '0 0' : point(from + size / 2, 66)).split(' ');
    from = to;
    return svg('g', { class: `slice slot-${slot}` }, svg('title', {}, title), shape,
      // A narrow slice has no room for its number; the list has it.
      ...(size >= 0.08 ? [svg('text', { x, y, dy: '.35em' }, short)] : []));
  });
  const rows = parts.map(({ name, text, title, slot, more }) => {
    const row = [h('i', { className: `slot-${slot}`, 'aria-hidden': 'true' }), h('span', {}, name), h('b', {}, text)];
    return h('li', { title }, more
      ? h('details', {}, h('summary', {}, row), h('ul', {}, more.map(([other, amount]) => h('li', {}, h('span', {}, other), h('b', {}, amount)))))
      : h('div', {}, row));
  });
  const mark = (index) => [slices, rows].forEach((list) => list.forEach((node, i) => node.classList.toggle('faded', index !== null && i !== index)));
  [slices, rows].forEach((list) => list.forEach((node, index) => {
    node.addEventListener('mouseenter', () => mark(index));
    node.addEventListener('mouseleave', () => mark(null));
  }));
  return h('div', { className: 'pie' }, svg('svg', { viewBox: '-102 -102 204 204', role: 'img', 'aria-label': label }, ...slices), h('ol', {}, rows));
}

export function incomePerMonth(months) {
  const most = Math.max(...months.map(({ received }) => received));
  return h('section', { className: 'panel' }, h('h2', {}, 'Income per month'),
    h('ol', { className: 'columns-chart' }, months.map(({ month, received }) =>
      h('li', {}, rupees(received), column(received, most), h('span', {}, new Date(`${month}-01T00:00:00`).toLocaleDateString('en-IN', { month: 'short', year: '2-digit' }))))));
}
/** How many requests are in these phases. */
export const inPhases = (analytics, ...phases) =>
  analytics.phases.filter(({ phase }) => phases.includes(phase)).reduce((all, { count }) => all + count, 0);

/** What the farmer asked for: the details of a request. */
export function requestFacts(r) {
  const f = r.form;
  const maps = f?.mapsLink ?? (r.coordinates && `https://www.google.com/maps?q=${r.coordinates.latitude},${r.coordinates.longitude}`);
  const vighas = r.vighas === null ? null : `${r.vighas} vigha`;
  const area = f?.area ? `${f.area} ${f.areaUnit}${vighas && !['vigha', 'bigha'].includes(f.areaUnit) ? ` (about ${vighas})` : ''}` : vighas;
  return [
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
      ['Request number', r.requestNumber],
      ['Received', `${dayTime(r.createdAt)} · ${f?.responseId.startsWith('web-') ? 'Web form' : SOURCES[r.source]}`],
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
  ];
}

/** What the line of a request says about the work and the place. */
export const requestAbout = (r) => [r.crop ?? r.form?.crops.join(', '), SERVICES[r.serviceType], `${r.village}, ${r.district}`, r.pilotName].filter(Boolean).join(' · ');

/** The pilots who can get this request: those of the same district first, then those with the least work. */
export function pilotsFor(r, pilots) {
  const near = (pilot) => pilot.district === r.district;
  return pilots.filter((pilot) => pilot.id !== r.pilotId && !pilot.stopped).sort((a, b) => near(b) - near(a) || a.open - b.open);
}

/**
 * The dropdown with pilots and its button. `pilots` are { id, name, mobile, district, open };
 * `pick` is the chosen one, `picked(id)` runs when that changes and `assign(pilot)` on the button.
 */
export function pilotChoice({ r, pilots, pick, busy, picked, assign }) {
  let chosen = pilots.find(({ id }) => id === pick);
  const button = h('button', { type: 'button', className: 'primary', onclick: () => { if (chosen) assign(chosen); } });
  const update = () => {
    button.disabled = busy || !chosen;
    button.textContent = busy ? 'Saving…' : chosen ? `Assign to ${chosen.name}` : 'Assign';
  };
  update();
  const choice = combobox({
    id: `pilot-${r.id}`,
    options: pilots.map((pilot) => [pilot.id, [
      pilot.name,
      pilot.district === r.district ? `${pilot.district} (same district)` : (pilot.district ?? 'District not given'),
      `${pilot.open} open`,
      r.declinedBy.some((item) => item.id === pilot.id) && 'declined this request',
    ].filter(Boolean).join(' · '), pilot.mobile]),
    value: chosen?.id ?? '',
    noMatch: 'No pilot found',
    attributes: { 'aria-label': 'Pilot', placeholder: 'Choose a pilot', disabled: busy },
    onchange: (value) => { chosen = pilots.find(({ id }) => id === value); picked(value); update(); },
  });
  return { list: choice.node, button };
}

/** Columns from `numbers` on are right-aligned. */
export function table(columns, rows, numbers = Infinity) {
  return h('table', {},
    h('thead', {}, h('tr', {}, columns.map((label, i) => h('th', { scope: 'col', className: i >= numbers ? 'num' : '' }, label)))),
    h('tbody', {}, rows.map((cells) => h('tr', {}, cells.map((cell, i) => h('td', { 'data-l': columns[i], className: i >= numbers ? 'num' : '' }, cell ?? '–'))))));
}
