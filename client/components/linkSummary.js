// App links whose scheme alone says what they open.
const APP_SCHEMES = {
  obsidian: 'Obsidian',
  notion: 'Notion',
  zoommtg: 'Zoom',
  zoomus: 'Zoom',
  msteams: 'Teams',
  slack: 'Slack',
  mailto: 'Email',
  tel: 'Phone',
};

/**
 * The last path segment of an Obsidian file reference, without ".md".
 * @param {URL} url
 */
function obsidianNote(url) {
  const file = url.searchParams.get('file') || url.searchParams.get('path') || '';
  const name = file.split('/').pop() || '';
  return name.replace(/\.md$/i, '');
}

/**
 * A short, readable stand-in for a URL in a collapsed row: the domain of a
 * web link ("example.com"), or the app a deep link opens, with the note name
 * for Obsidian ("Obsidian · Planning"). The full URL stays in the field.
 * @param {string} raw
 * @returns {string}
 */
export function linkSummary(raw) {
  const text = raw.trim();
  if (!text) return '';
  let url;
  try {
    url = new URL(text);
  } catch {
    return text;
  }
  const scheme = url.protocol.replace(/:$/, '').toLowerCase();
  if (scheme === 'http' || scheme === 'https') return url.hostname.replace(/^www\./, '');
  if (scheme === 'mailto' || scheme === 'tel') {
    return `${APP_SCHEMES[scheme]} · ${decodeURIComponent(url.pathname)}`;
  }
  if (scheme === 'obsidian') {
    const note = obsidianNote(url);
    return note ? `Obsidian · ${note}` : 'Obsidian';
  }
  if (APP_SCHEMES[scheme]) return APP_SCHEMES[scheme];
  return `${scheme.charAt(0).toUpperCase()}${scheme.slice(1)} link`;
}
