const clean = (text) => text.toLowerCase().replace(/\s+/g, ' ').trim();

/** The options containing every typed word; those that start with the text come first. */
export function filterOptions(options, typed) {
  const needle = clean(typed);
  if (!needle) return options;
  const words = needle.split(' ');
  const found = options.filter(([, label, other = '']) => {
    const text = clean(`${label} ${other}`);
    return words.every((word) => text.includes(word));
  });
  const starts = ([, label, other = '']) => clean(label).startsWith(needle) || clean(other).startsWith(needle);
  return [...found.filter(starts), ...found.filter((option) => !starts(option))];
}

/**
 * A list to pick from where typing filters at once. `options` are [value, label, other words to
 * find it by]; values are texts and '' means nothing chosen. `last` is an option that always stays
 * visible. `onchange(value, left)` runs when the choice changes; `left` is true when that happened
 * because the person went on to another field.
 */
export function combobox({ id, options = [], value = '', last, noMatch = 'No match', attributes = {}, onchange = () => {} }) {
  const input = document.createElement('input');
  const list = document.createElement('ul');
  const node = document.createElement('div');
  node.className = 'combo';
  node.append(input, list);
  Object.assign(input, { id, type: 'text', autocomplete: 'off', spellcheck: false });
  Object.assign(list, { id: `${id}-list`, hidden: true });
  list.setAttribute('role', 'listbox');
  const fixed = { role: 'combobox', 'aria-autocomplete': 'list', 'aria-expanded': 'false', 'aria-controls': list.id };
  for (const [name, text] of Object.entries({ ...fixed, ...attributes })) {
    if (text !== null && text !== undefined && text !== false) input.setAttribute(name, text === true ? '' : text);
  }
  let typing = false;
  let shown = [];
  let active = -1;

  const all = () => (last ? [...options, last] : options);
  const labelOf = (wanted) => all().find((option) => option[0] === wanted)?.[1] ?? '';
  const mark = (index) => {
    active = index;
    list.querySelector('.active')?.classList.remove('active');
    const item = list.children[index];
    if (index < 0 || !item) return input.removeAttribute('aria-activedescendant');
    item.classList.add('active');
    item.scrollIntoView({ block: 'nearest' });
    input.setAttribute('aria-activedescendant', item.id);
  };
  const close = () => {
    list.hidden = true;
    mark(-1);
    input.setAttribute('aria-expanded', 'false');
  };
  const open = () => {
    if (input.disabled) return;
    shown = typing ? filterOptions(options, input.value) : options;
    const none = !shown.length;
    if (last) shown = [...shown, last];
    list.replaceChildren(...shown.map(([itemValue, label], index) => {
      const item = document.createElement('li');
      item.id = `${id}-option-${index}`;
      item.textContent = label;
      item.setAttribute('role', 'option');
      item.setAttribute('aria-selected', String(itemValue === value));
      item.addEventListener('click', () => choose(itemValue));
      return item;
    }));
    if (none && typing) {
      const message = document.createElement('li');
      message.className = 'none';
      message.textContent = noMatch;
      message.setAttribute('role', 'presentation');
      // After the options, so their positions stay the same as in `shown`.
      list.append(message);
    }
    list.hidden = false;
    input.setAttribute('aria-expanded', 'true');
    mark(typing ? (none ? -1 : 0) : shown.findIndex(([itemValue]) => itemValue === value));
    list.scrollIntoView({ block: 'nearest' });
  };
  const choose = (next, left = false) => {
    typing = false;
    const changed = next !== value;
    value = next;
    input.value = labelOf(value);
    close();
    if (changed) onchange(value, left);
  };

  // Keeps the text field in focus while an option is pressed.
  list.addEventListener('mousedown', (event) => event.preventDefault());
  input.addEventListener('click', () => { if (list.hidden) { input.select(); open(); } });
  input.addEventListener('input', () => { typing = true; open(); });
  input.addEventListener('blur', () => {
    if (!typing) return close();
    const text = clean(input.value);
    const same = all().filter(([, label, other = '']) => clean(label) === text || clean(other) === text);
    // Emptied: nothing chosen. Not in the list: the earlier choice comes back.
    choose(text ? (same.length === 1 ? same[0][0] : value) : '', true);
  });
  input.addEventListener('keydown', (event) => {
    if (event.isComposing) return;
    const move = { ArrowDown: 1, ArrowUp: -1 }[event.key];
    if (move) {
      event.preventDefault();
      if (list.hidden) open();
      else if (shown.length) mark((active + move + shown.length + (active < 0 && move < 0 ? 1 : 0)) % shown.length);
    } else if (event.key === 'Enter' && !list.hidden) {
      event.preventDefault();
      if (shown[active]) choose(shown[active][0]);
    } else if (event.key === 'Escape' && !list.hidden) {
      // Only the list closes, not the window it is in.
      event.preventDefault();
      event.stopPropagation();
      choose(value);
    }
  });
  input.value = labelOf(value);

  return {
    node,
    input,
    get value() { return value; },
    set value(next) { value = next; typing = false; input.value = labelOf(next); },
    /** New options, e.g. after a refresh; what is being typed stays. */
    setOptions(next) {
      options = next;
      if (!typing) input.value = labelOf(value);
      if (!list.hidden) open();
    },
  };
}
