// An event's URL and location come from CalDAV, written by any client: a
// javascript: or data: link would run in Nodecal's page when tapped.
const UNSAFE_SCHEMES = new Set(['javascript', 'data', 'vbscript', 'blob', 'file']);

/**
 * The URL as a safe href, or '' when it does not parse or would run in the page.
 * App links (obsidian:, zoommtg:, mailto:) pass through for the OS to open.
 * @param {string} raw
 * @returns {string}
 */
export function linkHref(raw) {
  const text = raw.trim();
  if (!text) return '';
  let url;
  try {
    url = new URL(text);
  } catch {
    return '';
  }
  const scheme = url.protocol.replace(/:$/, '').toLowerCase();
  if (UNSAFE_SCHEMES.has(scheme)) return '';
  return url.href;
}

/**
 * Where a location opens: a meeting link pasted in as the location opens as
 * itself; anything else is a place to look up. The Android app hands a geo:
 * URI to the phone's default maps app (Atlas, Organic Maps, Google Maps);
 * a browser has no such handler everywhere, so it gets a Google Maps search.
 * @param {string} location
 * @param {{ native?: boolean }} [opts] - native: running inside the Android app
 * @returns {{ href: string, onMap: boolean }} href is '' for an empty location
 */
export function locationTarget(location, opts = {}) {
  const text = location.trim();
  if (!text) return { href: '', onMap: false };
  if (/^[a-z][a-z0-9+.-]*:\/\//i.test(text)) {
    const href = linkHref(text);
    if (href) return { href, onMap: false };
  }
  const query = encodeURIComponent(text);
  if (opts.native) return { href: `geo:0,0?q=${query}`, onMap: true };
  return { href: `https://www.google.com/maps/search/?api=1&query=${query}`, onMap: true };
}
