import { state } from '../app/state.js';
import { trapFocus } from './focusTrap.js';

let overlay, sheet, onToggleCb, releaseTrap;

export function initCalendarDrawer(onToggle) {
  overlay = document.getElementById('cal-drawer-overlay');
  sheet = overlay.querySelector('.calendar-sheet');
  onToggleCb = onToggle;
  sheet.querySelector('.sheet-close').addEventListener('click', closeDrawer);
  overlay.addEventListener('click', (e) => {
    if (e.target === overlay) closeDrawer();
  });
}

export function openDrawer() {
  if (!overlay.classList.contains('hidden')) return;
  renderList();
  sheet.scrollTop = 0;
  overlay.classList.remove('hidden');
  releaseTrap?.();
  releaseTrap = trapFocus(sheet, { watchEl: overlay, label: 'Calendars', onEscape: closeDrawer });
}

export function closeDrawer() {
  overlay.classList.add('hidden');
  releaseTrap?.();
  releaseTrap = null;
}

function renderList() {
  const list = document.getElementById('cal-list');
  list.innerHTML = '';
  for (const cal of state.calendars) {
    const item = document.createElement('label');
    item.className = 'calendar-option cursor-pointer text-body-large';

    const swatch = document.createElement('span');
    swatch.className = 'calendar-swatch';
    swatch.style.background = cal.color;

    const name = document.createElement('span');
    name.className = 'min-w-0 flex-1';
    name.textContent = cal.name;

    const checkbox = document.createElement('input');
    checkbox.type = 'checkbox';
    checkbox.className = 'h-[18px] w-[18px] cursor-pointer accent-accent';
    checkbox.checked = !state.hiddenCalendars.has(cal.id);
    checkbox.addEventListener('change', () => {
      if (checkbox.checked) state.hiddenCalendars.delete(cal.id);
      else state.hiddenCalendars.add(cal.id);
      onToggleCb();
    });

    item.appendChild(swatch);
    item.appendChild(name);
    item.appendChild(checkbox);
    list.appendChild(item);
  }
}
