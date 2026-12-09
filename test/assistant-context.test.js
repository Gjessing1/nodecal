const test = require('node:test');
const assert = require('node:assert/strict');

test('calendar context clips overnight events and free slots to the profile hours', async () => {
  const { calendarRangeContext } = await import('../client/app/assistantRangeContext.js');
  const events = [
    {
      id: 'overnight',
      title: 'Overnight',
      start: '2026-12-06T22:00:00Z',
      end: '2026-12-07T08:00:00Z',
      calendarId: 'work',
    },
    {
      id: 'meeting',
      title: 'Meeting',
      start: '2026-12-07T09:00:00Z',
      end: '2026-12-07T10:00:00Z',
      calendarId: 'work',
    },
    {
      id: 'overlap',
      title: 'Overlap',
      start: '2026-12-07T09:30:00Z',
      end: '2026-12-07T10:30:00Z',
      calendarId: 'work',
    },
    {
      id: 'cancelled',
      title: 'Canceled: Check-in',
      start: '2026-12-07T10:30:00Z',
      end: '2026-12-07T11:00:00Z',
      calendarId: 'work',
    },
    {
      id: 'private',
      title: 'Private',
      start: '2026-12-07T08:00:00Z',
      end: '2026-12-07T12:00:00Z',
      calendarId: 'hidden',
    },
    {
      id: 'trip',
      title: 'Trip',
      allDay: true,
      start: '2026-12-08T00:00:00Z',
      end: '2026-12-09T00:00:00Z',
      calendarId: 'work',
    },
  ];
  const context = calendarRangeContext('2026-12-06', '2026-12-09', events, {
    timezone: 'Europe/Oslo',
    timeFormat: '24h',
    now: new Date('2026-12-07T08:22:05Z'),
    hiddenCalendars: new Set(['hidden']),
    calendarName: () => 'Work',
    hours: { start: 8, end: 13 },
  });
  assert.match(
    context.body,
    /Sunday, 6 December 2026\n- 23:00–midnight Overnight \(Work\)\n\nMonday/,
  );
  assert.match(context.body, /Monday, 7 December 2026\n- 00:00–09:00 Overnight/);
  assert.match(context.body, /Free \(30 min or longer\): 09:23–10:00, 11:30–13:00/);
  assert.match(context.body, /Tuesday, 8 December 2026\n- All day Trip \(Work\)\nNo free slots/);
  assert.match(
    context.body,
    /Wednesday, 9 December 2026\nNo events\.\nFree \(30 min or longer\): 08:00–13:00/,
  );
  assert.doesNotMatch(context.body, /Private/);
});

test('free slots use the local day boundary across a daylight-saving change', async () => {
  const { calendarRangeContext } = await import('../client/app/assistantRangeContext.js');
  const context = calendarRangeContext('2026-10-25', '2026-10-25', [], {
    timezone: 'Europe/Oslo',
    timeFormat: '24h',
    now: new Date('2026-10-25T22:14:59Z'),
    hiddenCalendars: new Set(),
    calendarName: () => '',
    hours: { start: 6, end: 24 },
  });
  assert.match(context.body, /Free \(30 min or longer\): 23:15–midnight/);
});

test('task context lists deadlines and completion status for visible task sources', async () => {
  const { taskListContext } = await import('../client/app/assistantTaskContext.js');
  const context = taskListContext(
    [
      { id: '1', title: 'No deadline', priority: 0 },
      { id: '2', title: 'Later', due: '2026-12-10', priority: 1 },
      { id: '3', title: 'Low', due: '2026-12-07', priority: 9 },
      { id: '4', title: 'High', due: '2026-12-07', priority: 3 },
      { id: '5', title: 'Behind', due: '2026-12-06' },
      { id: '6', title: 'Private', source: 'hidden' },
      { id: '7', title: 'Finished', status: 'COMPLETED' },
      { id: '8', title: 'Abandoned', status: 'CANCELLED' },
    ],
    new Set(['hidden']),
    '2026-12-07',
  );
  assert.match(context.body, /Overdue\n- \[ \] Behind/);
  assert.match(
    context.body,
    /Today\n- \[ \] High · Due 2026-12-07 · Priority: High · Status: NEEDS-ACTION\n- \[ \] Low/,
  );
  assert.match(context.body, /Upcoming\n- \[ \] Later/);
  assert.match(context.body, /No due date\n- \[ \] No deadline · Priority: None/);
  assert.match(context.body, /Completed\n- \[x\] Finished.*Status: COMPLETED/);
  assert.match(context.body, /Cancelled\n- \[ \] Abandoned.*Status: CANCELLED/);
  assert.doesNotMatch(context.body, /Private/);
});

test('Agenda shares only upcoming open deadlines within the shared calendar range', async () => {
  const { calendarRangeContext } = await import('../client/app/assistantRangeContext.js');
  const context = calendarRangeContext('2026-12-06', '2026-12-07', [], {
    timezone: 'UTC',
    timeFormat: '24h',
    now: new Date('2026-12-06T08:00:00Z'),
    hiddenCalendars: new Set(['hidden']),
    calendarName: () => '',
    hours: { start: 8, end: 17 },
    view: 'agenda',
    upcomingTasks: [
      { id: '1', title: 'Prepare report', due: '2026-12-07', status: 'IN-PROCESS' },
      { id: '2', title: 'Previous task', due: '2026-12-05' },
      { id: '3', title: 'Private task', due: '2026-12-07', source: 'hidden' },
      { id: '4', title: 'Finished task', due: '2026-12-07', status: 'COMPLETED' },
    ],
  });
  assert.equal(context.label, 'Upcoming events and tasks');
  assert.match(
    context.body,
    /Monday, 7 December 2026\nNo events.\nTasks due:\n- \[ \] Prepare report/,
  );
  assert.doesNotMatch(context.body, /Previous task|Private task|Finished task/);
});

test('individual task context includes the form details and list name', async () => {
  const { taskContext } = await import('../client/app/assistantTaskContext.js');
  const context = taskContext(
    {
      title: 'Update calendar',
      due: '2026-12-07',
      priority: 5,
      status: 'IN-PROCESS',
      important: true,
      categories: ['planning'],
      description: 'Decide which slots to offer.',
    },
    'Work',
  );
  assert.equal(context.title, 'Update calendar');
  assert.equal(context.kind, 'task');
  assert.match(context.body, /Due: 2026-12-07\nPriority: Medium\nStatus: IN-PROCESS\nStarred: Yes/);
  assert.match(
    context.body,
    /List: Work\nCategories: planning\n\nNotes:\nDecide which slots to offer\./,
  );
});

test('a saved task carries its id for the API, a new one does not', async () => {
  const { taskContext } = await import('../client/app/assistantTaskContext.js');
  const saved = taskContext({ id: 'task-9', title: 'Pay rent', status: 'NEEDS-ACTION' }, 'Home');
  assert.match(saved.body, /\n\nNodecal API reference:\n- Task id: task-9$/);
  const fresh = taskContext({ title: 'Pay rent', status: 'NEEDS-ACTION' }, 'Home');
  assert.doesNotMatch(fresh.body, /Nodecal API reference/);
});
