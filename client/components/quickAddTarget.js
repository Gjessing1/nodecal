import {
  rememberEventCalendar,
  rememberTaskSource,
  resolveEventCalendar,
  resolveTaskSource,
  targetCalendars,
  targetTaskSources,
} from '../app/profileTargets.js';
import { keepInputFocus } from './keepFocusMenu.js';

const TARGET_CHIP_CLASSES =
  'rounded-lg border border-border px-chip-x py-xs text-sm text-text-muted transition-colors duration-100 aria-pressed:border-primary-action/50 aria-pressed:bg-nav-indicator aria-pressed:text-primary-action';

// "To:" chip row above the calendar quick-add input, for events (calendars) and
// tasks (task lists) alike. It only exists when the active profile offers more
// than one target — in practice the Combined profile, where "work or personal?"
// has no obvious answer — and, like the tasks composer's choices, it only shows
// while the input has focus (CSS). Picking a chip makes it the profile's
// default, so the next item lands there without picking again.

/** @param {'event'|'task'} kind */
function targetsFor(kind) {
  if (kind === 'task') {
    const items = [];
    for (const source of targetTaskSources()) {
      items.push({ id: source.url, name: source.name || source.url });
    }
    return { items, current: resolveTaskSource(), remember: rememberTaskSource };
  }
  const items = [];
  for (const cal of targetCalendars()) {
    items.push({ id: cal.id, name: cal.name });
  }
  return { items, current: resolveEventCalendar(), remember: rememberEventCalendar };
}

/** @param {'event'|'task'} kind */
export function renderQuickAddTarget(kind) {
  const row = document.getElementById('cal-quickadd-target');
  if (!row) return;
  const { items, current, remember } = targetsFor(kind);
  row.innerHTML = '';
  if (items.length < 2) {
    row.hidden = true;
    return;
  }
  row.hidden = false;

  const label = document.createElement('span');
  label.className = 'shrink-0 text-sm text-text-muted';
  label.textContent = 'To:';
  row.appendChild(label);

  for (const item of items) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = TARGET_CHIP_CLASSES;
    btn.setAttribute('aria-pressed', String(item.id === current));
    btn.textContent = item.name;
    // Keep focus (and the keyboard) in the input, and flip the pressed state in
    // place: rebuilding the row would drop the tapped chip and reflow the bar.
    btn.addEventListener('mousedown', keepInputFocus);
    btn.addEventListener('click', function chooseTarget() {
      remember(item.id);
      for (const chip of row.querySelectorAll('button')) {
        chip.setAttribute('aria-pressed', String(chip === btn));
      }
    });
    row.appendChild(btn);
  }
}
