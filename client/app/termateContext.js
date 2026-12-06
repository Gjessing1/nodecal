import { formatTime, getTimezone } from './utils.js';

// What Nodecal hands Termate when the user asks Claude about an event or a day: plain text an
// agent can read. Termate stores it as a file marked as data, not instructions, so an invite's
// description can't steer the session on its own.

const MAX_DAY_DESCRIPTION = 400;

/**
 * @typedef {{ kind: string, title: string, body: string }} TermateContext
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
 * @param {any} event
 */
function allDayRange(event) {
  const first = new Date(event.start.slice(0, 10) + 'T00:00:00Z');
  const end = new Date(event.end.slice(0, 10) + 'T00:00:00Z');
  const last = new Date(end.getTime() - 86400000);
  if (last <= first) return `${longDate(first, 'UTC')}, all day`;
  return `${longDate(first, 'UTC')} – ${longDate(last, 'UTC')}, all day`;
}

/**
 * @param {any} event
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
 * @param {any} event
 * @param {TimeOpts} opts
 */
function eventWhen(event, opts) {
  if (event.allDay) return allDayRange(event);
  return timedRange(event, opts);
}

/**
 * @param {any} event
 * @param {string} calendarName
 * @param {TimeOpts} opts
 * @returns {TermateContext}
 */
export function eventContext(event, calendarName, opts) {
  const title = (event.title || '').trim() || 'Untitled event';
  const lines = [`Calendar event: ${title}`, `When: ${eventWhen(event, opts)}`];
  if (calendarName) lines.push(`Calendar: ${calendarName}`);
  if (event.location) lines.push(`Location: ${event.location}`);
  if (event.url) lines.push(`URL: ${event.url}`);
  if (event.rrule) lines.push(`Repeats: ${event.rrule}`);
  if (Array.isArray(event.categories) && event.categories.length) {
    lines.push(`Categories: ${event.categories.join(', ')}`);
  }
  if (event.description) lines.push('', 'Description:', event.description);
  return { kind: 'event', title, body: lines.join('\n') };
}

/**
 * @param {any} event
 * @param {(id: string) => string} calendarName
 * @param {TimeOpts} opts
 */
function dayEventLine(event, calendarName, opts) {
  let when = 'All day';
  if (!event.allDay) {
    const from = formatTime(new Date(event.start), opts.timeFormat, opts.timezone);
    const to = formatTime(new Date(event.end), opts.timeFormat, opts.timezone);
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
 * @param {any[]} events - already filtered to the day and sorted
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
