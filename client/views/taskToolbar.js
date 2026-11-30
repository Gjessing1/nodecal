import { state } from '../app/state.js';
import { icon } from '../components/icons.js';
import { showDropdownMenu } from '../components/dropdownMenu.js';
import { layoutOptions } from './taskLayout.js';

// One toolbar for the list and every board: the view selector on the left,
// filter and sort as icon menus on the right. Search lives in the app bar.

const SORT_OPTIONS = [
  { value: 'due', label: 'Due date' },
  { value: 'starred', label: 'Starred first' },
  { value: 'priority', label: 'Priority' },
  { value: 'alpha', label: 'A–Z' },
  { value: 'created', label: 'Created' },
  { value: 'manual', label: 'Manual' },
];

/**
 * @typedef {object} ToolbarState
 * @property {string} layout
 * @property {string} sortOrder
 * @property {string} defaultSort
 * @property {boolean} showDone
 * @property {boolean} starredOnly
 * @property {string} source
 * @property {boolean} isBoard
 */

/**
 * @typedef {object} FilterPatch
 * @property {boolean} [showDone]
 * @property {boolean} [starredOnly]
 * @property {string} [source]
 */

/**
 * @param {{ getState: () => ToolbarState, onLayout: (layout: string) => void,
 *   onSort: (order: string) => void, onFilter: (patch: FilterPatch) => void }} opts
 * @returns {{ element: HTMLElement, update: () => void }}
 */
export function buildTaskToolbar({ getState, onLayout, onSort, onFilter }) {
  const bar = document.createElement('div');
  bar.className = 'tasks-toolbar';

  const viewButton = document.createElement('button');
  viewButton.type = 'button';
  viewButton.className = 'tasks-view-select';
  viewButton.setAttribute('aria-haspopup', 'menu');
  viewButton.setAttribute('aria-expanded', 'false');
  const viewIcon = document.createElement('span');
  viewIcon.className = 'flex shrink-0 text-icon-muted';
  const viewLabel = document.createElement('span');
  viewLabel.className = 'min-w-0 truncate';
  const caret = document.createElement('span');
  caret.className = 'flex shrink-0 text-icon-muted';
  caret.innerHTML = icon('expand_more', 'symbol-small');
  viewButton.append(viewIcon, viewLabel, caret);
  viewButton.addEventListener('click', function openViewMenu() {
    const current = getState().layout;
    const options = layoutOptions();
    const toItem = function layoutItem(option) {
      return {
        label: option.label,
        symbol: option.symbol,
        kind: /** @type {const} */ ('radio'),
        checked: option.value === current,
        onSelect() {
          if (option.value !== getState().layout) onLayout(option.value);
        },
      };
    };
    showDropdownMenu(
      viewButton,
      [
        { title: 'List', items: options.filter((o) => o.kind === 'list').map(toItem) },
        { title: 'Kanban', items: options.filter((o) => o.kind === 'kanban').map(toItem) },
      ],
      { label: 'View' },
    );
  });

  const filterButton = buildToolButton('filter_alt', 'Filter tasks');
  filterButton.addEventListener('click', function openFilterMenu() {
    showDropdownMenu(filterButton, filterSections(getState(), onFilter), { label: 'Filter' });
  });

  const sortButton = buildToolButton('swap_vert', 'Sort tasks');
  sortButton.addEventListener('click', function openSortMenu() {
    const current = getState().sortOrder;
    const items = [];
    for (const option of SORT_OPTIONS) {
      items.push({
        label: option.label,
        kind: /** @type {const} */ ('radio'),
        checked: option.value === current,
        onSelect() {
          onSort(option.value);
        },
      });
    }
    showDropdownMenu(sortButton, [{ title: 'Sort by', items }], { label: 'Sort' });
  });

  const tools = document.createElement('div');
  tools.className = 'ml-auto flex shrink-0 items-center';
  tools.append(filterButton, sortButton);
  bar.append(viewButton, tools);

  function update() {
    const current = getState();
    let option = layoutOptions()[0];
    for (const candidate of layoutOptions()) {
      if (candidate.value === current.layout) option = candidate;
    }
    viewIcon.innerHTML = icon(option.symbol, 'symbol-small');
    viewLabel.textContent = option.label;
    viewButton.setAttribute('aria-label', `View: ${option.label}`);

    const filtering =
      current.starredOnly || !!current.source || (current.showDone && !current.isBoard);
    markActive(filterButton, filtering, 'Filter tasks');
    markActive(sortButton, current.sortOrder !== current.defaultSort, 'Sort tasks');
  }
  update();

  return { element: bar, update };
}

/**
 * @param {ToolbarState} current
 * @param {(patch: FilterPatch) => void} onFilter
 * @returns {import('../components/dropdownMenu.js').MenuSection[]}
 */
function filterSections(current, onFilter) {
  // Local copies so successive checkbox taps in one visit toggle from the
  // value they last set, not the value the menu opened with.
  let starredOnly = current.starredOnly;
  let showDone = current.showDone;
  const show = [
    {
      label: 'Starred only',
      symbol: 'star',
      kind: /** @type {const} */ ('checkbox'),
      checked: starredOnly,
      onSelect() {
        starredOnly = !starredOnly;
        onFilter({ starredOnly });
      },
    },
  ];
  // A board has its own Done column; the list's done-only mode does not apply.
  if (!current.isBoard) {
    show.push({
      label: 'Done',
      symbol: 'check_circle',
      kind: 'checkbox',
      checked: showDone,
      onSelect() {
        showDone = !showDone;
        onFilter({ showDone });
      },
    });
  }

  // Only sources whose calendar is active in the current profile — a calendar
  // hidden via the drawer or profile hides its tasks too.
  const sources = (state.taskSources || []).filter((s) => !state.hiddenCalendars.has(s.url));
  const sourceItems = [];
  if (sources.length > 1 || current.source) {
    sourceItems.push({
      label: 'All sources',
      kind: /** @type {const} */ ('radio'),
      checked: !current.source,
      onSelect() {
        onFilter({ source: '' });
      },
    });
    for (const source of sources) {
      sourceItems.push({
        label: source.name || source.url,
        kind: /** @type {const} */ ('radio'),
        checked: current.source === source.url,
        onSelect() {
          onFilter({ source: source.url });
        },
      });
    }
  }
  return [
    { title: 'Show', items: show },
    { title: 'Source', items: sourceItems },
  ];
}

/**
 * An icon-only control: a 48px touch target around a small glyph.
 * @param {string} symbol
 * @param {string} label
 */
function buildToolButton(symbol, label) {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'tasks-tool-button';
  button.setAttribute('aria-haspopup', 'menu');
  button.setAttribute('aria-expanded', 'false');
  button.setAttribute('aria-label', label);
  button.title = label;
  button.innerHTML = icon(symbol);
  const dot = document.createElement('span');
  dot.className = 'tasks-tool-dot';
  dot.setAttribute('aria-hidden', 'true');
  button.appendChild(dot);
  return button;
}

/**
 * @param {HTMLElement} button
 * @param {boolean} active
 * @param {string} label
 */
function markActive(button, active, label) {
  button.classList.toggle('is-active', active);
  button.setAttribute('aria-label', active ? `${label} (active)` : label);
}
