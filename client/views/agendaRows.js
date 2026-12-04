import { state, calendarById } from '../app/state.js';
import { formatTime, localDateStr, getISOWeek } from '../app/utils.js';
import { buildWeather } from '../components/weatherIcon.js';
import { modifiedTag } from './occurrenceMark.js';
import { icon } from '../components/icons.js';
import { splitCancelledTitle } from '../app/eventUtils.js';

// The pieces of one agenda day: its sticky header and its rows. Every row puts
// its times in the same left column, so a run of back-to-back meetings reads
// down one edge instead of being picked out of the middle of each line.

function timeColumnClass() {
  if (state.config.timeFormat === '12h') return 'w-agenda-time-12h';
  return 'w-agenda-time';
}

/**
 * The day's title line. Sticky within its own group, so it stays on screen
 * while that day's events scroll under it and is pushed off by the next day.
 * @param {Date} date - local midnight of the day
 * @param {number} dayOffset - days relative to today in the configured zone
 * @param {boolean} [isEmpty] - no events or tasks are shown under it
 * @returns {HTMLElement}
 */
export function buildDayHeader(date, dayOffset, isEmpty = false) {
  const head = document.createElement('div');
  head.className =
    'agenda-day-head sticky top-[var(--agenda-sticky-top,0px)] z-[4] flex items-center gap-sm border-t border-border bg-bg px-sm pt-xs pb-2xs';

  const title = document.createElement('span');
  title.className = 'min-w-0 flex-1 truncate text-agenda-day';
  // Today follows the profile accent, like today in Week and Month.
  if (dayOffset === 0) title.classList.add('text-primary-action');
  // A day with nothing on it steps back so the busy days stand out.
  else if (isEmpty) title.classList.add('text-text-secondary');
  title.textContent = dayTitle(date, dayOffset);
  head.appendChild(title);

  const showWeek =
    (state.config.showWeekNumbersAgenda ?? state.config.showWeekNumbers) && date.getDay() === 1;
  if (showWeek) {
    const week = document.createElement('span');
    week.className = 'shrink-0 text-label-medium text-text-muted';
    week.textContent = `W${getISOWeek(date)}`;
    head.appendChild(week);
  }

  const wx = buildWeather(localDateStr(date), state.config.weatherDaysAgenda ?? 1, true);
  if (wx) {
    wx.classList.add('shrink-0', 'text-label-medium', 'text-text-muted');
    head.appendChild(wx);
  }
  return head;
}

function dayTitle(date, dayOffset) {
  const long = date.toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' });
  if (dayOffset === 0) return 'Today · ' + long;
  if (dayOffset === 1) return 'Tomorrow · ' + long;
  if (dayOffset === -1) return 'Yesterday · ' + long;
  return long;
}

/**
 * Start over end for a timed event; "All day" for one with no times on this
 * day. A timed event that started yesterday or runs into tomorrow shows "…" on
 * the side that is not today, rather than a time from another day.
 * @param {any} ev
 * @param {{start: Date, end: Date}} window - the displayed day's real bounds
 * @returns {[string, string]}
 */
function timeLines(ev, window) {
  if (ev.allDay) return ['All day', ''];
  const start = new Date(ev.start);
  const end = new Date(ev.end);
  const startsToday = start >= window.start;
  const endsToday = end <= window.end;
  if (!startsToday && !endsToday) return ['All day', ''];
  const fmt = (d) => formatTime(d, state.config.timeFormat, state.config.timezone);
  let top = '…';
  if (startsToday) top = fmt(start);
  let bottom = '…';
  if (endsToday) bottom = fmt(end);
  return [top, bottom];
}

function buildTimeLine(time, classes) {
  const line = document.createElement('span');
  line.className = `block leading-tight whitespace-nowrap ${classes}`;
  const clock = time.match(/^(.+?)\s+([AP]M)$/);
  if (!clock) {
    line.textContent = time;
    return line;
  }
  // Keep the meridiem on the line without widening every 12-hour time column.
  const period = document.createElement('span');
  period.className = 'text-3xs';
  period.textContent = `\u2009${clock[2]}`;
  line.append(clock[1], period);
  return line;
}

