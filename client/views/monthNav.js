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

const WEEKDAY_ROW_CLASSES = 'border-b border-border bg-surface';

export function buildWeekDayHeader() {
  const showWN = state.config.showWeekNumbersMonth ?? state.config.showWeekNumbers;
  const row = document.createElement('div');
  // The columns must match .month-grid's, so the labels sit over their days.
  if (showWN) {
    row.className = 'grid grid-cols-[var(--spacing-weeknum)_repeat(7,1fr)] ' + WEEKDAY_ROW_CLASSES;
  } else {
    row.className = 'grid grid-cols-7 ' + WEEKDAY_ROW_CLASSES;
  }
  if (showWN) {
    const wn = document.createElement('div');
    wn.className = 'py-xs text-center text-2xs font-semibold tracking-caps text-accent uppercase';
    wn.textContent = 'W';
    row.appendChild(wn);
  }
  for (const d of ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']) {
    const cell = document.createElement('div');
    cell.className =
      'py-xs text-center text-xs font-semibold tracking-caps text-text-muted uppercase';
    cell.textContent = d;
    row.appendChild(cell);
  }
  return row;
}
