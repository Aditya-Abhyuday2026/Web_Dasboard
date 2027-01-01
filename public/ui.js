import { combobox, filterOptions } from './combobox.js';

/** Shared by the dashboard, login, registration and admin pages. */
export const $ = (id) => document.getElementById(id);

/** Builds elements with textContent only: what people typed is never treated as HTML. */
export function h(tag, props = {}, ...children) {
  const node = document.createElement(tag);
  for (const [key, value] of Object.entries(props)) {
    if (value === undefined || value === null || value === false) continue;
    if (key.startsWith('on')) node.addEventListener(key.slice(2), value);
    else if (key in node && key !== 'list') node[key] = value;
    else node.setAttribute(key, value === true ? '' : value);
  }
  node.append(...children.flat(Infinity).filter((child) => child !== null && child !== undefined && child !== false));
  return node;
}

export const day = (iso) => new Date(iso).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
export const dayTime = (iso) => new Date(iso).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });
export const phone = (mobile) => mobile.replace(/^\+91(\d{5})(\d{5})$/, '+91 $1 $2');
export const call = (mobile) => h('a', { href: `tel:${mobile}` }, phone(mobile));
export const empty = (title, text) => h('div', { className: 'empty' }, h('strong', {}, title), text);

export async function api(path, options = {}) {
  const response = await fetch(path, options).catch(() => {
    throw new Error('No connection. Check your internet and try again.');
  });
  const body = await response.json().catch(() => null);
  if (!response.ok || !body?.success) {
    const error = new Error(body?.error?.message ?? 'Something went wrong. Try again.');
    throw Object.assign(error, { status: response.status, code: body?.error?.code, details: body?.error?.details });
  }
  return body.data;
}
export const send = (method, path, data) =>
  api(path, { method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data) });

let toastTimer;
export function toast(text) {
  $('toast').textContent = text;
  $('toast').hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { $('toast').hidden = true; }, 5000);
}

/* ---------- Forms ---------- */

/** Same rules as the backend, which checks everything again. */
const CODE = /^(?=.*\d)[A-Z0-9/-]{6,20}$/i;
export const check = {
  name: (v) => v.length < 2 && 'Enter the full name',
  mobile: (v) => !/^(\+?91|0)?[6-9]\d{9}$/.test(v.replace(/[\s-]/g, '')) && 'Enter a valid 10-digit mobile number',
  // A mobile, a landline with its area code or a toll-free number.
  support: (v) => check.mobile(v) && !/^(0\d{9,10}|1[89]\d{8,11})$/.test(v.replace(/[\s()-]/g, '')) && 'Enter a mobile, landline (with area code) or toll-free number',
  uan: (v) => !CODE.test(v) && 'Enter a valid UAN number (6–20 letters, numbers, - or /)',
  rpcli: (v) => !CODE.test(v) && 'Enter a valid RPCLI number (6–20 letters, numbers, - or /)',
  certificate: (v) => !/^(?=.*\d)[A-Z0-9][A-Z0-9 ./-]{2,39}$/i.test(v) && 'Enter a valid certificate number',
  pincode: (v) => !/^[1-9]\d{5}$/.test(v) && 'Enter a valid 6-digit PIN code',
  password: (v) => !(v.length >= 8 && /\p{L}/u.test(v) && /\d/.test(v)) && 'Use at least 8 characters with letters and numbers',
};

let fieldCount = 0;
/**
 * One labelled field. `name` is the backend's name for it, so its errors find their field.
 * `options` makes it a list that typing filters; type "file" and "password" get what they need.
 */
