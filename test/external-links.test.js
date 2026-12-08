const { test } = require('node:test');
const assert = require('node:assert/strict');

test('linkHref passes web and app links but drops ones that would run in the page', async () => {
  const { linkHref } = await import('../client/app/externalLinks.js');
  assert.equal(linkHref(' https://example.com/a?b=1 '), 'https://example.com/a?b=1');
  assert.equal(linkHref('obsidian://open?vault=V'), 'obsidian://open?vault=V');
  assert.equal(linkHref('javascript:alert(1)'), '');
  assert.equal(linkHref('JavaScript:alert(1)'), '');
  assert.equal(linkHref('data:text/html,<b>x</b>'), '');
  assert.equal(linkHref('not a url'), '');
  assert.equal(linkHref(''), '');
});

test('locationTarget searches an address in maps and opens a pasted meeting link as itself', async () => {
  const { locationTarget } = await import('../client/app/externalLinks.js');
  assert.deepEqual(locationTarget('Karl Johans gate 1, Oslo'), {
    href: 'https://www.google.com/maps/search/?api=1&query=Karl%20Johans%20gate%201%2C%20Oslo',
    onMap: true,
  });
  assert.deepEqual(locationTarget('https://zoom.us/j/123'), {
    href: 'https://zoom.us/j/123',
    onMap: false,
  });
  assert.deepEqual(locationTarget('  '), { href: '', onMap: false });
});

test('locationTarget gives the Android app a geo: URI for the default maps app', async () => {
  const { locationTarget } = await import('../client/app/externalLinks.js');
  assert.deepEqual(locationTarget('Karl Johans gate 1, Oslo', { native: true }), {
    href: 'geo:0,0?q=Karl%20Johans%20gate%201%2C%20Oslo',
    onMap: true,
  });
  assert.deepEqual(locationTarget('https://zoom.us/j/123', { native: true }), {
    href: 'https://zoom.us/j/123',
    onMap: false,
  });
});
