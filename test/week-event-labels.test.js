const test = require('node:test');
const assert = require('node:assert/strict');

function width(characters) {
  return (line) => line.length <= characters;
}

test('single-line week labels use the available width', async () => {
  const { truncateWeekLabel } = await import('../client/views/weekEventLabels.js');
  assert.equal(truncateWeekLabel('Design review', width(13)), 'Design review');
  assert.equal(truncateWeekLabel('Design review', width(10)), 'Design re…');
  assert.equal(truncateWeekLabel('Design review', width(6)), 'Desig…');
});

test('single-line week labels keep visible characters and preserve graphemes', async () => {
  const { truncateWeekLabel } = await import('../client/views/weekEventLabels.js');
  const emoji = '👩‍💻';
  assert.equal(truncateWeekLabel(`${emoji}studio`, width(emoji.length + 1)), `${emoji}…`);
  assert.equal(truncateWeekLabel(`${emoji}studio`, width(2)), '');
  assert.equal(truncateWeekLabel('Design review', width(1)), 'D');
  assert.equal(truncateWeekLabel('Design review', width(0)), '');
});
