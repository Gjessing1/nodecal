// Exchange marks a cancelled meeting only by prefixing its title; the views
// strip the prefix and show the event struck through instead.
const test = require('node:test');
const assert = require('node:assert');
const path = require('node:path');
const { pathToFileURL } = require('node:url');

const MODULE_URL = pathToFileURL(path.join(__dirname, '..', 'client', 'app', 'eventUtils.js')).href;

test('strips the Canceled/Cancelled prefix in any case', async () => {
  const { splitCancelledTitle } = await import(MODULE_URL);
  assert.deepStrictEqual(splitCancelledTitle('Canceled: Fakturering'), {
    cancelled: true,
    title: 'Fakturering',
  });
  assert.deepStrictEqual(splitCancelledTitle('Cancelled:Standup'), {
    cancelled: true,
    title: 'Standup',
  });
  assert.deepStrictEqual(splitCancelledTitle('  CANCELED :  Review'), {
    cancelled: true,
    title: 'Review',
  });
});

test('leaves other titles alone', async () => {
  const { splitCancelledTitle } = await import(MODULE_URL);
  assert.deepStrictEqual(splitCancelledTitle('Cancellation policy review'), {
    cancelled: false,
    title: 'Cancellation policy review',
  });
  assert.deepStrictEqual(splitCancelledTitle('Re: Canceled: lunch'), {
    cancelled: false,
    title: 'Re: Canceled: lunch',
  });
  assert.deepStrictEqual(splitCancelledTitle(''), { cancelled: false, title: '' });
});

test('a bare prefix keeps its text so the event is never blank', async () => {
  const { splitCancelledTitle } = await import(MODULE_URL);
  assert.deepStrictEqual(splitCancelledTitle('Canceled:'), {
    cancelled: true,
    title: 'Canceled:',
  });
});
