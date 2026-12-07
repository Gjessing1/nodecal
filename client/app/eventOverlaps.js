import { state } from './state.js';

// Names the events a timed event shares time with, for the conflict dot's
// tooltip and the editor's note. The time grid's own lane layout decides
// whether a block is in conflict; this only answers "with what".

const LISTED_NAMES = 2;

/** @param {any} ev @returns {{ start: number, end: number }} */
function eventSpan(ev) {
  const start = Date.parse(ev.start);
  // A zero-length event still occupies its instant, as it does on the grid.
  const end = Math.max(Date.parse(ev.end || ev.start), start);
  return { start, end };
}

/** @param {any} a @param {any} b */
function isSameOccurrence(a, b) {
  return a === b || (a.id === b.id && a.start === b.start);
}

/**
 * Visible timed events that overlap ev. Events that only touch at an end and a
 * start do not overlap, matching the grid's lanes.
 * @param {any} ev
 * @returns {any[]}
 */
export function overlappingEvents(ev) {
  if (!ev || ev.allDay || !ev.start) return [];
  const span = eventSpan(ev);
  const found = [];
  for (const other of state.events) {
    if (other.allDay || isSameOccurrence(other, ev)) continue;
    if (state.hiddenCalendars.has(other.calendarId)) continue;
    const otherSpan = eventSpan(other);
    if (otherSpan.start < span.end && otherSpan.end > span.start) found.push(other);
  }
  return found;
}

/**
 * "Overlaps with Standup and Lunch" — a short sentence naming the first few.
 * @param {any[]} events
 * @returns {string}
 */
export function overlapSentence(events) {
  if (events.length === 0) return '';
  const names = [];
  for (const ev of events.slice(0, LISTED_NAMES)) names.push(ev.title || '(No title)');
  const rest = events.length - names.length;
  if (rest > 0) names.push(`${rest} more`);
  let list = names[0];
  if (names.length > 1) list = `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`;
  return `Overlaps with ${list}`;
}
