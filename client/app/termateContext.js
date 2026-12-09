import { formatTime, getTimezone } from './utils.js';

// Termate stores calendar context as an untrusted text file for the user to attach to a prompt.

const MAX_DAY_DESCRIPTION = 400;

/**
 * @typedef {{ kind: string, title: string, body: string, label?: string }} TermateContext
 * @typedef {{ timezone: string, timeFormat: '24h'|'12h' }} TimeOpts
 */

/**
 * The time settings out of Nodecal's loosely typed config.
 * @param {Record<string, any>} config
 * @returns {TimeOpts}
 */
export function timeOpts(config) {
  return { timezone: getTimezone(config), timeFormat: config.timeFormat === '12h' ? '12h' : '24h' };
}

/**
 * @param {Date} date
 * @param {string} timeZone
 */
function longDate(date, timeZone) {
  return date.toLocaleDateString('en-GB', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone,
  });
}

/**
 * All-day events are UTC midnights with an exclusive end, so both days are read as UTC dates.
 * @param {{ start: string, end: string }} event
 */
function allDayRange(event) {
  const first = new Date(event.start.slice(0, 10) + 'T00:00:00Z');
  const end = new Date(event.end.slice(0, 10) + 'T00:00:00Z');
  const last = new Date(end.getTime() - 86400000);
  if (last <= first) return `${longDate(first, 'UTC')}, all day`;
  return `${longDate(first, 'UTC')} – ${longDate(last, 'UTC')}, all day`;
}

/**
 * @param {{ start: string, end: string }} event
 * @param {TimeOpts} opts
 */
function timedRange(event, opts) {
  const start = new Date(event.start);
  const end = new Date(event.end);
  const from = formatTime(start, opts.timeFormat, opts.timezone);
  const to = formatTime(end, opts.timeFormat, opts.timezone);
  const startDay = longDate(start, opts.timezone);
  const endDay = longDate(end, opts.timezone);
  if (startDay === endDay) return `${startDay}, ${from}–${to} (${opts.timezone})`;
  return `${startDay} ${from} – ${endDay} ${to} (${opts.timezone})`;
}

/**
 * @param {{ start: string, end: string, allDay?: boolean }} event
 * @param {TimeOpts} opts
 */
function eventWhen(event, opts) {
  if (event.allDay) return allDayRange(event);
  return timedRange(event, opts);
}

/**
 * @param {Omit<import('./state.js').CalEvent, 'id' | 'calendarId' | 'rrule'> & { id?: string, calendarId?: string, rrule?: string | null }} event
 * @param {string} calendarName
 * @param {TimeOpts} opts
 * @param {{ draft?: boolean }} [options]
 * @returns {TermateContext}
 */
export function eventContext(event, calendarName, opts, { draft = false } = {}) {
  const title = (event.title || '').trim() || 'Untitled event';
  const lines = [`Calendar event: ${title}`];
  if (draft) lines.push('This event is being created and has not been saved yet.');
  lines.push(`When: ${eventWhen(event, opts)}`);
  if (calendarName) lines.push(`Calendar: ${calendarName}`);
  if (event.location) lines.push(`Location: ${event.location}`);
  if (event.url) lines.push(`URL: ${event.url}`);
  if (event.rrule) lines.push(`Repeats: ${event.rrule}`);
  if (Array.isArray(event.categories) && event.categories.length) {
    lines.push(`Categories: ${event.categories.join(', ')}`);
  }
  if (event.description) lines.push('', 'Description:', event.description);
  lines.push(...eventApiLines(event));
  return { kind: 'event', title, body: lines.join('\n') };
}

/**
 * The ids a session's `nodecal` skill needs to change exactly this event over the API,
 * so it doesn't have to find it again by title and time (and pick the wrong occurrence).
 * A draft has no id yet: the session would create it instead.
 * @param {{ id?: string, uid?: string, calendarId?: string, recurring?: boolean, occurrenceDate?: string }} event
 * @returns {string[]}
 */
function eventApiLines(event) {
  if (!event.id) return [];
  const lines = ['', 'Nodecal API reference:', `- Event id: ${event.id}`];
  if (event.calendarId) lines.push(`- Calendar id: ${event.calendarId}`);
  if (event.recurring && event.uid && event.occurrenceDate) {
    lines.push(
      `- One occurrence of a recurring series: uid ${event.uid}, occurrenceDate ${event.occurrenceDate}. Ask whether a change is for this occurrence, this and following, or the whole series.`,
    );
  }
  return lines;
}

/**
 * @param {import('./state.js').CalEvent} event
 * @param {(id: string) => string} calendarName
 * @param {TimeOpts} opts
 * @param {{ start: Date, end: Date }} [window] - clip overnight events to the listed day
 */
export function dayEventLine(event, calendarName, opts, window) {
  let when = 'All day';
  if (!event.allDay) {
    const start = new Date(event.start);
    const end = new Date(event.end);
    const from = formatTime(
      window && start < window.start ? window.start : start,
      opts.timeFormat,
      opts.timezone,
    );
    const to =
      window && end >= window.end ? 'midnight' : formatTime(end, opts.timeFormat, opts.timezone);
    when = `${from}–${to}`;
  }
  let line = `- ${when} ${(event.title || '').trim() || 'Untitled event'}`;
  const calendar = calendarName(event.calendarId);
  if (calendar) line += ` (${calendar})`;
  if (event.location) line += ` @ ${event.location}`;
  const lines = [line];
  if (event.description) {
    let text = event.description.trim().replace(/\s+/g, ' ');
    if (text.length > MAX_DAY_DESCRIPTION) text = text.slice(0, MAX_DAY_DESCRIPTION) + '…';
    lines.push(`  ${text}`);
  }
  return lines.join('\n');
}

/**
 * @param {string} dayLabel - e.g. 'Monday 7 December 2026'
 * @param {import('./state.js').CalEvent[]} events - already filtered to the day and sorted
 * @param {any[]} tasks - open tasks due that day
 * @param {(id: string) => string} calendarName
 * @param {TimeOpts} opts
 * @returns {TermateContext}
 */
export function dayContext(dayLabel, events, tasks, calendarName, opts) {
  const lines = [`Calendar day: ${dayLabel} (${opts.timezone})`, ''];
  if (events.length) {
    lines.push('Events:');
    for (const event of events) lines.push(dayEventLine(event, calendarName, opts));
  } else {
    lines.push('No events.');
  }
  if (tasks.length) {
    lines.push('', 'Tasks due:');
    for (const task of tasks) lines.push(`- [ ] ${task.title}`);
  }
  return { kind: 'day', title: dayLabel, body: lines.join('\n') };
}
