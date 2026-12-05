const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');

if (process.env.NODECAL_SKIP_DOM_TESTS === '1') {
  test('event editor DOM tests need development dependencies', { skip: true }, () => {});
} else {
  const { JSDOM } = require('jsdom');
  let server;
  let dom;
  let state;
  let initModal;
  let openNewEventModal;
  let openEditEventModal;
  let closeModal;
  let saved;

  test.before(async () => {
    dom = new JSDOM(
      '<div id="app"></div><div id="modal-overlay" class="hidden"><div class="modal-sheet"></div></div>',
      {
        url: 'http://localhost/',
      },
    );
    for (const name of ['window', 'document', 'Event', 'HTMLElement', 'MutationObserver']) {
      globalThis[name] = dom.window[name];
    }
    const { createServer } = await import('vite');
    server = await createServer({
      configFile: false,
      root: path.join(__dirname, '..'),
      server: { middlewareMode: true },
      appType: 'custom',
    });
    ({ state } = await server.ssrLoadModule('/client/app/state.js'));
    ({ initModal, openNewEventModal, openEditEventModal, closeModal } = await server.ssrLoadModule(
      '/client/components/modalEditor.js',
    ));
    state.config.timezone = 'Europe/Oslo';
    state.config.defaultEventTime = '09:00';
    state.config.defaultEventDuration = 60;
    state.config.defaultCalendar = 'work';
    state.calendars = [
      { id: 'personal', name: 'Personal', color: '#334455' },
      { id: 'work', name: 'Work', color: '#556677' },
    ];
    initModal();
  });

  test.after(async () => {
    closeModal?.();
    await server?.close();
    dom?.window.close();
    for (const name of ['window', 'document', 'Event', 'HTMLElement', 'MutationObserver']) {
      delete globalThis[name];
    }
  });

  function field(id) {
    return globalThis.document.querySelector(id);
  }

  function openNew(instant, explicitTime = true) {
    saved = null;
    openNewEventModal(
      new Date(instant),
      (data) => {
        saved = data;
      },
      { explicitTime },
    );
  }

  function openEdit(event) {
    saved = null;
    openEditEventModal(
      event,
      (data) => {
        saved = data;
      },
      () => {},
    );
  }

  function changeDate(id, value) {
    field(id).value = value;
    field(id).dispatchEvent(new Event('change', { bubbles: true }));
  }

  test('new modal shows timed defaults and saves the chosen calendar', () => {
    openNew('2026-10-26T09:00:00Z');
    assert.equal(field('#f-start-date').value, '2026-10-26');
    assert.equal(field('#f-start-time').value, '10:00');
    assert.equal(field('#f-end-time').value, '11:00');
    assert.equal(field('#f-calendar').value, 'work');
    field('#f-title').value = 'Meeting';
    field('#f-calendar').value = 'personal';
    field('#f-save').click();
    assert.equal(saved.start, '2026-10-26T09:00:00.000Z');
    assert.equal(saved.end, '2026-10-26T10:00:00.000Z');
    assert.equal(saved.calendarId, 'personal');
    assert.equal(saved.allDay, false);
  });

  test('new modal uses the configured time on a future date', () => {
    openNew('2030-10-26T14:30:00Z', false);
    assert.equal(field('#f-start-date').value, '2030-10-26');
    assert.equal(field('#f-start-time').value, '09:00');
    assert.equal(field('#f-end-time').value, '10:00');
  });

  test('a free slot keeps both instants during the repeated fall-back hour', () => {
    const writes = [];
    const start = new Date('2026-10-25T00:30:00Z');
    const end = new Date('2026-10-25T01:00:00Z');
    openNewEventModal(
      start,
      (data) => {
        writes.push(data);
      },
      { explicitTime: true, end, title: 'Free slot' },
    );
    assert.equal(field('#f-start-time').value, '02:30');
    assert.equal(field('#f-end-time').value, '02:00');
    field('#f-save').click();
    assert.equal(writes[0].start, start.toISOString());
    assert.equal(writes[0].end, end.toISOString());
  });

  test('timed range becomes a multi-day all-day event and switches back', () => {
    openEdit({
      title: 'Trip',
      start: '2026-09-28T20:00:00Z',
      end: '2026-09-29T01:00:00Z',
      calendarId: 'personal',
    });
    assert.equal(field('#f-calendar').value, 'personal');
    field('#f-allday').checked = true;
    field('#f-allday').dispatchEvent(new Event('change'));
    assert.equal(field('#f-date').value, '2026-09-28');
    assert.equal(field('#f-date-last').value, '2026-09-29');
    field('#f-save').click();
    assert.equal(saved.start, '2026-09-28T00:00:00.000Z');
    assert.equal(saved.end, '2026-09-30T00:00:00.000Z');
    assert.equal(saved.allDay, true);

    openEdit({
      title: 'Trip',
      start: '2026-09-28T00:00:00Z',
      end: '2026-09-30T00:00:00Z',
      allDay: true,
      calendarId: 'personal',
    });
    assert.equal(field('#f-date-last').value, '2026-09-29');
    field('#f-allday').checked = false;
    field('#f-allday').dispatchEvent(new Event('change'));
    assert.equal(field('#f-start-date').value, '2026-09-28');
    assert.equal(field('#f-end-date').value, '2026-09-29');
    field('#f-save').click();
    assert.equal(saved.allDay, false);
    assert.equal(saved.start, '2026-09-28T07:00:00.000Z');
    assert.equal(saved.end, '2026-09-29T08:00:00.000Z');
  });

  test('a one-day all-day event shows one date and can gain an end date', () => {
    openEdit({
      title: 'Holiday',
      start: '2026-09-10T00:00:00Z',
      end: '2026-09-11T00:00:00Z',
      allDay: true,
      calendarId: 'personal',
    });
    assert.equal(field('#f-date-last-row').hidden, true);
    assert.equal(field('#f-add-end-date').hidden, false);
    assert.equal(field('#f-date-from').textContent, 'Date');
    // Moving the start keeps it one day long and one row high.
    changeDate('#f-date', '2026-09-12');
    assert.equal(field('#f-date-last').value, '2026-09-12');
    assert.equal(field('#f-date-last-row').hidden, true);
    changeDate('#f-date-last', '2026-09-14');
    assert.equal(field('#f-date-last-row').hidden, false);
    assert.equal(field('#f-add-end-date').hidden, true);
    assert.equal(field('#f-date-from').textContent, 'From');
    field('#f-save').click();
    assert.equal(saved.start, '2026-09-12T00:00:00.000Z');
    assert.equal(saved.end, '2026-09-15T00:00:00.000Z');
  });

  test('all-day end before start keeps the modal open with an error', () => {
    openEdit({
      title: 'Trip',
      start: '2026-09-10T00:00:00Z',
      end: '2026-09-13T00:00:00Z',
      allDay: true,
      calendarId: 'personal',
    });
    assert.equal(field('#f-date-last').value, '2026-09-12');
    changeDate('#f-date-last', '2026-09-09');
    field('#f-save').click();
    assert.equal(saved, null);
    assert.equal(field('#f-when-error').textContent, 'The event ends before it starts.');
    assert.equal(field('#modal-overlay').className, '');
  });

  test('optional properties show their values collapsed and still save', () => {
    openEdit({
      title: 'Dentist',
      start: '2026-09-28T08:00:00Z',
      end: '2026-09-28T09:00:00Z',
      calendarId: 'personal',
      location: 'Storgata 1',
      url: 'https://example.com',
      alarmMinutes: 15,
      rrule: 'FREQ=WEEKLY;BYDAY=MO',
      categories: ['health'],
    });
    const rows = [...globalThis.document.querySelectorAll('.prop-row')];
    const texts = rows.map((row) => row.textContent.replace(/\s+/g, ' ').trim());
    assert.ok(texts.some((t) => t.includes('Location Storgata 1')));
    assert.ok(texts.some((t) => t.includes('Link example.com')));
    assert.ok(texts.some((t) => t.includes('15 min before')));
    assert.ok(texts.some((t) => t.includes('Every week on Monday')));
    assert.ok(texts.some((t) => t.includes('health')));
    for (const row of rows.filter((r) => r.hasAttribute('aria-controls'))) {
      assert.equal(row.getAttribute('aria-expanded'), 'false');
    }
    assert.equal(field('#f-location').closest('.prop-row-body').hidden, true);
    field('#f-save').click();
    assert.equal(saved.location, 'Storgata 1');
    assert.equal(saved.url, 'https://example.com');
    assert.equal(saved.alarmMinutes, 15);
    assert.equal(saved.rrule, 'FREQ=WEEKLY;BYDAY=MO');
    assert.deepEqual(saved.categories, ['health']);
  });

  test('the reminder row opens its choices and saves the pick', () => {
    openNew('2026-09-28T08:00:00Z');
    field('#f-title').value = 'Call';
    const row = field('#f-alarm-row .prop-row');
    assert.match(row.textContent, /Reminder\s+None/);
    row.click();
    const choices = globalThis.document.querySelectorAll('#alarm-choice-overlay button');
    const custom = [...choices].find((b) => b.textContent.includes('Custom'));
    /** @type {HTMLElement} */ (custom).click();
    assert.equal(field('#f-alarm-custom-row').hidden, false);
    field('#f-alarm-custom').value = '45';
    field('#f-alarm-custom').dispatchEvent(new Event('input'));
    assert.match(row.textContent, /45 min before/);
    field('#f-save').click();
    assert.equal(saved.alarmMinutes, 45);
  });

  test('empty properties show their label and expand on tap', () => {
    openNew('2026-09-28T08:00:00Z');
    const locRow = field('#f-location').closest('#f-location-url-wrap').querySelector('.prop-row');
    assert.equal(
      locRow.textContent.trim().replace(/\s+/g, ' '),
      'location_on Location Not set expand_more',
    );
    locRow.click();
    assert.equal(locRow.getAttribute('aria-expanded'), 'true');
    assert.equal(field('#f-location').closest('.prop-row-body').hidden, false);
    field('#f-location').value = 'Café';
    locRow.click();
    assert.match(locRow.textContent, /Café/);
  });

  test('links are summarised by their domain or the app they open', async () => {
    const { linkSummary } = await server.ssrLoadModule('/client/components/linkSummary.js');
    assert.equal(linkSummary('https://www.example.com/meet?id=1'), 'example.com');
    assert.equal(
      linkSummary('obsidian://open?vault=Notes&file=Planning%2FQuarterly%20planning'),
      'Obsidian · Quarterly planning',
    );
    assert.equal(linkSummary('zoommtg://zoom.us/join?confno=1'), 'Zoom');
    assert.equal(linkSummary('mailto:anna@example.com'), 'Email · anna@example.com');
    assert.equal(linkSummary('not a url'), 'not a url');
    assert.equal(linkSummary(''), '');
  });

  test('the footer keeps Save primary and Delete a text button', () => {
    openEdit({
      title: 'Dentist',
      start: '2026-09-28T08:00:00Z',
      end: '2026-09-28T09:00:00Z',
      calendarId: 'personal',
    });
    const footer = field('.modal-footer');
    assert.ok(footer.querySelector('#f-save.btn-primary'));
    assert.ok(footer.querySelector('#f-delete.btn-text-danger'));
    assert.equal(footer.querySelector('.btn-danger'), null);
    assert.equal(field('#f-allday').getAttribute('role'), 'switch');
    assert.ok(field('#f-allday').closest('.when-group'));
    assert.equal(field('#f-desc').getAttribute('rows'), '2');
  });

  test('a description opens as a preview and turns into the field on tap', () => {
    openEdit({
      title: 'Dentist',
      start: '2026-09-28T08:00:00Z',
      end: '2026-09-28T09:00:00Z',
      calendarId: 'personal',
      description: 'Bring the referral',
    });
    assert.equal(field('#f-desc-preview').hidden, false);
    assert.equal(field('#f-desc-preview').textContent, 'Bring the referral');
    assert.equal(field('#f-desc').hidden, true);
    field('#f-desc-preview').click();
    assert.equal(field('#f-desc').hidden, false);
    assert.equal(globalThis.document.activeElement, field('#f-desc'));
    field('#f-desc').value = 'Bring the referral and the card';
    field('#f-desc').dispatchEvent(new Event('blur'));
    assert.equal(field('#f-desc-preview').textContent, 'Bring the referral and the card');
    field('#f-save').click();
    assert.equal(saved.description, 'Bring the referral and the card');
  });

  test('a recurring event asks for the scope on Save', async () => {
    openEdit({
      title: 'Standup',
      start: '2026-09-28T08:00:00Z',
      end: '2026-09-28T08:15:00Z',
      calendarId: 'personal',
      recurring: true,
      uid: 'standup',
      occurrenceDate: '2026-09-28T08:00:00Z',
      rrule: 'FREQ=DAILY',
    });
    assert.equal(field('#f-scope'), null);
    field('#f-save').click();
    const dialog = field('.scope-dialog');
    assert.ok(dialog);
    assert.equal(dialog.querySelector('input:checked').value, 'future');
    // Cancel keeps the editor open and saves nothing.
    dialog.querySelector('[data-act="cancel"]').click();
    await Promise.resolve();
    assert.equal(saved, null);
    assert.equal(field('#modal-overlay').className, '');

    field('#f-save').click();
    field('.scope-dialog input[value="single"]').checked = true;
    field('.scope-dialog [data-act="confirm"]').click();
    await new Promise((resolve) => setTimeout(resolve, 0));
    assert.equal(saved.recurringScope, 'single');
    assert.equal(field('.scope-dialog'), null);
  });

  test('an edited occurrence saves as itself without asking', () => {
    openEdit({
      title: 'Standup',
      start: '2026-09-28T09:00:00Z',
      end: '2026-09-28T09:15:00Z',
      calendarId: 'personal',
      recurring: true,
      uid: 'standup',
      occurrenceDate: '2026-09-28T08:00:00Z',
      recurrenceId: '2026-09-28T08:00:00Z',
      rrule: 'FREQ=DAILY',
    });
    assert.ok(field('.occurrence-modified-note'));
    field('#f-save').click();
    return new Promise((resolve) => setTimeout(resolve, 0)).then(function check() {
      assert.equal(field('.scope-dialog'), null);
      assert.equal(saved.recurringScope, 'single');
    });
  });

  test('timed end before start keeps the modal open with an error', () => {
    openNew('2026-09-28T08:00:00Z');
    field('#f-title').value = 'Meeting';
    changeDate('#f-end-date', '2026-09-27');
    field('#f-save').click();
    assert.equal(saved, null);
    assert.equal(field('#f-when-error').textContent, 'The event must end after it starts.');
  });

  test('Escape closes an unchanged editor and asks first once something changed', async () => {
    const tick = () => new Promise((resolve) => setTimeout(resolve, 0));
    const escape = () =>
      globalThis.document.dispatchEvent(
        new dom.window.KeyboardEvent('keydown', { key: 'Escape', bubbles: true }),
      );
    const isOpen = () => !field('#modal-overlay').classList.contains('hidden');
    const event = {
      title: 'Dentist',
      start: '2026-09-28T08:00:00Z',
      end: '2026-09-28T09:00:00Z',
      calendarId: 'personal',
      uid: 'dentist',
    };

    openEdit(event);
    escape();
    await tick();
    assert.equal(isOpen(), false);
    assert.equal(field('.scope-dialog'), null);

    openEdit(event);
    field('#f-title').value = 'Dentist (moved)';
    escape();
    await tick();
    assert.ok(field('.scope-dialog'), 'a changed form asks before closing');
    // Escape on the question keeps editing.
    escape();
    await tick();
    assert.equal(field('.scope-dialog'), null);
    assert.equal(isOpen(), true);
    assert.equal(field('#f-title').value, 'Dentist (moved)');

    field('#f-close-dialog').click();
    await tick();
    field('.scope-dialog [data-act="discard"]').click();
    await tick();
    assert.equal(isOpen(), false);
    assert.equal(saved, null);
  });
}
