import { state } from '../app/state.js';
import { localDateStr, getISOWeek } from '../app/utils.js';
import { shiftLabel, todayLabel, todayStr } from '../app/dayWindow.js';
import { buildWeather } from '../components/weatherIcon.js';
import { showDayPopup } from './dayPopup.js';
import { NAV_TITLE_CLASSES, createNavArrow, createNavBar, createTodayButton } from './viewNav.js';

export function buildWeekNavigation(firstDay, lastDay, render) {
  const nav = createNavBar();
  nav.classList.add('week-nav');

  const prev = createNavArrow('left', 'Previous week');
  prev.addEventListener('click', function previousWeek() {
    goTo(shiftLabel(firstDay, -7));
  });
  const next = createNavArrow('right', 'Next week');
  next.addEventListener('click', function nextWeek() {
    goTo(shiftLabel(firstDay, 7));
  });

  const date = new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric' });
  const title = document.createElement('span');
  title.className = NAV_TITLE_CLASSES;
  title.textContent = `W${getISOWeek(firstDay)} · ${date.format(firstDay)} – ${date.format(lastDay)}`;

  const tz = state.config.timezone;
  const today = todayStr(tz);
  const thisWeek =
    today >= localDateStr(firstDay) && today <= localDateStr(shiftLabel(firstDay, 6));
  const todayBtn = createTodayButton(thisWeek);
  todayBtn.addEventListener('click', function goToToday() {
    goTo(todayLabel(tz));
  });

  nav.append(prev, title, todayBtn, next);
  return nav;

  function goTo(day) {
    state.selectedDate = day;
    render();
  }
}

export function buildWeekDayHeaders(days, today, callbacks) {
  const row = document.createElement('div');
  row.className = 'week-day-headers flex border-b border-border bg-bg';
  const spacer = document.createElement('div');
  spacer.className = 'week-time-spacer shrink-0';
  row.appendChild(spacer);

  const weekday = new Intl.DateTimeFormat('en-US', { weekday: 'short' });
  const fullDate = new Intl.DateTimeFormat('en-US', { dateStyle: 'full' });
  for (const day of days) {
    const dayStr = localDateStr(day);
    const cell = document.createElement('button');
    cell.type = 'button';
    cell.className = 'week-day-header';
    cell.setAttribute('aria-label', fullDate.format(day));
    if (dayStr === today) cell.setAttribute('aria-current', 'date');
    cell.addEventListener('click', function openDayPopup() {
      showDayPopup(day, dayStr, callbacks);
    });

    // Inline "Mon 30" on a phone; desktop stacks a small weekday over a large
    // date number (week.css).
    const date = document.createElement('span');
    date.className = 'week-day-date';
    const name = document.createElement('span');
    name.className = 'week-day-name';
    name.textContent = weekday.format(day);
    const number = document.createElement('span');
    number.className = 'week-day-num';
    number.textContent = String(day.getDate());
    date.append(name, ' ', number);
    cell.appendChild(date);

    const weather = buildWeather(
      dayStr,
      state.config.weatherDaysWeek ?? state.config.weatherDays ?? 9,
      true,
    );
    if (weather) {
      weather.classList.add('week-day-weather');
      cell.appendChild(weather);
    }
    row.appendChild(cell);
  }
  return row;
}
