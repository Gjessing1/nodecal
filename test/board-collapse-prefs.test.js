// A board's folded columns are stored with its other view choices; saving a
// filter or sort must not drop them, and the reverse.
const test = require('node:test');
const assert = require('node:assert');
const path = require('node:path');
const { pathToFileURL } = require('node:url');

const MODULE_URL = pathToFileURL(
  path.join(__dirname, '..', 'client', 'views', 'taskViewPrefs.js'),
).href;

function memoryStorage() {
  const items = new Map();
  return {
    getItem: (key) => (items.has(key) ? items.get(key) : null),
    setItem: (key, value) => items.set(key, String(value)),
  };
}

test('folded columns survive a filter save and filters survive a fold', async () => {
  globalThis.localStorage = /** @type {any} */ (memoryStorage());
  const prefs = await import(`${MODULE_URL}?collapse`);

  assert.deepStrictEqual(prefs.readCollapsedColumns('status'), []);
  prefs.storeCollapsedColumns('status', ['done']);
  prefs.storeTaskViewPrefs('board:status', {
    filterCat: 'drift',
    filterSource: '',
    starredOnly: false,
    sortOrder: null,
  });
  assert.deepStrictEqual(prefs.readCollapsedColumns('status'), ['done']);

  prefs.storeCollapsedColumns('status', ['done', 'todo']);
  assert.strictEqual(prefs.readTaskViewPrefs('board:status').filterCat, 'drift');

  const stored = JSON.parse(globalThis.localStorage.getItem('nodecal-task-view-prefs'));
  assert.deepStrictEqual(stored['board:status'].collapsed, ['done', 'todo']);
  // Other boards keep their own folds.
  assert.deepStrictEqual(prefs.readCollapsedColumns('priority'), []);
});

test('folded list sections are kept per grouping beside the list filters', async () => {
  globalThis.localStorage = /** @type {any} */ (memoryStorage());
  const prefs = await import(`${MODULE_URL}?sections`);

  prefs.storeCollapsedSections('category', new Set(['prosjekt']));
  prefs.storeTaskViewPrefs('date', {
    filterCat: 'drift',
    filterSource: '',
    starredOnly: false,
    sortOrder: null,
  });
  prefs.storeCollapsedSections('date', new Set(['overdue']));

  assert.deepStrictEqual([...prefs.readCollapsedSections('category')], ['prosjekt']);
  assert.deepStrictEqual([...prefs.readCollapsedSections('date')], ['overdue']);
  assert.deepStrictEqual([...prefs.readCollapsedSections('done')], []);
  assert.strictEqual(prefs.readTaskViewPrefs('category').filterCat, 'drift');
});
