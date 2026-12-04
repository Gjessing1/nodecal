import { icon } from '../components/icons.js';
// The prev / title / Today / next bar at the top of the month, week and day
// views. Each view wires its own navigation; this only builds the pieces so the
// three bars stay identical. On a phone the title sits between the arrows; from
// the rail breakpoint it leads on the left and Today ‹ › group on the right,
// reordered in CSS so every view keeps appending prev, title, Today, next.

/** Applied to the title span; a view that opens a picker on tap adds a cursor. */
export const NAV_TITLE_CLASSES =
  'flex-1 text-center text-view-title rail:order-first rail:pl-sm rail:text-left';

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
    'grid size-touch shrink-0 place-items-center rounded-full text-text-secondary hover:bg-surface';
  btn.type = 'button';
  btn.setAttribute('aria-label', label);
  btn.innerHTML = icon(direction === 'left' ? 'chevron_left' : 'chevron_right');
  return btn;
}

/**
 * Disabled rather than hidden when the view already shows today, so on desktop
 * the bar never shifts. A phone still drops it to give the title the room.
 * @param {boolean} showsToday - true when the view already shows today
 */
export function createTodayButton(showsToday) {
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className =
    'group grid min-h-touch min-w-touch shrink-0 place-items-center rounded-sm disabled:hidden disabled:cursor-default rail:-order-1 rail:disabled:grid';
  const label = document.createElement('span');
  label.className =
    'rounded-sm border border-accent px-sm py-xs text-sm text-accent group-enabled:group-hover:bg-accent-tint group-disabled:border-border group-disabled:text-text-muted';
  label.textContent = 'Today';
  btn.appendChild(label);
  btn.disabled = showsToday;
  return btn;
}
