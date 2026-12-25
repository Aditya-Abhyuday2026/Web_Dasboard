import { combobox } from './combobox.js';
import { PURPOSE, QUESTIONS, TEXT } from './form-questions.js';

const $ = (id) => document.getElementById(id);
const OTHER = 'other';
/** 0 = Gujarati, 1 = English. Answers hold choice positions, so changing language keeps them. */
let lang = new URLSearchParams(location.search).get('lang') === 'en' ? 1 : 0;
let answers = {};
let errors = {};
/** Same id on every retry, so pressing Submit again never adds a second request. */
let submissionId = crypto.randomUUID();
let sending = false;
/** Talukas with their villages per district code; 'loading' or 'failed' until they are here. */
const places = {};

function h(tag, props = {}, ...children) {
  const node = document.createElement(tag);
  for (const [key, value] of Object.entries(props)) {
    if (value === undefined || value === null || value === false) continue;
    if (key.startsWith('on')) node.addEventListener(key.slice(2), value);
    else if (key in node) node[key] = value;
    else node.setAttribute(key, value);
  }
  node.append(...children.flat().filter(Boolean));
  return node;
}

const visible = (question) => !question.show || question.show(answers);
const latinDigits = (text) => text.replace(/[૦-૯]/g, (digit) => String(digit.charCodeAt(0) - 0x0ae6));

function setAnswer(question, value, redraw = false) {
  answers[question.key] = value;
  if (errors[question.key]) {
    delete errors[question.key];
    const box = $(`q-${question.key}`);
    box.classList.remove('wrong');
    box.querySelector('.error')?.remove();
  }
  if (redraw) draw();
}

const districtCode = () => QUESTIONS.find((question) => question.key === 'district').options[answers.district]?.[2];

async function loadPlaces() {
  const code = districtCode();
  if (!code || Array.isArray(places[code]) || places[code] === 'loading') return;
  places[code] = 'loading';
  drawAgain();
  try {
    const response = await fetch(`/api/places/${code}`);
    if (!response.ok) throw new Error('No list');
    places[code] = (await response.json()).talukas;
  } catch {
    places[code] = 'failed';
  }
  // Drawing again would close a list the farmer has open, so only when this district is still chosen.
  if (districtCode() === code) drawAgain();
}

/** The talukas of the chosen district, or the villages of the chosen taluka: [code, name, other language], sorted. */
function placeOptions(question) {
  const talukas = places[districtCode()];
  if (!Array.isArray(talukas)) return [];
  const found = question.key === 'taluka'
    ? talukas.map((taluka) => [taluka.c, taluka.en, taluka.gu])
    : (talukas.find((taluka) => taluka.c === answers.taluka)?.v ?? []);
  const names = new Map();
  for (const [code, en, gu] of found) {
    const name = lang ? en : gu;
    // Two villages can be spelled the same in Gujarati only; the English name tells them apart.
    const twin = found.some((other) => other[2] === gu && other[1] !== en);
    const label = twin ? `${name} (${lang ? gu : en})` : name;
    if (!names.has(label)) names.set(label, [code, label, lang ? gu : en]);
  }
  return [...names.values()].sort((a, b) => a[1].localeCompare(b[1], lang ? 'en' : 'gu'));
}

/** Draws again and returns to the field the farmer was in. */
function drawAgain() {
  const { id } = document.activeElement;
  draw();
  if (id) $(id)?.focus();
}

/** A new district or taluka makes the choices below it wrong. `left`: the farmer went on to another field. */
function choosePlace(question, value, left) {
  if (question.key === 'district') delete answers.taluka;
  if (question.key !== 'village') delete answers.village;
  delete answers.villageText;
  setAnswer(question, value);
  const update = () => {
    drawAgain();
    if (question.key === 'district') loadPlaces();
  };
  // Drawing at once would swallow the tap that left this field.
  if (left) setTimeout(update, 250);
  else update();
}

/** A list the farmer can type in; `options` are [answer, name, name in the other language]. */
function listControl(question, options, { placeholder, disabled, last, describedBy }) {
  const list = combobox({
    id: question.key,
    options: options.map(([answer, ...names]) => [String(answer), ...names]),
    value: String(answers[question.key] ?? ''),
    last,
    noMatch: TEXT.noMatch[lang],
    attributes: {
      placeholder, disabled, required: question.required, 'aria-describedby': describedBy,
      'aria-invalid': errors[question.key] ? 'true' : null,
    },
    onchange: (value, left) => choosePlace(question, value === '' ? undefined : value === OTHER ? OTHER : Number(value), left),
  });
  return list.node;
}