export function field({ name, label, help, optional, check: rule, options, type = 'text', ...props }) {
  const id = `field-${(fieldCount += 1)}`;
  const list = options && combobox({
    id, options, attributes: { placeholder: 'Type or select', ...props }, onchange: () => { if (!error.hidden) self.ok(); },
  });
  const input = list ? list.input : h('input', { id, type, ...props });
  const error = h('p', { className: 'error', id: `${id}-error`, hidden: true });
  input.setAttribute('aria-describedby', error.id);
  const show = type === 'password' && h('button', {
    type: 'button', className: 'show', 'aria-label': 'Show password', 'aria-pressed': 'false',
    onclick: () => {
      const visible = input.type === 'password';
      input.type = visible ? 'text' : 'password';
      show.textContent = visible ? 'Hide' : 'Show';
      show.setAttribute('aria-pressed', String(visible));
    },
  }, 'Show');
  const node = h('div', { className: 'field' },
    h('label', { htmlFor: id }, label, optional ? h('small', {}, ' (optional)') : h('span', { className: 'star', 'aria-hidden': 'true' }, ' *')),
    help && h('p', { className: 'help' }, help),
    show ? h('div', { className: 'secret' }, input, show) : list ? list.node : input,
    error);
  const self = {
    name, node, input,
    get value() { return list ? list.value : type === 'file' ? input.files[0] : type === 'password' ? input.value : input.value.trim(); },
    set value(next) { (list || input).value = next; },
    /** Empties a password and hides the next one again. */
    clear() {
      input.value = '';
      if (show && input.type !== 'password') show.click();
    },
    fail(message) {
      error.textContent = message || '';
      error.hidden = !message;
      input.setAttribute('aria-invalid', String(Boolean(message)));
    },
    /** Shows what is wrong; true when all is well. */
    ok() {
      const { value } = self;
      let message = null;
      if (!value) message = optional ? null : type === 'file' ? 'Upload this document' : options ? 'Select one' : 'This is required';
      else if (type === 'file') message = checkFile(value);
      else if (rule) message = rule(value) || null;
      self.fail(message);
      return !message;
    },
  };
  if (type === 'file') input.accept = '.pdf,.jpg,.jpeg,.png';
  if (!list) input.addEventListener('change', () => { if (!error.hidden) self.ok(); });
  return self;
}

/**
 * Tick all that apply. Works like `field`; its value is the list of ticked values. `filter` (its
 * placeholder) adds a text field that shows only the matching ones; ticked ones stay ticked.
 */
export function choices({ name, label, help, options, className = '', summary, filter }) {
  const boxes = options.map(([value]) => h('input', { type: 'checkbox', value }));
  const error = h('p', { className: 'error', id: `field-${(fieldCount += 1)}-error`, hidden: true });
  const labels = options.map(([, text], index) => h('label', {}, boxes[index], text));
  const none = h('p', { className: 'help', hidden: true }, 'No match');
  const search = filter && h('input', {
    type: 'search', placeholder: filter, 'aria-label': filter, autocomplete: 'off',
    oninput: () => {
      const found = filterOptions(options, search.value);
      labels.forEach((item, index) => { item.hidden = !found.includes(options[index]); });
      none.hidden = found.length > 0;
    },
    // Enter would send the whole form.
    onkeydown: (event) => { if (event.key === 'Enter') event.preventDefault(); },
  });
  const chosen = summary && h('p', { className: 'help', role: 'status' });
  const draw = () => {
    if (chosen) chosen.textContent = summary(options.filter((_, index) => boxes[index].checked).map(([, text]) => text));
  };
  const self = {
    name,
    input: search || boxes[0],
    get value() { return boxes.filter((box) => box.checked).map((box) => box.value); },
    fail(message) { error.textContent = message || ''; error.hidden = !message; },
    ok() { self.fail(self.value.length ? null : 'Select at least one'); return self.value.length > 0; },
    node: h('fieldset', { className: 'field', 'aria-describedby': error.id },
      h('legend', {}, label, h('span', { className: 'star', 'aria-hidden': 'true' }, ' *')),
      help && h('p', { className: 'help' }, help),
      search,
      h('div', { className: `choices ${className}` }, labels, none),
      chosen,
      error),
  };
  for (const box of boxes) box.addEventListener('change', () => { draw(); if (!error.hidden) self.ok(); });
  draw();
  return self;
}

/** Password and its repetition. */
export function passwordFields(name, label = 'Password') {
  const first = field({ name, label, type: 'password', autocomplete: 'new-password', help: 'At least 8 characters with letters and numbers', check: check.password });
  const again = field({ name: `${name}-again`, label: `Repeat the ${label.toLowerCase()}`, type: 'password', autocomplete: 'new-password', check: (v) => v !== first.value && 'The two passwords are not the same' });
  return [first, again];
}

function checkFile(file) {
  if (!/\.(pdf|jpe?g|png)$/i.test(file.name)) return 'Only PDF, JPG or PNG files are allowed';
  if (!file.size) return 'This file is empty';
  return file.size > 5 * 1024 * 1024 ? 'The file is larger than 5 MB' : null;
}

