const test = require('node:test');
const assert = require('node:assert/strict');

function width(characters) {
  return (line) => line.length <= characters;
}

test('week event titles use complete lines of whole words', async () => {
  const { fitWeekEventTitle } = await import('../client/views/weekEventLabels.js');
  assert.equal(fitWeekEventTitle('Design review', 0, width(10)), '');
  assert.equal(fitWeekEventTitle('Design review', 1, width(10)), 'Design…');
  assert.equal(fitWeekEventTitle('Design review', 2, width(10)), 'Design\nreview');
  assert.equal(fitWeekEventTitle('Design review meeting', 2, width(10)), 'Design\nreview…');
});

test('week event titles omit an oversized word and make space for the ellipsis', async () => {
  const { fitWeekEventTitle } = await import('../client/views/weekEventLabels.js');
  assert.equal(fitWeekEventTitle('Planning day', 2, width(5)), '…');
  assert.equal(fitWeekEventTitle('Design review', 1, width(6)), '…');
  assert.equal(fitWeekEventTitle('Design review', 1, width(0)), '');
});
