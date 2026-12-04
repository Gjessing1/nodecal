/**
 * Get all unique category names across events.
 * @param {Array} events - state.events
 * @returns {string[]} sorted
 */
export function getAllEventCategories(events) {
  const cats = new Set();
  for (const ev of events) {
    for (const c of ev.categories || []) cats.add(c);
  }
  return [...cats].sort();
}

// Exchange keeps a cancelled meeting in the attendee's calendar as a normal
// event and only prefixes its title, so this is the one signal the client gets.
const CANCELLED_PREFIX = /^\s*(?:canceled|cancelled)\s*:\s*/i;

/**
 * Split an Exchange-style "Canceled: " prefix off an event title.
 * @param {string} title
 * @returns {{ cancelled: boolean, title: string }}
 */
export function splitCancelledTitle(title) {
  const text = title || '';
  const match = text.match(CANCELLED_PREFIX);
  if (!match) return { cancelled: false, title: text };
  const rest = text.slice(match[0].length);
  // A title that is nothing but the prefix keeps it, rather than going blank.
  if (!rest.trim()) return { cancelled: true, title: text.trim() };
  return { cancelled: true, title: rest };
}
