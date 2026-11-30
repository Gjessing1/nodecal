import { icon } from '../components/icons.js';
// The prev / title / Today / next bar at the top of the month, week and day
// views. Each view wires its own navigation; this only builds the pieces so the
// three bars stay identical.

/** Applied to the title span; a view that opens a picker on tap adds a cursor. */
export const NAV_TITLE_CLASSES = 'flex-1 text-center text-title-medium';

export function createNavBar() {
  const nav = document.createElement('div');
  nav.className =
    'sticky top-0 z-10 flex shrink-0 items-center gap-sm border-b border-border bg-bg px-md py-sm';
  return nav;
}

/** @param {'left'|'right'} direction
 * @param {string} label */
export function createNavArrow(direction, label) {
  const btn = document.createElement('button');
  btn.className =
    'grid size-touch shrink-0 place-items-center rounded-full text-text-muted hover:bg-surface';
  btn.type = 'button';
  btn.setAttribute('aria-label', label);
  btn.innerHTML = icon(direction === 'left' ? 'chevron_left' : 'chevron_right');
  return btn;
}

/** @param {boolean} hidden - true when the view already shows today */
export function createTodayButton(hidden) {
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = 'grid min-h-touch min-w-touch shrink-0 place-items-center rounded-sm';
  const label = document.createElement('span');
  label.className = 'rounded-sm border border-accent px-sm py-xs text-sm text-accent';
  label.textContent = 'Today';
  btn.appendChild(label);
  btn.hidden = hidden;
  return btn;
}
