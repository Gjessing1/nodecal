// The text Nodecal hands Termate for "Ask Claude": times in the configured zone, all-day events
// read as UTC dates (never shifted by the browser's offset).
const test = require('node:test');
const assert = require('node:assert');
const path = require('node:path');
const { pathToFileURL } = require('node:url');

const MODULE_URL = pathToFileURL(
  path.join(__dirname, '..', 'client', 'app', 'termateContext.js'),
).href;

const OSLO = { timezone: 'Europe/Oslo', timeFormat: /** @type {'24h'} */ ('24h') };

test('a timed event, in the configured zone, with its details', async () => {
  const { eventContext } = await import(MODULE_URL);
  const context = eventContext(
    {
      title: ' Stand-up ',
      start: '2026-12-07T08:00:00Z',
      end: '2026-12-07T08:30:00Z',
      location: 'Room 4',
      description: 'Agenda:\n1. Roadmap',
      rrule: 'FREQ=WEEKLY',
    },
    'Work',
    OSLO,
  );
  assert.strictEqual(context.kind, 'event');
  assert.strictEqual(context.title, 'Stand-up');
  assert.match(context.body, /When: Mon, 7 Dec 2026, 09:00–09:30 \(Europe\/Oslo\)/);
  assert.match(context.body, /Calendar: Work/);
  assert.match(context.body, /Location: Room 4/);
  assert.match(context.body, /Repeats: FREQ=WEEKLY/);
  assert.match(context.body, /Description:\nAgenda:\n1\. Roadmap$/);
});

test('an all-day event keeps its UTC dates and shows the last day, not the exclusive end', async () => {
  const { eventContext } = await import(MODULE_URL);
  const one = eventContext(
    { title: 'Holiday', allDay: true, start: '2026-12-24T00:00:00Z', end: '2026-12-25T00:00:00Z' },
    '',
    { timezone: 'America/Los_Angeles', timeFormat: '24h' },
  );
  assert.match(one.body, /When: Thu, 24 Dec 2026, all day/);
  const three = eventContext(
    { title: 'Trip', allDay: true, start: '2026-12-24T00:00:00Z', end: '2026-12-27T00:00:00Z' },
    '',
    OSLO,
  );
  assert.match(three.body, /When: Thu, 24 Dec 2026 – Sat, 26 Dec 2026, all day/);
  assert.doesNotMatch(three.body, /Calendar:/);
});

test('a day lists its events and open tasks', async () => {
  const { dayContext } = await import(MODULE_URL);
  const context = dayContext(
    'Monday 7 December 2026',
    [
      {
        title: 'Holiday',
        allDay: true,
        start: '2026-12-07T00:00:00Z',
        end: '2026-12-08T00:00:00Z',
        calendarId: 'p',
      },
      {
        title: 'Stand-up',
        start: '2026-12-07T08:00:00Z',
        end: '2026-12-07T08:30:00Z',
        calendarId: 'w',
        location: 'Room 4',
        description: 'x'.repeat(500),
      },
    ],
    [{ title: 'Send report' }],
    (id) => ({ p: 'Personal', w: 'Work' })[id] || '',
    OSLO,
  );
  assert.strictEqual(context.kind, 'day');
  assert.strictEqual(context.title, 'Monday 7 December 2026');
  assert.match(context.body, /- All day Holiday \(Personal\)/);
  assert.match(context.body, /- 09:00–09:30 Stand-up \(Work\) @ Room 4/);
  assert.match(context.body, / {2}x{400}…/);
  assert.match(context.body, /Tasks due:\n- \[ \] Send report$/);
});

test('an empty day says so', async () => {
  const { dayContext } = await import(MODULE_URL);
  const context = dayContext('Sunday 6 December 2026', [], [], () => '', OSLO);
  assert.match(context.body, /No events\./);
  assert.doesNotMatch(context.body, /Tasks due/);
});

test('a new event can be shared before it has a title or has been saved', async () => {
  const { eventContext } = await import(MODULE_URL);
  const context = eventContext(
    { title: '', start: '2026-12-07T08:00:00Z', end: '2026-12-07T08:30:00Z' },
    'Work',
    OSLO,
    { draft: true },
  );
  assert.equal(context.title, 'Untitled event');
  assert.match(context.body, /being created and has not been saved yet/);
});

test('a saved event carries the ids the session needs to change it over the API', async () => {
  const { eventContext } = await import(MODULE_URL);
  const single = eventContext(
    {
      id: 'evt-1',
      calendarId: 'https://dav.example/cal/work/',
      title: 'Dentist',
      start: '2026-12-07T08:00:00Z',
      end: '2026-12-07T09:00:00Z',
    },
    'Work',
    OSLO,
  );
  assert.match(
    single.body,
    /\n\nNodecal API reference:\n- Event id: evt-1\n- Calendar id: https:\/\/dav\.example\/cal\/work\/$/,
  );

  const occurrence = eventContext(
    {
      id: 'evt-2_20261207',
      uid: 'series@example',
      recurring: true,
      occurrenceDate: '2026-12-07',
      title: 'Stand-up',
      start: '2026-12-07T08:00:00Z',
      end: '2026-12-07T08:30:00Z',
    },
    'Work',
    OSLO,
  );
  assert.match(occurrence.body, /uid series@example, occurrenceDate 2026-12-07\. Ask whether/);

  const draft = eventContext(
    { title: 'New', start: '2026-12-07T08:00:00Z', end: '2026-12-07T08:30:00Z' },
    'Work',
    OSLO,
    { draft: true },
  );
  assert.doesNotMatch(draft.body, /Nodecal API reference/);
});
