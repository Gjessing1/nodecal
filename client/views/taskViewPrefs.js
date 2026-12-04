// The list has one set of controls; each kanban board remembers its own.
// Keep these view choices on this device, alongside the remembered layout.
const STORAGE_KEY = 'nodecal-task-view-prefs';
const SORT_ORDERS = new Set(['due', 'starred', 'priority', 'alpha', 'created', 'manual']);
/** @type {Record<string, any>|null} */
let cache = null;

/** @typedef {{filterCat: string, filterSource: string, starredOnly: boolean, sortOrder: string|null}} TaskViewPrefs */

/** @param {string} layout */
function preferenceKey(layout) {
  return layout.startsWith('board:') ? layout : 'list';
}

/** @returns {Record<string, any>} */
function readSaved() {
  if (cache) return cache;
  try {
    const value = JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}');
    cache = value && typeof value === 'object' && !Array.isArray(value) ? value : {};
  } catch {
    cache = {};
  }
  return cache;
}

/**
 * @param {string} layout
 * @returns {TaskViewPrefs}
 */
export function readTaskViewPrefs(layout) {
  const saved = readSaved()[preferenceKey(layout)] || {};
  return {
    filterCat: typeof saved.filterCat === 'string' ? saved.filterCat : '',
    filterSource: typeof saved.filterSource === 'string' ? saved.filterSource : '',
    starredOnly: saved.starredOnly === true,
    sortOrder: SORT_ORDERS.has(saved.sortOrder) ? saved.sortOrder : null,
  };
}

/**
 * @param {string} layout
 * @param {TaskViewPrefs} prefs
 */
export function storeTaskViewPrefs(layout, prefs) {
  // Merged, so a board's collapsed columns survive a filter or sort change.
  writeEntry(preferenceKey(layout), prefs);
}

/**
 * Column keys the reader has folded to a strip on this board (desktop).
 * @param {string} boardId
 * @returns {string[]}
 */
export function readCollapsedColumns(boardId) {
  const saved = readSaved()[`board:${boardId}`];
  if (!Array.isArray(saved?.collapsed)) return [];
  return saved.collapsed.filter((key) => typeof key === 'string');
}

/**
 * @param {string} boardId
 * @param {string[]} keys
 */
export function storeCollapsedColumns(boardId, keys) {
  writeEntry(`board:${boardId}`, { collapsed: keys });
}

// A list section's key is a category, a date or a fixed name like "overdue";
// date keys go stale, so only the most recent folds are kept.
const MAX_COLLAPSED_SECTIONS = 50;

/**
 * Section keys the reader has folded in one list grouping.
 * @param {string} grouping - 'date', 'category' or 'done'
 * @returns {Set<string>}
 */
export function readCollapsedSections(grouping) {
  const saved = readSaved().list?.collapsedSections?.[grouping];
  if (!Array.isArray(saved)) return new Set();
  return new Set(saved.filter((key) => typeof key === 'string'));
}

/**
 * @param {string} grouping
 * @param {Set<string>} keys
 */
export function storeCollapsedSections(grouping, keys) {
  const all = { ...readSaved().list?.collapsedSections };
  all[grouping] = [...keys].slice(-MAX_COLLAPSED_SECTIONS);
  writeEntry('list', { collapsedSections: all });
}

/**
 * @param {string} key
 * @param {Record<string, any>} patch
 */
function writeEntry(key, patch) {
  const saved = readSaved();
  saved[key] = { ...saved[key], ...patch };
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(saved));
  } catch {
    // Private mode or blocked storage: the cache still lasts this session.
  }
}
