const MINUTE_MS = 60000;
const MIN_GAP_MINUTES = 30;

/**
 * Gaps between timed events on the same day, keyed by the start of the next
 * event. Events hidden by a category filter still occupy their time.
 * @param {{start: string, end: string}[]} timed - ordered by start instant
 * @returns {Map<number, {start: Date, end: Date, minutes: number}>}
 */
export function freeTimeBeforeEvents(timed) {
  const gaps = new Map();
  let busyUntil = null;
  for (const event of timed) {
    const start = Date.parse(event.start);
    const end = Date.parse(event.end);
    if (!Number.isFinite(start) || !Number.isFinite(end) || end <= start) continue;
    if (busyUntil !== null) {
      // The editor works in whole minutes. Round inward to keep the slot free.
      const slotStart = Math.ceil(busyUntil / MINUTE_MS) * MINUTE_MS;
      const slotEnd = Math.floor(start / MINUTE_MS) * MINUTE_MS;
      const minutes = (slotEnd - slotStart) / MINUTE_MS;
      if (minutes >= MIN_GAP_MINUTES) {
        gaps.set(start, { start: new Date(slotStart), end: new Date(slotEnd), minutes });
      }
    }
    busyUntil = busyUntil === null ? end : Math.max(busyUntil, end);
  }
  return gaps;
}
