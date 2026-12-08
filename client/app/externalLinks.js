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
 * itself; anything else is searched in maps, which on Android hands off to
 * the installed maps app.
 * @param {string} location
 * @returns {{ href: string, onMap: boolean }} href is '' for an empty location
 */
export function locationTarget(location) {
  const text = location.trim();
  if (!text) return { href: '', onMap: false };
  if (/^[a-z][a-z0-9+.-]*:\/\//i.test(text)) {
    const href = linkHref(text);
    if (href) return { href, onMap: false };
  }
  return {
    href: `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(text)}`,
    onMap: true,
  };
}
