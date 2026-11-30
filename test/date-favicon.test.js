const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

test('the tab icon for every day of the month points at a generated icon', async () => {
  const { faviconHrefForDate } = await import('../client/app/dateFavicon.js');
  const publicDir = path.join(__dirname, '../public');

  for (let day = 1; day <= 31; day += 1) {
    const dateStr = `2026-01-${String(day).padStart(2, '0')}`;
    const href = faviconHrefForDate(dateStr);
    assert.ok(fs.existsSync(path.join(publicDir, href)), `${href} is missing`);
  }
  assert.equal(faviconHrefForDate('2026-11-30'), '/icons/day/30.svg');
});