const uploaded = new WeakMap();
/** Sends a file once, even when the form has to be sent again. Files wait 50 minutes at most. */
export async function upload(file, purpose) {
  const known = uploaded.get(file);
  if (known && Date.now() - known.at < 50 * 60_000) return known.result;
  const query = new URLSearchParams({ purpose, fileName: file.name });
  const result = await api(`/api/uploads?${query}`, { method: 'POST', headers: { 'Content-Type': 'application/octet-stream' }, body: file });
  uploaded.set(file, { at: Date.now(), result });
  return result;
}

/**
 * A form that checks its fields, then runs `submit(progress)`. `fields()` gives the current ones.
 * Backend errors go to the field they are about, others above the button. A password that the
 * backend refused is emptied; it stays when there was no connection or the server failed.
 */
export function form({ fields, content, button, busy, submit }) {
  const problem = h('p', { className: 'problem', role: 'alert', hidden: true });
  const action = h('button', { type: 'submit', className: 'primary' }, button);
  const say = (text) => { problem.textContent = text || ''; problem.hidden = !text; };
  const toField = (item) => { item.input.focus(); item.node.scrollIntoView({ block: 'center' }); };
  const run = async (event) => {
    event.preventDefault();
    if (action.disabled) return;
    say('');
    const wrong = fields().filter((item) => !item.ok());
    if (wrong.length) {
      say('Please correct the marked fields.');
      return toField(wrong[0]);
    }
    action.disabled = true;
    action.textContent = busy;
    const slow = setTimeout(() => { action.textContent = 'The server is starting, please wait up to a minute…'; }, 6000);
    try {
      await submit((text) => { action.textContent = text; });
    } catch (error) {
      const marked = (error.details ?? []).flatMap(({ field: name, message }) => {
        const item = fields().find((one) => one.name === name);
        item?.fail(message);
        return item ? [item] : [];
      });
      const others = (error.details ?? []).filter(({ field: name }) => !marked.some((item) => item.name === name));
      say(marked.length && !others.length ? 'Please correct the marked fields.' : others[0]?.message ?? error.message);
      const refused = error.status >= 400 && error.status < 500 && !error.details?.length
        ? fields().filter((item) => item.input.autocomplete === 'current-password') : [];
      for (const item of refused) item.clear();
      const next = marked[0] ?? refused[0];
      if (next) toField(next);
    } finally {
      clearTimeout(slow);
      action.disabled = false;
      action.textContent = button;
    }
  };
  return h('form', { noValidate: true, onsubmit: run }, content, problem, action);
}

/** Opens a window over the page; `build(close)` returns its content. */
export function dialog(title, build) {
  const box = h('dialog', { 'aria-label': title, onclose: () => box.remove() });
  const close = () => { box.close(); box.remove(); };
  box.append(
    h('div', { className: 'head' }, h('h2', {}, title), h('button', { type: 'button', className: 'plain', onclick: close }, 'Close')),
    build(close));
  document.body.append(box);
  box.showModal();
}

/** Asks before something important. `run` does it; its error is shown in the window. */
export function confirmAction({ title, text, button, busy, danger, run }) {
  dialog(title, (close) => {
    const node = form({
      fields: () => [],
      content: text.map((line) => h('p', { className: 'ask' }, line)),
      button,
      busy,
      submit: async () => { await run(); close(); },
    });
    node.classList.toggle('danger', Boolean(danger));
    return node;
  });
}

/** A pilot forgot the password: the supervisor or the admin sets a new one. `save` sends it. */
export function newPilotPassword(pilot, save) {
  dialog(`New password for ${pilot.name}`, (close) => {
    const fields = passwordFields('newPassword', 'New password');
    return form({
      fields: () => fields,
      content: [
        h('p', { className: 'ask' }, `First make sure that it is really ${pilot.name} who asks: call ${phone(pilot.mobile)}. Then tell them the new password. They are logged out of the app and log in with it.`),
        ...fields.map((item) => item.node),
      ],
      button: 'Set password',
      busy: 'Saving…',
      submit: async () => { await save(fields[0].value); close(); },
    });
  });
}

export function changePassword(path, changed) {
  dialog('Change password', (close) => {
    const current = field({ name: 'currentPassword', label: 'Current password', type: 'password', autocomplete: 'current-password' });
    const fields = [current, ...passwordFields('newPassword', 'New password')];
    return form({
      fields: () => fields,
      content: fields.map((item) => item.node),
      button: 'Change password',
      busy: 'Saving…',
      submit: async () => {
        await send('POST', path, { currentPassword: current.value, newPassword: fields[1].value });
        close();
        toast('Password changed');
        changed?.();
      },
    });
  });
}
