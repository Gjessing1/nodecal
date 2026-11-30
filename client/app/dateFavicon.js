import { todayStr } from './dayWindow.js';

// The tab icon shows today's date in the configured timezone, like the Android
// launcher icon. The 31 icons are static files from scripts/generate-android-date-icons.mjs.

// A minute is the cheapest check that still catches midnight, a laptop waking up
// the next day, and the configured timezone arriving after the first paint.
const CHECK_INTERVAL_MS = 60 * 1000;

/**
 * @param {string} dateStr - 'YYYY-MM-DD'
 * @returns {string}
 */
export function faviconHrefForDate(dateStr) {
  return `/icons/day/${dateStr.slice(8, 10)}.svg`;
}

/**
 * @param {() => string} getTimezone - the configured IANA timezone
 */
export function initDateFavicon(getTimezone) {
  const link = document.querySelector('link[rel="icon"]');
  if (!link) return;

  function update() {
    const href = faviconHrefForDate(todayStr(getTimezone()));
    if (link.getAttribute('href') !== href) link.setAttribute('href', href);
  }

  update();
  setInterval(update, CHECK_INTERVAL_MS);
  document.addEventListener('visibilitychange', function onVisible() {
    if (document.visibilityState === 'visible') update();
  });
}