function placeControl(question, describedBy) {
  const state = places[districtCode()];
  const ready = answers[question.parent] !== undefined && Array.isArray(state);
  const waiting = answers[question.parent] !== undefined && state === 'loading';
  const chosen = answers[question.key];
  return [
    listControl(question, ready ? placeOptions(question) : [], {
      placeholder: (waiting ? TEXT.loading : answers[question.parent] === undefined ? question.first : TEXT.type)[lang],
      disabled: !ready, last: question.other && [OTHER, TEXT.other[lang]], describedBy,
    }),
    chosen === OTHER && h('input', {
      type: 'text', maxLength: 60, value: answers.villageText ?? '', placeholder: TEXT.otherVillage[lang], 'aria-label': TEXT.otherVillage[lang],
      autocomplete: 'off', required: true, oninput: (event) => { answers.villageText = event.target.value; setAnswer(question, OTHER); },
    }),
    question.key === 'taluka' && state === 'failed' &&
      h('p', { className: 'error', role: 'alert' }, TEXT.noList[lang], ' ', h('button', { type: 'button', className: 'plain', onclick: loadPlaces }, TEXT.retry[lang])),
  ];
}

function textControl(question, describedBy) {
  const props = {
    id: question.key, name: question.key, value: answers[question.key] ?? '', maxLength: question.max ?? 200,
    autocomplete: question.autocomplete ?? 'off', required: question.required, 'aria-describedby': describedBy,
    'aria-invalid': errors[question.key] ? 'true' : null,
    oninput: (event) => setAnswer(question, event.target.value),
  };
  if (question.type === 'long') return h('textarea', props);
  if (question.type === 'date') return h('input', { ...props, type: 'date', maxLength: null });
  // Room for "+91" and spaces; they are removed before checking.
  if (question.type === 'digits') return h('input', { ...props, type: 'text', inputmode: 'numeric', maxLength: 20 });
  return h('input', { ...props, type: 'text', inputmode: question.type === 'number' ? 'decimal' : null });
}

function choices(question) {
  const many = question.type === 'many';
  const chosen = many ? (answers[question.key] ?? []) : [answers[question.key]];
  const choice = (value, label) =>
    h('label', { className: 'choice' },
      h('input', {
        type: many ? 'checkbox' : 'radio', name: question.key, checked: chosen.includes(value),
        onchange: (event) => {
          const now = answers[question.key] ?? [];
          const next = many ? (event.target.checked ? [...now, value] : now.filter((item) => item !== value)) : value;
          const id = event.target.id;
          setAnswer(question, next, !many || value === OTHER);
          $(id)?.focus();
        },
        id: `${question.key}-${value}`,
      }),
      h('span', {}, label));
  return [
    ...question.options.map((option, index) => choice(index, option[lang])),
    question.other && choice(OTHER, TEXT.other[lang]),
    question.other && chosen.includes(OTHER) &&
      h('input', {
        type: 'text', maxLength: 60, value: answers[`${question.key}Text`] ?? '', 'aria-label': TEXT.other[lang],
        oninput: (event) => { answers[`${question.key}Text`] = event.target.value; },
      }),
  ];
}

