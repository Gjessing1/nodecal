import {
  rememberEventCalendar,
  resolveEventCalendar,
  targetCalendars,
} from '../app/profileTargets.js';
import { keepInputFocus } from './keepFocusMenu.js';

const TARGET_CHIP_CLASSES =
  'rounded-lg border border-border px-chip-x py-xs text-sm text-text-muted transition-colors duration-100 aria-pressed:border-primary-action/50 aria-pressed:bg-nav-indicator aria-pressed:text-primary-action';

// "To:" chip row above the calendar quick-add input, mirroring the tasks
// quick-add source row. It only appears when the active profile shows more than
// one writable calendar — in practice the Combined profile, where "which
// calendar does this go in?" has no obvious answer. Picking a chip makes it the
// profile's default, so the next event lands there without picking again.

export function renderQuickAddTarget() {
  const row = document.getElementById('cal-quickadd-target');
  if (!row) return;
  const cals = targetCalendars();
  row.innerHTML = '';
  if (cals.length < 2) {
    row.hidden = true;
    return;
  }
  row.hidden = false;

  const label = document.createElement('span');
  label.className = 'shrink-0 text-sm text-text-muted';
  label.textContent = 'To:';
  row.appendChild(label);

  const current = resolveEventCalendar();
  for (const cal of cals) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = TARGET_CHIP_CLASSES;
    btn.setAttribute('aria-pressed', String(cal.id === current));
    btn.textContent = cal.name;
    // Keep focus (and the keyboard) in the input, and flip the pressed state in
    // place: rebuilding the row would drop the tapped chip and reflow the bar.
    btn.addEventListener('mousedown', keepInputFocus);
    btn.addEventListener('click', function chooseTarget() {
      rememberEventCalendar(cal.id);
      for (const chip of row.querySelectorAll('button')) {
        chip.setAttribute('aria-pressed', String(chip === btn));
      }
    });
    row.appendChild(btn);
  }
}
