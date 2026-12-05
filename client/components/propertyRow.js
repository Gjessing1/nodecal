import { icon } from './icons.js';

let rowCount = 0;

/**
 * An optional editor property (reminder, repeat, location, categories) as one
 * icon-led row: the current value shows in the row itself, so the user reads it
 * without opening anything, and a tap reveals the fields in `body` below.
 *
 * The value is read back through `summarize` each time the row collapses, so
 * the editor's fields stay the single source of truth.
 *
 * @param {HTMLElement} rowHost - empty element that receives the row button
 * @param {HTMLElement} body - the fields, already in the DOM after rowHost
 * @param {{
 *   icon: string,
 *   label: string,
 *   summarize: () => string,
 *   expanded?: boolean,
 *   onToggle?: (expanded: boolean) => void,
 * }} opts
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
    <span class="prop-row-text"></span>
    ${icon('expand_more', 'prop-row-chevron')}`;
  const text = /** @type {HTMLElement} */ (btn.querySelector('.prop-row-text'));
  rowHost.replaceChildren(btn);

  let expanded = !!opts.expanded;

  function refresh() {
    const value = expanded ? '' : opts.summarize().trim();
    text.textContent = value || opts.label;
    text.classList.toggle('has-value', !!value);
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
 * The visible text of a select's chosen option, or '' when nothing is chosen.
 * @param {HTMLSelectElement | null} select
 */
export function selectedLabel(select) {
  if (!select || select.selectedIndex < 0) return '';
  return select.options[select.selectedIndex].textContent.trim();
}
