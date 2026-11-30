import { state } from '../app/state.js';
import { showMonthYearPicker } from '../components/datePicker.js';
import { todayLabel, todayStr } from '../app/dayWindow.js';
import { NAV_TITLE_CLASSES, createNavArrow, createNavBar, createTodayButton } from './viewNav.js';

// The month view's header: the month being shown with its arrows and Today
// button, and the weekday labels under it. Moving between months lives here too
// — the arrows, the picker and the grid's swipe all go through goToMonth.

export function goToMonth(year, month, rerender) {
  state.selectedDate = new Date(year, month, 1);
  rerender();
}

export function buildNavBar(year, month, rerender) {
  const nav = createNavBar();
  nav.classList.add('month-nav');

  const prev = createNavArrow('left', 'Previous month');
  prev.addEventListener('click', () => goToMonth(year, month - 1, rerender));

  const title = document.createElement('button');
  title.type = 'button';
  title.className = `${NAV_TITLE_CLASSES} min-h-touch`;
  title.setAttribute('aria-haspopup', 'dialog');
  title.textContent = new Date(year, month, 1).toLocaleDateString('en-US', {
    month: 'long',
    year: 'numeric',
  });
  title.addEventListener('click', () => {
    showMonthYearPicker(year, month, (y, m) => goToMonth(y, m, rerender));
  });

  // Which month "today" falls in is the configured zone's answer, not the
  // browser's — they are different months for a few hours around a month
  // boundary, and the grid already marks today with todayStr(tz).
  const tz = state.config.timezone;
  const todayBtn = createTodayButton(
    todayStr(tz).slice(0, 7) === `${year}-${String(month + 1).padStart(2, '0')}`,
  );
  todayBtn.addEventListener('click', () => {
    state.selectedDate = todayLabel(tz);
    rerender();
  });

  const next = createNavArrow('right', 'Next month');
  next.addEventListener('click', () => goToMonth(year, month + 1, rerender));

  nav.append(prev, title, todayBtn, next);
  return nav;
}

export function buildWeekDayHeader(dayCount, showWN) {
  const row = document.createElement('div');
  row.className =
    'month-weekdays border-b border-border bg-surface' + (showWN ? ' with-weeknum' : '');
  row.style.setProperty('--month-day-count', String(dayCount));
  if (showWN) {
    const wn = document.createElement('div');
    wn.className = 'py-xs text-center text-2xs font-semibold tracking-caps text-accent uppercase';
    wn.textContent = 'W';
    row.appendChild(wn);
  }
  for (const d of ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].slice(0, dayCount)) {
    const cell = document.createElement('div');
    cell.className =
      'py-xs text-center text-xs font-semibold tracking-caps text-text-muted uppercase';
    cell.textContent = d;
    row.appendChild(cell);
  }
  return row;
}
