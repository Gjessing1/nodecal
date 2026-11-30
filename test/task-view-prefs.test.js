const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');

if (process.env.NODECAL_SKIP_DOM_TESTS === '1') {
  test('task view DOM tests need development dependencies', { skip: true }, () => {});
} else {
  const { JSDOM } = require('jsdom');
  let dom;
  let server;
  let state;
  let renderTasks;

  test.before(async () => {
    dom = new JSDOM('<div id="app"><div id="view"></div><div id="bottom-nav"></div></div>', {
      url: 'http://localhost/',
    });
    for (const name of [
      'window',
      'document',
      'Event',
      'HTMLElement',
      'Option',
      'localStorage',
      'MutationObserver',
    ]) {
      globalThis[name] = dom.window[name];
    }
    globalThis.requestAnimationFrame = (callback) => setTimeout(callback, 0);
    globalThis.cancelAnimationFrame = (timer) => clearTimeout(timer);
    const { createServer } = await import('vite');
    server = await createServer({
      configFile: false,
      root: path.join(__dirname, '..'),
      server: { middlewareMode: true },
      appType: 'custom',
    });
    ({ state } = await server.ssrLoadModule('/client/app/state.js'));
    ({ renderTasks } = await server.ssrLoadModule('/client/views/tasks.js'));
    state.config.timezone = 'UTC';
    state.config.taskSortOrder = 'due';
    state.taskSources = [
      { url: '/home/', name: 'Home' },
      { url: '/work/', name: 'Work' },
    ];
    state.tasks = [
      {
        id: 'home',
        title: 'Home task',
        status: 'NEEDS-ACTION',
        source: '/home/',
        categories: ['home'],
      },
      {
        id: 'work',
        title: 'Work task',
        status: 'IN-PROCESS',
        source: '/work/',
        categories: ['work'],
      },
    ];
  });

  test.after(async () => {
    await server?.close();
    dom?.window.close();
    for (const name of [
      'window',
      'document',
      'Event',
      'HTMLElement',
      'Option',
      'localStorage',
      'MutationObserver',
    ]) {
      delete globalThis[name];
    }
    delete globalThis.requestAnimationFrame;
    delete globalThis.cancelAnimationFrame;
  });

  /** Open a toolbar menu and pick the item with this exact label. */
  function pickFromMenu(view, buttonSelector, label) {
    /** @type {HTMLButtonElement} */ (view.querySelector(buttonSelector)).click();
    const menu = globalThis.document.querySelector('#dropdown-menu');
    assert.ok(menu, `menu opened by ${buttonSelector}`);
    const item = /** @type {HTMLButtonElement[]} */ ([
      ...menu.querySelectorAll('[role^="menuitem"]'),
    ]).find((button) => button.querySelector('.menu-item-label')?.textContent === label);
    assert.ok(item, `menu item ${label}`);
    item.click();
  }

  /** Labels of the checked items in a toolbar menu, which is closed again afterwards. */
  function checkedInMenu(view, buttonSelector) {
    /** @type {HTMLButtonElement} */ (view.querySelector(buttonSelector)).click();
    const menu = globalThis.document.querySelector('#dropdown-menu');
    const checked = [...menu.querySelectorAll('[aria-checked="true"] .menu-item-label')].map(
      (label) => label.textContent,
    );
    menu.remove();
    return checked;
  }

  const VIEW = '.tasks-view-select';
  const FILTER = '.tasks-tool-button[aria-label^="Filter tasks"]';
  const SORT = '.tasks-tool-button[aria-label^="Sort tasks"]';

  test('a Status board remembers Work filters and sort without filtering the list', () => {
    const view = /** @type {HTMLElement} */ (globalThis.document.querySelector('#view'));
    /** @type {any} */
    let added = null;
    /** @type {any} */
    let quickAdded = null;
    renderTasks(view, {
      onBoardAdd: (draft) => (added = draft),
      onAdd: (draft) => (quickAdded = draft),
    });
    // No permanent search field: the app bar search covers tasks.
    assert.equal(view.querySelector('input[type="search"]'), null);
    assert.equal(view.querySelector(VIEW).getAttribute('aria-label'), 'View: Agenda');

    pickFromMenu(view, VIEW, 'Status');
    assert.ok(view.querySelector('.tasks-view.is-board'));
    assert.ok(view.querySelector('.task-board-jump-status'));
    assert.ok(view.querySelector('.task-board-status'));
    assert.match(view.querySelector(VIEW).getAttribute('aria-label'), /Status/);
    const filter = /** @type {HTMLButtonElement} */ (view.querySelector(FILTER));
    assert.equal(filter.classList.contains('is-active'), false);
    // A board has its own Done column, so the filter menu leaves Done out.
    filter.click();
    const filterMenu = globalThis.document.querySelector('#dropdown-menu');
    assert.ok(filterMenu.textContent.includes('Starred only'));
    assert.equal(filterMenu.textContent.includes('Done'), false);
    filterMenu.remove();

    pickFromMenu(view, FILTER, 'Work');
    const categoryButtons = /** @type {HTMLButtonElement[]} */ ([
      ...view.querySelectorAll('.tasks-chip-row button'),
    ]);
    assert.equal(view.querySelector('.tasks-chip-row').textContent.includes('Filter:'), false);
    categoryButtons.find((button) => button.textContent === 'work')?.click();
    pickFromMenu(view, SORT, 'Manual');
    assert.ok(view.querySelector(FILTER).classList.contains('is-active'));
    assert.ok(view.querySelector(SORT).classList.contains('is-active'));

    assert.deepEqual(
      [...view.querySelectorAll('.task-card')].map(
        (card) => /** @type {HTMLElement} */ (card).dataset.id,
      ),
      ['work'],
    );
    /** @type {HTMLButtonElement} */ (
      view.querySelector('[aria-label="Add task to In progress"]')
    ).click();
    assert.equal(added.source, '/work/');
    assert.deepEqual(added.categories, ['work']);
    assert.equal(added.status, 'IN-PROCESS');

    const status = /** @type {HTMLSelectElement} */ (
      globalThis.document.querySelector('[aria-label="New task status"]')
    );
    assert.equal(status.options[1].textContent, 'Doing');
    status.value = 'IN-PROCESS';
    status.dispatchEvent(new Event('change'));
    assert.equal(globalThis.document.querySelector('[aria-label="New task (full form)"]'), null);
    const source = /** @type {HTMLSelectElement} */ (
      globalThis.document.querySelector('[aria-label="New task source"]')
    );
    assert.equal(source.value, '/work/');
    assert.equal(source.selectedOptions[0].textContent, 'To: Work');
    assert.ok(source.closest('.task-quickadd-extra'));
    assert.equal(source.closest('#task-quick-add-details'), null);
    const more = /** @type {HTMLButtonElement} */ (
      globalThis.document.querySelector('[aria-label="More task fields"]')
    );
    more.click();
    assert.equal(more.getAttribute('aria-expanded'), 'true');
    assert.equal(globalThis.document.querySelectorAll('[aria-label="New task source"]').length, 1);
    /** @type {HTMLSelectElement} */ (
      globalThis.document.querySelector('[aria-label="New task priority"]')
    ).value = 'high';
    /** @type {HTMLSelectElement} */ (
      globalThis.document.querySelector('[aria-label="New task reminder"]')
    ).value = 'on-due';
    /** @type {HTMLTextAreaElement} */ (
      globalThis.document.querySelector('[aria-label="New task notes"]')
    ).value = 'Draft by Friday';
    const quickInput = /** @type {HTMLInputElement} */ (
      globalThis.document.querySelector('#task-quick-add-input')
    );
    quickInput.value = 'Build report';
    const due = /** @type {HTMLSelectElement} */ (
      globalThis.document.querySelector('[aria-label="New task due date"]')
    );
    due.value = [...due.options].find((option) => option.textContent === 'Today').value;
    due.dispatchEvent(new Event('change'));
    /** @type {HTMLButtonElement} */ (
      globalThis.document.querySelector('[aria-label="Quick add task"]')
    ).click();
    assert.equal(quickAdded.status, 'IN-PROCESS');
    assert.equal(quickAdded.due, due.options[1].value);
    assert.equal(quickAdded.priority, 1);
    assert.equal(quickAdded.taskReminder, 'on-due');
    assert.equal(quickAdded.description, 'Draft by Friday');
    assert.equal(quickAdded.source, '/work/');
    assert.deepEqual(quickAdded.categories, ['work']);
    assert.equal(due.value, '');

    const datePicker = /** @type {HTMLInputElement} */ (
      globalThis.document.querySelector('.task-quickadd input[type="date"]')
    );
    due.value = 'pick';
    due.dispatchEvent(new Event('change'));
    assert.equal(due.value, '', 'canceling the picker leaves the previous due choice');
    datePicker.value = '2030-04-12';
    datePicker.dispatchEvent(new Event('change'));
    assert.equal(due.value, '2030-04-12');
    source.value = '/home/';
    source.dispatchEvent(new Event('change'));
    quickInput.value = 'Plan next report';
    /** @type {HTMLButtonElement} */ (
      globalThis.document.querySelector('[aria-label="Quick add task"]')
    ).click();
    assert.equal(quickAdded.due, '2030-04-12');
    assert.equal(quickAdded.source, '/home/');
    assert.equal(due.value, '');

    pickFromMenu(view, VIEW, 'Agenda');
    assert.equal(view.querySelector('.tasks-view.is-board'), null);
    assert.deepEqual(checkedInMenu(view, SORT), ['Due date']);
    assert.equal(view.querySelectorAll('.tasks-list li').length, 2);
    assert.equal(globalThis.document.querySelector('[aria-label="New task status"]'), null);

    pickFromMenu(view, VIEW, 'Status');
    assert.deepEqual(checkedInMenu(view, SORT), ['Manual']);
    assert.equal(
      /** @type {HTMLSelectElement} */ (
        globalThis.document.querySelector('[aria-label="New task status"]')
      ).value,
      'IN-PROCESS',
    );
    assert.deepEqual(
      [...view.querySelectorAll('.task-card')].map(
        (card) => /** @type {HTMLElement} */ (card).dataset.id,
      ),
      ['work'],
    );
    assert.deepEqual(checkedInMenu(view, FILTER), ['Work']);
    assert.equal(
      view.querySelector('.tasks-chip-row button[aria-pressed="true"]')?.textContent,
      'work',
    );
  });

  test('manual list offers reorder choices within each section', async () => {
    const view = /** @type {HTMLElement} */ (globalThis.document.querySelector('#view'));
    state.tasks = [
      { id: 'a', title: 'First', status: 'NEEDS-ACTION', categories: [], sortOrder: 10 },
      { id: 'b', title: 'Second', status: 'NEEDS-ACTION', categories: [], sortOrder: 20 },
      {
        id: 'c',
        title: 'Other section',
        status: 'NEEDS-ACTION',
        categories: [],
        due: '2030-01-01',
        sortOrder: 30,
      },
    ];
    /** @type {any} */
    let moved = null;
    renderTasks(view, {
      onBoardMove: (task, changes, shifts) => {
        moved = { task, changes, shifts };
      },
    });
    pickFromMenu(view, VIEW, 'Agenda');
    pickFromMenu(view, SORT, 'Manual');

    assert.deepEqual(
      [...view.querySelectorAll('.task-list-group')].map((section) =>
        [...section.querySelectorAll('li[data-id]')].map(
          (item) => /** @type {HTMLElement} */ (item).dataset.id,
        ),
      ),
      [['c'], ['a', 'b']],
    );
    assert.equal(view.querySelectorAll('.task-list-move').length, 2);
    /** @type {HTMLButtonElement} */ (
      view.querySelector('li[data-id="b"] .task-list-move')
    ).click();
    const menu = /** @type {HTMLElement} */ (globalThis.document.querySelector('#board-move-menu'));
    assert.match(menu.textContent, /Reorder “Second”/);
    const top = [...menu.querySelectorAll('button')].find((button) => button.textContent === 'Top');
    top.click();
    await Promise.resolve();
    assert.equal(moved.task.id, 'b');
    assert.deepEqual(moved.changes, { sortOrder: -1014 });
    assert.deepEqual(moved.shifts, []);
    assert.equal(globalThis.document.querySelector('#board-move-menu'), null);

    renderTasks(view, { onBoardMove: null });
    assert.equal(view.querySelectorAll('.task-list-move').length, 0);
    await new Promise((resolve) => setTimeout(resolve, 20));
  });
}
