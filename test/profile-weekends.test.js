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

test('week grid hours default by profile and honour valid stored ranges', async () => {
  const { profileWeekHours } = await import('../client/app/profiles.js');
  const config = {
    activeProfile: 'work',
    profiles: {
      single: { name: 'Single' },
      personal: { name: 'Personal' },
      work: { name: 'Work' },
      combined: { name: 'Combined' },
    },
  };

  assert.deepEqual(profileWeekHours('work', config), { start: 7, end: 21 });
  for (const id of ['single', 'personal', 'combined']) {
    assert.deepEqual(profileWeekHours(id, config), { start: 6, end: 24 });
  }

  config.profiles.work.weekStartHour = 8;
  config.profiles.work.weekEndHour = 18;
  assert.deepEqual(profileWeekHours('work', config), { start: 8, end: 18 });

  // An empty or inverted range falls back rather than drawing nothing.
  config.profiles.personal.weekStartHour = 20;
  config.profiles.personal.weekEndHour = 9;
  assert.deepEqual(profileWeekHours('personal', config), { start: 6, end: 24 });
});