function draw() {
  document.documentElement.lang = lang ? 'en' : 'gu';
  document.title = TEXT.title[lang];
  for (const id of ['title', 'intro', 'thanks', 'another']) $(id).textContent = TEXT[id][lang];
  $('submit').textContent = TEXT[sending ? 'sending' : 'submit'][lang];
  $('material').textContent = TEXT.material[lang];
  // Only a survey needs no spraying material.
  $('material').hidden = answers.service === 1;
  for (const button of document.querySelectorAll('[data-lang]')) button.setAttribute('aria-pressed', String(Number(button.dataset.lang) === lang));
  $('questions').replaceChildren(...QUESTIONS.filter(visible).map((question) => {
    if (question.section) return h('h2', {}, question.section[lang]);
    const { key } = question;
    const title = [question.title[lang], question.required && h('span', { className: 'star', 'aria-hidden': 'true' }, ' *')];
    const help = question.help && h('p', { className: 'help', id: `${key}-help` }, question.help[lang]);
    const error = errors[key] && h('p', { className: 'error', id: `${key}-error` }, errors[key][lang]);
    const described = [help && `${key}-help`, error && `${key}-error`].filter(Boolean).join(' ') || null;
    const className = `question${error ? ' wrong' : ''}`;
    if (question.type === 'one' || question.type === 'many') {
      return h('fieldset', { className, id: `q-${key}`, 'aria-describedby': described }, h('legend', {}, title), help, choices(question), error);
    }
    const control = question.type === 'list'
      ? listControl(question, question.options.map((option, index) => [index, option[lang], option[1 - lang]]), { placeholder: TEXT.type[lang], describedBy: described })
      : question.type === 'place' ? placeControl(question, described) : textControl(question, described);
    return h('div', { className, id: `q-${key}` }, h('label', { htmlFor: key }, title), help, control, error);
  }));
}

/** The answer as Google would send it: text, or a list of texts. Empty when not answered. */
function valueOf(question) {
  const answer = answers[question.key];
  if (question.type === 'one' || question.type === 'list') return question.options[answer]?.[lang] ?? '';
  if (question.type === 'place') {
    if (answer === OTHER) return (answers.villageText ?? '').trim();
    return placeOptions(question).find(([code]) => code === answer)?.[1] ?? '';
  }
  if (question.type === 'many') {
    return (answer ?? [])
      .map((item) => (item === OTHER ? (answers[`${question.key}Text`] ?? '').trim() : question.options[item][lang]))
      .filter(Boolean);
  }
  const text = (answer ?? '').trim();
  if (question.type === 'number') return latinDigits(text).replace(',', '.');
  if (question.type !== 'digits') return text;
  const digits = latinDigits(text).replace(/\D/g, '');
  return question.key === 'mobile' && digits.length === 12 && digits.startsWith('91') ? digits.slice(2) : digits;
}

function problem(key) {
  $('problem').hidden = !key;
  $('problem').textContent = key ? TEXT[key][lang] : '';
}

async function submit(event) {
  event.preventDefault();
  if (sending) return;
  const asked = QUESTIONS.filter((question) => question.key && visible(question));
  const sent = { [PURPOSE.ids[lang]]: PURPOSE.answer[lang] };
  errors = {};
  for (const question of asked) {
    const value = valueOf(question);
    if (!value.length) {
      if (question.required) errors[question.key] = answers[question.key] === OTHER ? TEXT.otherVillage : TEXT.required;
    } else if (question.pattern && !question.pattern.test(value)) {
      errors[question.key] = question.error;
    } else {
      sent[question.ids[lang]] = value;
    }
  }
  const first = asked.find((question) => errors[question.key]);
  if (first) {
    draw();
    problem('fix');
    const box = $(`q-${first.key}`);
    box.scrollIntoView({ block: 'center' });
    const inputs = box.querySelectorAll('input,textarea');
    // With "other" chosen the name of the village is missing, not the choice.
    inputs[first.type === 'place' ? inputs.length - 1 : 0].focus({ preventScroll: true });
    return;
  }
  problem(null);
  sending = true;
  $('submit').disabled = true;
  $('submit').textContent = TEXT.sending[lang];
  try {
    const response = await fetch('/api/form', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id: submissionId, answers: sent, website: $('form').elements.website.value }),
    });
    const body = await response.json().catch(() => null);
    if (!response.ok || !body?.success) problem('failed');
    else if (body.data.unreadable) problem('refused');
    else {
      $('form').hidden = true;
      $('intro').hidden = true;
      $('done').hidden = false;
      $('done').focus();
    }
  } catch {
    problem('failed');
  } finally {
    sending = false;
    $('submit').disabled = false;
    $('submit').textContent = TEXT.submit[lang];
  }
}

$('form').addEventListener('submit', submit);
$('another').addEventListener('click', () => {
  answers = {};
  submissionId = crypto.randomUUID();
  $('form').hidden = false;
  $('intro').hidden = false;
  $('done').hidden = true;
  draw();
  window.scrollTo(0, 0);
});
for (const button of document.querySelectorAll('[data-lang]')) {
  button.addEventListener('click', () => {
    lang = Number(button.dataset.lang);
    problem(null);
    draw();
  });
}
draw();
