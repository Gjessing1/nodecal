const test = require('node:test');
const assert = require('node:assert/strict');

function width(characters) {
  return (line) => line.length <= characters;
}

test('week event titles wrap at word boundaries and fill the last available line', async () => {
  const { fitWeekEventTitle } = await import('../client/views/weekEventLabels.js');
  assert.equal(fitWeekEventTitle('Design review', 0, width(10)), '');
  assert.equal(fitWeekEventTitle('Design review', 1, width(10)), 'Design re…');
  assert.equal(fitWeekEventTitle('Design review', 2, width(10)), 'Design\nreview');
  assert.equal(fitWeekEventTitle('Design review meeting', 2, width(10)), 'Design\nreview me…');
});

test('week event titles split oversized words across available lines', async () => {
  const { fitWeekEventTitle } = await import('../client/views/weekEventLabels.js');
  assert.equal(fitWeekEventTitle('Planning day', 2, width(5)), 'Plann\ning…');
  assert.equal(fitWeekEventTitle('Planning day', 3, width(5)), 'Plann\ning\nday');
  assert.equal(fitWeekEventTitle('Design review', 1, width(6)), 'Desig…');
});

test('week event titles keep visible characters and preserve graphemes', async () => {
  const { fitWeekEventTitle } = await import('../client/views/weekEventLabels.js');
  const emoji = '👩‍💻';
  assert.equal(fitWeekEventTitle(`${emoji}studio`, 1, width(emoji.length + 1)), `${emoji}…`);
  assert.equal(fitWeekEventTitle(`${emoji}studio`, 1, width(2)), '');
  assert.equal(fitWeekEventTitle('Design review', 1, width(1)), 'D');
  assert.equal(fitWeekEventTitle('Design review', 1, width(0)), '');
});