/**
 * @param {any} ev
 * @param {{start: Date, end: Date}} window
 * @param {(ev: any) => void} onClick
 */
export function buildEventRow(ev, window, onClick) {
  const color = calendarById(ev.calendarId)?.color || '#4a90d9';

  const row = document.createElement('button');
  row.type = 'button';
  row.className =
    'event-card ripple-target relative flex w-full items-center gap-sm overflow-hidden rounded-sm px-sm py-2xs text-left hover:bg-surface-low';
  row.dataset.id = ev.id;

  const [top, bottom] = timeLines(ev, window);
  const times = document.createElement('span');
  times.className = `${timeColumnClass()} shrink-0`;
  if (bottom) {
    row.classList.add('min-h-agenda-row');
    times.appendChild(buildTimeLine(top, 'text-label-large'));
    times.appendChild(buildTimeLine(bottom, 'text-caption text-text-secondary'));
  } else {
    // "All day" is a label, not a time to scan for: lighter than the start
    // times so those stay what the eye runs down. A one-line row sits lower.
    row.classList.add('min-h-agenda-row-allday');
    times.appendChild(buildTimeLine(top, 'text-body-medium text-text-secondary'));
  }

  const bar = document.createElement('span');
  bar.className = 'my-xs w-agenda-bar shrink-0 self-stretch rounded-full';
  bar.style.background = color;

  const info = document.createElement('span');
  info.className = 'min-w-0 flex-1';
  const title = document.createElement('span');
  title.className = 'line-clamp-2 text-agenda-title';
  const shown = splitCancelledTitle(ev.title);
  title.textContent = shown.title;
  if (shown.cancelled) {
    row.classList.add('event-cancelled');
    title.classList.add('is-cancelled-title');
  }
  const edited = modifiedTag(ev);
  if (edited) title.append(' ', edited);
  info.appendChild(title);

  // Outlook ;-joins rooms and "Microsoft Teams Meeting" — commas read better.
  const loc = (ev.location || '').replace(/\s*;\s*/g, ', ').trim();
  if (loc) {
    const locEl = document.createElement('span');
    locEl.className = 'block truncate text-agenda-meta text-text-secondary';
    locEl.textContent = loc;
    locEl.title = ev.location;
    info.appendChild(locEl);
  } else {
    // A one-line row on desktop: no blank second line under the title.
    row.classList.add('rail:min-h-agenda-compact');
  }

  row.append(times, bar, info);
  row.addEventListener('click', () => onClick(ev));
  return row;
}

/** @param {{start: Date, end: Date, minutes: number}} gap
 * @param {((start: Date, end: Date) => void) | undefined} onClick */
export function buildFreeTimeRow({ start, end, minutes }, onClick) {
  const row = document.createElement(onClick ? 'button' : 'div');
  row.className = 'agenda-gap text-label-medium';
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  const duration = hours ? `${hours} h${rest ? ` ${rest} min` : ''}` : `${rest} min`;
  row.textContent = `${duration} free`;
  if (onClick) {
    const fmt = (instant) => formatTime(instant, state.config.timeFormat, state.config.timezone);
    row.setAttribute(
      'aria-label',
      `${row.textContent}, ${fmt(start)} to ${fmt(end)}. Create event`,
    );
    row.insertAdjacentHTML('beforeend', icon('add', 'symbol-small'));
    row.addEventListener('click', () => onClick(start, end));
  }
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
  // Muted on a phone, where it sets tasks apart from events; on desktop that
  // read as disabled, so tasks take the event title's size and colour.
  title.className =
    'min-w-0 flex-1 truncate text-body-large text-text-muted rail:text-agenda-title rail:tracking-normal rail:text-text';
  title.textContent = task.title;
  if (onTaskClick) row.addEventListener('click', () => onTaskClick(task));

  row.append(slot, gap, title);
  return row;
}
