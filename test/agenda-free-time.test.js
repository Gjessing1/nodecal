const { test } = require('node:test');
const assert = require('node:assert/strict');

function meeting(start, end) {
  return { start: `2026-09-28T${start}Z`, end: `2026-09-28T${end}Z` };
}

test('agenda shows a gap of exactly 30 minutes after the last overlapping event ends', async () => {
  const { freeTimeBeforeEvents } = await import('../client/views/agendaFreeTime.js');
  const next = meeting('10:30:00', '11:00:00');
  const gaps = freeTimeBeforeEvents([
    meeting('08:00:00', '10:00:00'),
    meeting('08:30:00', '09:00:00'),
    next,
    meeting('11:29:00', '12:00:00'),
    meeting('12:00:00', '12:30:00'),
  ]);
  assert.equal(gaps.size, 1);
  assert.deepEqual(gaps.get(Date.parse(next.start)), {
    start: new Date('2026-09-28T10:00:00Z'),
    end: new Date(next.start),
    minutes: 30,
  });
});

test('agenda rounds a bookable gap inward to whole minutes', async () => {
  const { freeTimeBeforeEvents } = await import('../client/views/agendaFreeTime.js');
  const next = meeting('09:31:59', '10:00:00');
  const gaps = freeTimeBeforeEvents([meeting('08:00:00', '09:00:01'), next]);
  assert.deepEqual(gaps.get(Date.parse(next.start)), {
    start: new Date('2026-09-28T09:01:00Z'),
    end: new Date('2026-09-28T09:31:00Z'),
    minutes: 30,
  });
});
