import { dayWindow, shiftDateStr, timeOnDay } from './dayWindow.js';
import { splitCancelledTitle } from './eventUtils.js';
import { dayEventLine } from './termateContext.js';
import { formatTime, toDateInputValue } from './utils.js';
import { dueTaskLine, isOpenTask } from './assistantTaskContext.js';
import { taskSourceVisible } from './taskUtils.js';

const MINUTE_MS = 60000;
const MIN_FREE_MINUTES = 30;
const VIEW_LABELS = {
  day: 'Selected day',
  week: 'Week and availability',
  month: 'Selected month',
  agenda: 'Upcoming events and tasks',
};
const SHORT_DATE = new Intl.DateTimeFormat('en-GB', {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
  timeZone: 'UTC',
});
const MONTH = new Intl.DateTimeFormat('en-GB', {
  month: 'long',
  year: 'numeric',
  timeZone: 'UTC',
});

/**
 * @typedef {import('./state.js').CalEvent} CalEvent
 * @typedef {import('./termateContext.js').TimeOpts} TimeOpts
 */

/** @param {string} day */
function dayLabel(day) {
  return new Date(`${day}T00:00:00Z`).toLocaleDateString('en-GB', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  });
}

/** @param {string} first @param {string} last @param {keyof typeof VIEW_LABELS} view */
function rangeTitle(first, last, view) {
  const start = new Date(`${first}T00:00:00Z`);
  if (view === 'month') return MONTH.format(start);
  return SHORT_DATE.formatRange(start, new Date(`${last}T00:00:00Z`));
}

/**
 * @param {CalEvent} event
 * @param {string} day
 * @param {{ start: Date, end: Date }} window
 */
function overlapsDay(event, day, window) {
  if (event.allDay) return event.start.slice(0, 10) <= day && event.end.slice(0, 10) > day;
  return new Date(event.start) < window.end && new Date(event.end) > window.start;
}

/**
 * @param {CalEvent[]} events - that day's events, sorted by start
 * @param {number} start
 * @param {number} end
 * @param {TimeOpts} opts
 * @param {Date} midnight
 */
function freeSlotLabels(events, start, end, opts, midnight) {
  const slots = [];
  let busyUntil = start;

  /** @param {number} until */
  function addSlot(until) {
    const from = Math.ceil(busyUntil / MINUTE_MS) * MINUTE_MS;
    const to = Math.floor(until / MINUTE_MS) * MINUTE_MS;
    if (to - from < MIN_FREE_MINUTES * MINUTE_MS) return;
    const startTime = formatTime(new Date(from), opts.timeFormat, opts.timezone);
    const endTime =
      to === midnight.getTime()
        ? 'midnight'
        : formatTime(new Date(to), opts.timeFormat, opts.timezone);
    slots.push(`${startTime}–${endTime}`);
  }

  for (const event of events) {
    if (splitCancelledTitle(event.title).cancelled) continue;
    // Nodecal has no busy/free flag for all-day events. Treat them as occupied.
    if (event.allDay) return [];
    const from = Date.parse(event.start);
    const to = Date.parse(event.end);
    if (to <= busyUntil || to <= from) continue;
    if (from >= end) break;
    addSlot(from);
    busyUntil = to;
  }
  addSlot(end);
  return slots;
}

/**
 * Calendar context for an inclusive range of date labels.
 * @param {string} first
 * @param {string} last
 * @param {CalEvent[]} events
 * @param {{ hiddenCalendars: Set<string>, calendarName: (id: string) => string,
 *   hours: { start: number, end: number }, now?: Date, view?: keyof typeof VIEW_LABELS,
 *   upcomingTasks?: import('./state.js').Task[] } & TimeOpts} options
 * @returns {import('./termateContext.js').TermateContext}
 */
export function calendarRangeContext(first, last, events, options) {
  const {
    calendarName,
    hiddenCalendars,
    hours,
    timezone,
    view,
    upcomingTasks,
    now = new Date(),
  } = options;
  const today = toDateInputValue(now, timezone);
  const range = first === last ? dayLabel(first) : `${dayLabel(first)} – ${dayLabel(last)}`;
  const visible = events
    .filter((event) => !hiddenCalendars.has(event.calendarId))
    .sort(
      (a, b) =>
        Number(!!b.allDay) - Number(!!a.allDay) || Date.parse(a.start) - Date.parse(b.start),
    );
  const lines = [`Calendar: ${range} (${timezone})`];
  const tasks = upcomingTasks?.filter(
    (task) => isOpenTask(task) && taskSourceVisible(task, hiddenCalendars),
  );

  for (let day = first; day <= last; day = shiftDateStr(day, 1)) {
    const window = dayWindow(day, timezone);
    const scheduled = visible.filter((event) => overlapsDay(event, day, window));
    lines.push('', dayLabel(day));
    if (!scheduled.length) lines.push('No events.');
    for (const event of scheduled) lines.push(dayEventLine(event, calendarName, options, window));
    const due = tasks?.filter((task) => task.due === day);
    if (due?.length) {
      lines.push('Tasks due:', ...due.map(dueTaskLine));
    }

    if (day < today) continue;
    const start = timeOnDay(day, hours.start * 60, timezone).getTime();
    const end = hours.end === 24 ? window.end : timeOnDay(day, hours.end * 60, timezone);
    const free = freeSlotLabels(
      scheduled,
      Math.max(start, now.getTime()),
      end.getTime(),
      options,
      window.end,
    );
    lines.push(
      free.length
        ? `Free (30 min or longer): ${free.join(', ')}`
        : 'No free slots of 30 min or longer.',
    );
  }

  return {
    kind: view || (first === last ? 'day' : 'calendar-range'),
    label: view ? VIEW_LABELS[view] : undefined,
    title: view ? rangeTitle(first, last, view) : range,
    body: lines.join('\n'),
  };
}
