import { state } from '../app/state.js';
import { boardsFromConfig } from '../app/boardModel.js';

// The Tasks view's view selector picks one of the list groupings ('date', shown
// as Agenda, or 'category') or a kanban board ('board:<id>').

// The one view choice kept across launches: someone who works from a board
// should not land back in the list every time the app opens.
const LAYOUT_STORAGE_KEY = 'nodecal-tasks-layout';
const BOARD_PREFIX = 'board:';

/**
 * @typedef {object} LayoutOption
 * @property {string} value - 'date', 'category' or 'board:<id>'
 * @property {string} label
 * @property {string} symbol
 * @property {'list'|'kanban'} kind
 */

/**
 * Every layout the view selector offers: the two list groupings, then each
 * board. Read fresh each time the menu opens so a board added or renamed in
 * Settings shows up without a reload.
 * @returns {LayoutOption[]}
 */
export function layoutOptions() {
  // 'date' stays the stored value so a layout remembered before the rename still loads.
  /** @type {LayoutOption[]} */
  const options = [
    { value: 'date', label: 'Agenda', symbol: 'event_note', kind: 'list' },
    { value: 'category', label: 'By category', symbol: 'format_list_bulleted', kind: 'list' },
  ];
  for (const board of boardsFromConfig(state.config)) {
    options.push({
      value: BOARD_PREFIX + board.id,
      label: board.name,
      symbol: 'view_kanban',
      kind: 'kanban',
    });
  }
  return options;
}

/**
 * The board a layout value names, or null for the list groupings.
 * @param {string} layout
 * @returns {import('../app/boardBuckets.js').TaskBoard|null}
 */
export function boardForLayout(layout) {
  if (!layout.startsWith(BOARD_PREFIX)) return null;
  const id = layout.slice(BOARD_PREFIX.length);
  for (const board of boardsFromConfig(state.config)) {
    if (board.id === id) return board;
  }
  return null;
}

/** @returns {string} */
export function readStoredLayout() {
  try {
    return localStorage.getItem(LAYOUT_STORAGE_KEY) || 'date';
  } catch {
    return 'date';
  }
}

/** @param {string} layout */
export function storeLayout(layout) {
  try {
    localStorage.setItem(LAYOUT_STORAGE_KEY, layout);
  } catch {
    // Private mode or blocked storage: the choice just lasts this session.
  }
}
