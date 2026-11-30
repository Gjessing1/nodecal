const test = require('node:test');
const assert = require('node:assert/strict');

test('older profiles inherit weekend visibility by id and keep explicit choices', async () => {
  const { profileShowsWeekends } = await import('../client/app/profiles.js');
  const config = {
    activeProfile: 'work',
    profiles: {
      single: { name: 'Single' },
      personal: { name: 'Personal' },
      work: { name: 'Office' },
      combined: { name: 'Combined' },
      custom: { name: 'Work' },
    },
  };

  assert.equal(profileShowsWeekends('work', config), false);
  for (const id of ['single', 'personal', 'combined', 'custom']) {
    assert.equal(profileShowsWeekends(id, config), true);
  }

  config.profiles.work.showWeekends = true;
  config.profiles.personal.showWeekends = false;
  assert.equal(profileShowsWeekends('work', config), true);
  assert.equal(profileShowsWeekends('personal', config), false);
  assert.equal(profileShowsWeekends('combined', config), true);
});
