// The conflict dot's tooltip and the editor note name the events an event
// overlaps. They must agree with the grid's lanes: touching ends, all-day
// events and hidden calendars never count.
const test = require('node:test');
const assert = require('node:assert');
const path = require('node:path');
const { pathToFileURL } = require('node:url');

const stateUrl = pathToFileURL(path.join(__dirname, '..', 'client', 'app', 'state.js')).href;
const overlapsUrl = pathToFileURL(
  path.join(__dirname, '..', 'client', 'app', 'eventOverlaps.js'),
).href;

function ev(id, title, start, end, extra = {}) {
  return { id, title, start, end, calendarId: 'cal', allDay: false, ...extra };
}

async function load(events, hidden = []) {
  const { state } = await import(stateUrl);
  state.events = events;
  state.hiddenCalendars = new Set(hidden);
  return import(overlapsUrl);
}

test('names only events that share time, not ones that touch or are hidden', async () => {
  const meeting = ev('a', 'Meeting', '2026-12-07T09:00:00Z', '2026-12-07T10:00:00Z');
  const events = [
    meeting,
    ev('b', 'Standup', '2026-12-07T09:30:00Z', '2026-12-07T09:45:00Z'),
    ev('c', 'Lunch', '2026-12-07T10:00:00Z', '2026-12-07T11:00:00Z'),
    ev('d', 'Holiday', '2026-12-07T00:00:00Z', '2026-12-08T00:00:00Z', { allDay: true }),
    ev('e', 'Private', '2026-12-07T09:00:00Z', '2026-12-07T09:30:00Z', { calendarId: 'off' }),
  ];
  const { overlappingEvents, overlapSentence } = await load(events, ['off']);
  const found = overlappingEvents({ ...meeting });
  assert.deepStrictEqual(
    found.map((e) => e.id),
    ['b'],
  );
  assert.strictEqual(overlapSentence(found), 'Overlaps with Standup');
});

test('a long list names two and counts the rest', async () => {
  const { overlapSentence } = await load([]);
  const list = [{ title: 'A' }, { title: '' }, { title: 'C' }, { title: 'D' }];
  assert.strictEqual(overlapSentence(list), 'Overlaps with A, (No title) and 2 more');
  assert.strictEqual(overlapSentence(list.slice(0, 2)), 'Overlaps with A and (No title)');
  assert.strictEqual(overlapSentence([]), '');
});
