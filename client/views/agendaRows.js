import { state, calendarById } from '../app/state.js';
import { formatTime, localDateStr, getISOWeek } from '../app/utils.js';
import { buildWeather } from '../components/weatherIcon.js';
import { modifiedTag } from './occurrenceMark.js';

// The pieces of one agenda day: its sticky header and its rows. Every row puts
// its times in the same left column, so a run of back-to-back meetings reads
// down one edge instead of being picked out of the middle of each line.

const DAY_MS = 86400000;

function timeColumnClass() {
  if (state.config.timeFormat === '12h') return 'w-agenda-time-12h';
  return 'w-agenda-time';
}

/**
 * The day's title line. Sticky within its own group, so it stays on screen
 * while that day's events scroll under it and is pushed off by the next day.
 * @param {Date} date - local midnight of the day
 * @param {boolean} isToday
 * @returns {HTMLElement}
 */
export function buildDayHeader(date, isToday) {
  const head = document.createElement('div');
  head.className =
    'sticky top-[var(--agenda-sticky-top,0px)] z-[4] flex items-center gap-sm border-t border-border bg-bg px-sm pt-sm pb-xs';

  const title = document.createElement('span');
  title.className = 'min-w-0 flex-1 truncate text-md font-semibold';
  if (isToday) title.classList.add('text-today-text');
  title.textContent = dayTitle(date, isToday);
  head.appendChild(title);

  const showWeek =
    (state.config.showWeekNumbersAgenda ?? state.config.showWeekNumbers) && date.getDay() === 1;
  if (showWeek) {
    const week = document.createElement('span');
    week.className = 'shrink-0 text-xs text-text-muted';
    week.textContent = `W${getISOWeek(date)}`;
    head.appendChild(week);
  }

  const wx = buildWeather(localDateStr(date), state.config.weatherDaysAgenda ?? 1, true);
  if (wx) {
    wx.classList.add('shrink-0', 'text-sm', 'text-text-muted');
    head.appendChild(wx);
  }
  return head;
}

function dayTitle(date, isToday) {
  const long = date.toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' });
  if (isToday) return 'Today · ' + long;
  const tomorrow = new Date(Date.now() + DAY_MS);
  if (date.toDateString() === tomorrow.toDateString()) return 'Tomorrow · ' + long;
  const yesterday = new Date(Date.now() - DAY_MS);
  if (date.toDateString() === yesterday.toDateString()) return 'Yesterday · ' + long;
  return long;
}

/**
 * Start over end for a timed event; "All day" for one with no times on this
 * day. A timed event that started yesterday or runs into tomorrow shows "…" on
 * the side that is not today, rather than a time from another day.
 * @param {any} ev
 * @param {Date} day - local midnight
 * @returns {[string, string]}
 */
function timeLines(ev, day) {
  if (ev.allDay) return ['All day', ''];
  const dayEnd = new Date(day.getTime() + DAY_MS);
  const start = new Date(ev.start);
  const end = new Date(ev.end);
  const startsToday = start >= day;
  const endsToday = end <= dayEnd;
  if (!startsToday && !endsToday) return ['All day', ''];
  const fmt = (d) => formatTime(d, state.config.timeFormat, state.config.timezone);
  let top = '…';
  if (startsToday) top = fmt(start);
  let bottom = '…';
  if (endsToday) bottom = fmt(end);
  return [top, bottom];
}

/**
 * @param {any} ev
 * @param {Date} day - the day this row is listed under
 * @param {(ev: any) => void} onClick
 */
export function buildEventRow(ev, day, onClick) {
  const color = calendarById(ev.calendarId)?.color || '#4a90d9';

  const row = document.createElement('div');
  row.className =
    'event-card flex cursor-pointer items-stretch gap-sm rounded-sm px-sm py-xs [-webkit-tap-highlight-color:transparent] active:bg-surface';
  row.dataset.id = ev.id;

  const [top, bottom] = timeLines(ev, day);
  const times = document.createElement('div');
  times.className = `${timeColumnClass()} shrink-0 text-sm leading-snug tabular-nums`;
  const startEl = document.createElement('div');
  startEl.className = 'font-medium';
  startEl.textContent = top;
  times.appendChild(startEl);
  if (bottom) {
    const endEl = document.createElement('div');
    endEl.className = 'text-text-muted';
    endEl.textContent = bottom;
    times.appendChild(endEl);
  }

  const bar = document.createElement('div');
  bar.className = 'w-agenda-bar shrink-0 rounded-full';
  bar.style.background = color;

  const info = document.createElement('div');
  info.className = 'min-w-0 flex-1';
  const title = document.createElement('div');
  title.className = 'line-clamp-2 leading-snug font-medium';
  title.textContent = ev.title;
  const edited = modifiedTag(ev);
  if (edited) title.append(' ', edited);
  info.appendChild(title);

  // Outlook ;-joins rooms and "Microsoft Teams Meeting" — commas read better.
  const loc = (ev.location || '').replace(/\s*;\s*/g, ', ').trim();
  if (loc) {
    const locEl = document.createElement('div');
    locEl.className = 'truncate text-sm leading-snug text-text-muted';
    locEl.textContent = loc;
    locEl.title = ev.location;
    info.appendChild(locEl);
  }

  row.append(times, bar, info);
  row.addEventListener('click', () => onClick(ev));
  return row;
}

/**
 * A task due that day: its checkbox sits in the time column, so the title lines
 * up with the event titles above it.
 * @param {any} task
 * @param {((task: any) => void) | undefined} onTaskClick
 * @param {((task: any) => void) | undefined} onTaskComplete
 */
export function buildTaskRow(task, onTaskClick, onTaskComplete) {
  const row = document.createElement('div');
  row.className =
    'event-card flex cursor-pointer items-center gap-sm rounded-sm px-sm py-xs [-webkit-tap-highlight-color:transparent] active:bg-surface';

  const slot = document.createElement('div');
  slot.className = `${timeColumnClass()} flex shrink-0 items-center`;
  const check = document.createElement('button');
  check.className = 'task-check' + (task.status === 'COMPLETED' ? ' checked' : '');
  check.setAttribute(
    'aria-label',
    task.status === 'COMPLETED' ? 'Mark incomplete' : 'Complete task',
  );
  if (onTaskComplete) {
    check.addEventListener('click', (e) => {
      e.stopPropagation();
      onTaskComplete(task);
    });
  } else {
    check.disabled = true;
    check.title = 'Unavailable offline';
  }
  slot.appendChild(check);

  // Keeps the title in line with the event titles, which sit past the colour bar.
  const gap = document.createElement('div');
  gap.className = 'w-agenda-bar shrink-0';

  const title = document.createElement('div');
  title.className = 'min-w-0 flex-1 truncate font-medium opacity-85';
  title.textContent = task.title;
  if (onTaskClick) row.addEventListener('click', () => onTaskClick(task));

  row.append(slot, gap, title);
  return row;
}
