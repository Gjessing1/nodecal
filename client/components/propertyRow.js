import { icon } from './icons.js';

let rowCount = 0;

/**
 * An optional editor property (reminder, repeat, location, categories) as one
 * icon-led row: the property's name on the first line and its current value,
 * smaller, on the second ("None" when unset), so every row reads the same way
 * and the value shows without opening anything. A tap reveals the fields in
 * `body` below, at the full content width.
 *
 * The value is read back through `summarize` (or `chips`) each time the row
 * refreshes, so the editor's fields stay the single source of truth.
 *
 * @param {HTMLElement} rowHost - empty element that receives the row button
 * @param {HTMLElement} body - the fields, already in the DOM after rowHost
 * @param {{
 *   icon: string,
 *   label: string,
 *   summarize: () => string,
 *   chips?: () => string[],
 *   emptyText?: string,
 *   expanded?: boolean,
 *   onToggle?: (expanded: boolean) => void,
 * }} opts - chips: show these values as compact chips instead of the summary
 * @returns {{ refresh: () => void }}
 */
export function mountPropertyRow(rowHost, body, opts) {
  rowCount += 1;
  const bodyId = body.id || `prop-row-body-${rowCount}`;
  body.id = bodyId;
  body.classList.add('prop-row-body');

  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = 'prop-row';
  btn.setAttribute('aria-controls', bodyId);
  btn.innerHTML = `${icon(opts.icon, 'prop-row-icon')}
    <span class="prop-row-text">
      <span class="prop-row-label"></span>
      <span class="prop-row-value"></span>
    </span>
    ${icon('expand_more', 'prop-row-chevron')}`;
  const labelEl = /** @type {HTMLElement} */ (btn.querySelector('.prop-row-label'));
  const valueEl = /** @type {HTMLElement} */ (btn.querySelector('.prop-row-value'));
  labelEl.textContent = opts.label;
  rowHost.replaceChildren(btn);

  let expanded = !!opts.expanded;

  function refresh() {
    const value = opts.summarize().trim();
    const chips = opts.chips?.() || [];
    valueEl.replaceChildren();
    if (chips.length) {
      for (const chip of chips) {
        const chipEl = document.createElement('span');
        chipEl.className = 'prop-chip';
        chipEl.textContent = chip;
        valueEl.appendChild(chipEl);
      }
    } else {
      valueEl.textContent = value || opts.emptyText || 'None';
    }
    valueEl.classList.toggle('is-empty', !value && !chips.length);
    // Open, the fields below show the value; the row keeps only its name.
    valueEl.hidden = expanded;
    btn.setAttribute('aria-label', value ? `${opts.label}: ${value}` : opts.label);
    btn.setAttribute('aria-expanded', String(expanded));
    body.hidden = !expanded;
  }

  btn.addEventListener('click', function toggleBody() {
    // Keep the tapped row where it was on screen: collapsing a long body near
    // the end of the form would otherwise let the sheet jump.
    const scroller = btn.closest('.modal-sheet');
    const before = btn.getBoundingClientRect().top;
    expanded = !expanded;
    refresh();
    opts.onToggle?.(expanded);
    if (scroller) scroller.scrollTop += btn.getBoundingClientRect().top - before;
  });
  refresh();
  return { refresh };
}

/**
 * A property row that changes its value in one step — a tap opens `onOpen`
 * (a choice sheet) instead of fields under the row. Same look as
 * mountPropertyRow: the name over the value, "None" when unset.
 * @param {HTMLElement} rowHost - empty element that receives the row button
 * @param {{ icon: string, label: string, summarize: () => string, onOpen: () => void }} opts
 * @returns {{ refresh: () => void }}
 */
export function mountPickerRow(rowHost, opts) {
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = 'prop-row';
  btn.setAttribute('aria-haspopup', 'dialog');
  btn.innerHTML = `${icon(opts.icon, 'prop-row-icon')}
    <span class="prop-row-text">
      <span class="prop-row-label"></span>
      <span class="prop-row-value"></span>
    </span>
    ${icon('expand_more', 'prop-row-chevron')}`;
  const valueEl = /** @type {HTMLElement} */ (btn.querySelector('.prop-row-value'));
  btn.querySelector('.prop-row-label').textContent = opts.label;
  rowHost.replaceChildren(btn);

  function refresh() {
    const value = opts.summarize().trim();
    valueEl.textContent = value || 'None';
    valueEl.classList.toggle('is-empty', !value);
    btn.setAttribute('aria-label', `${opts.label}: ${value || 'None'}`);
  }
  btn.addEventListener('click', opts.onOpen);
  refresh();
  return { refresh };
}

/**
 * The visible text of a select's chosen option, or '' when nothing is chosen.
 * @param {HTMLSelectElement | null} select
 */
export function selectedLabel(select) {
  if (!select || select.selectedIndex < 0) return '';
  return select.options[select.selectedIndex].textContent.trim();
}
