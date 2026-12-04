import { state } from '../app/state.js';
import { buildTaskItem } from '../components/taskItem.js';
import {
  getAllCategories,
  groupTasksByCategory,
  priorityRank,
  taskSourceVisible,
} from '../app/taskUtils.js';
import { formatShortDate, localDateStr, sentenceCase } from '../app/utils.js';
import { mountTaskQuickAdd, syncTaskQuickAddBoardFilters } from '../components/taskQuickAdd.js';
import { renderTaskBoard } from './taskBoard.js';
import { compareManual } from '../app/manualOrder.js';
import { placedMove, taskOrderGroup } from '../app/boardOrder.js';
import { showBoardMoveMenu } from '../components/boardMoveMenu.js';
import { clearListDnd, initListDnd } from '../components/listDnd.js';
import { boardForLayout, readStoredLayout, storeLayout } from './taskLayout.js';
import { buildTaskToolbar } from './taskToolbar.js';
import { readTaskViewPrefs, storeTaskViewPrefs } from './taskViewPrefs.js';

// Category chips sit under the toolbar; the row disappears when there are none.
const CHIP_ROW_CLASSES =
  'tasks-chip-row flex shrink-0 items-center gap-xs overflow-x-auto px-md pb-xs [scrollbar-width:none] empty:hidden';
const LIST_CLASSES = 'tasks-list min-h-0 flex-1 overflow-y-auto pb-sm';
// The board scrolls itself in both directions; the list around it must not.
const BOARD_LIST_CLASSES = 'tasks-list min-h-0 flex-1 overflow-hidden';

// Persist filter state across renders so toggling a task doesn't reset UI state
const initialLayout = readStoredLayout();
const _persist = {
  showDone: false,
  groupBy: initialLayout,
  ...readTaskViewPrefs(initialLayout),
};
let refocusListTaskId = '';

/**
 * Render the tasks view.
 * @param {HTMLElement} container
 * @param {object} callbacks - { onComplete, onStar, onAdd, onEdit, onDelete }
 */
export function renderTasks(container, callbacks) {
  // A board removed in Settings cannot keep its filters active on the list.
  if (
    _persist.groupBy !== 'date' &&
    _persist.groupBy !== 'category' &&
    !boardForLayout(_persist.groupBy)
  ) {
    _persist.groupBy = 'date';
    Object.assign(_persist, readTaskViewPrefs('date'));
  }
  // Completing/starring a task re-renders the whole view — keep the reading position.
  const prevScrollTop = container.querySelector('.tasks-list')?.scrollTop || 0;
  container.innerHTML = '';

  const wrap = document.createElement('div');
  wrap.className = 'tasks-view flex h-full flex-col overflow-hidden';
  wrap.classList.toggle('is-board', !!boardForLayout(_persist.groupBy));

  function currentSort() {
    return _persist.sortOrder || state.config.taskSortOrder || 'due';
  }

  function rememberPrefs() {
    storeTaskViewPrefs(_persist.groupBy, {
      filterCat: _persist.filterCat,
      filterSource: _persist.filterSource,
      starredOnly: _persist.starredOnly,
      sortOrder: _persist.sortOrder,
    });
  }

  function quickAddOptions() {
    const board = boardForLayout(_persist.groupBy);
    if (!board) return {};
    const options = {
      getFilters: () => ({ source: _persist.filterSource, category: _persist.filterCat }),
    };
    if (board.columns === 'status' || board.lanes === 'status') {
      return { ...options, statusBoardId: board.id };
    }
    return options;
  }

  const toolbar = buildTaskToolbar({
    getState() {
      return {
        layout: _persist.groupBy,
        sortOrder: currentSort(),
        defaultSort: state.config.taskSortOrder || 'due',
        showDone: _persist.showDone,
        starredOnly: _persist.starredOnly,
        source: _persist.filterSource,
        isBoard: !!boardForLayout(_persist.groupBy),
      };
    },
    onLayout(layout) {
      _persist.groupBy = layout;
      storeLayout(layout);
      Object.assign(_persist, readTaskViewPrefs(layout));
      wrap.classList.toggle('is-board', !!boardForLayout(layout));
      rerender();
      if (callbacks.onAdd) mountTaskQuickAdd(callbacks, quickAddOptions());
    },
    onSort(order) {
      _persist.sortOrder = order;
      rememberPrefs();
      rerender();
    },
    onFilter(patch) {
      if (patch.showDone !== undefined) _persist.showDone = patch.showDone;
      if (patch.starredOnly !== undefined) _persist.starredOnly = patch.starredOnly;
      if (patch.source !== undefined) _persist.filterSource = patch.source;
      rememberPrefs();
      rerender();
    },
  });

  // ── Category chips ──────────────────────────────────────────
  const catFilterRow = document.createElement('div');
  catFilterRow.className = CHIP_ROW_CLASSES;
  catFilterRow.setAttribute('role', 'group');
  catFilterRow.setAttribute('aria-label', 'Category');

  function buildCatFilter() {
    catFilterRow.innerHTML = '';
    const hidden = state.config.hiddenCategories || [];
    const sourceVisible = state.tasks.filter((t) => taskSourceVisible(t, state.hiddenCalendars));
    const allCats = getAllCategories(sourceVisible).filter((c) => !hidden.includes(c));
    if (!allCats.length && !_persist.filterCat) return;

    catFilterRow.appendChild(buildCategoryChip('All', !_persist.filterCat, ''));
    for (const cat of allCats) {
      catFilterRow.appendChild(buildCategoryChip(cat, _persist.filterCat === cat, cat));
    }
  }

  function buildCategoryChip(label, pressed, value) {
    const chip = document.createElement('button');
    chip.type = 'button';
    chip.className = 'tasks-filter-chip';
    chip.setAttribute('aria-pressed', String(pressed));
    // Sentence case like the board's column headings; stored categories stay lowercase.
    chip.textContent = sentenceCase(label);
    chip.addEventListener('click', function pickCategory() {
      _persist.filterCat = _persist.filterCat === value ? '' : value;
      rememberPrefs();
      rerender();
    });
    return chip;
  }

  // ── Task list ───────────────────────────────────────────────
  const list = document.createElement('div');
  list.className = LIST_CLASSES;

  function refreshList() {
    renderList(
      list,
      { showDone: _persist.showDone, starredOnly: _persist.starredOnly },
      currentSort(),
      _persist.groupBy,
      _persist.filterCat,
      _persist.filterSource,
      callbacks,
    );
  }

  function rerender() {
    buildCatFilter();
    toolbar.update();
    syncTaskQuickAddBoardFilters();
    refreshList();
  }

  buildCatFilter();
  refreshList();

  wrap.appendChild(toolbar.element);
  wrap.appendChild(catFilterRow);
  wrap.appendChild(list);
  container.appendChild(wrap);
  // Browser clamps to the new content height if the list got shorter.
  if (prevScrollTop) list.scrollTop = prevScrollTop;

  if (callbacks.onAdd) mountTaskQuickAdd(callbacks, quickAddOptions());
}

// ── List rendering ─────────────────────────────────────────

function renderList(
  container,
  filterState,
  sortOrder,
  groupBy,
  filterCat,
  filterSource,
  callbacks,
) {
  clearListDnd(container);
  container.innerHTML = '';
  const board = boardForLayout(groupBy);
  if (board) {
    container.className = BOARD_LIST_CLASSES;
  } else {
    container.className = LIST_CLASSES;
  }

  const hidden = state.config.hiddenCategories || [];
  // Tasks from calendars deactivated in the current profile are not surfaced.
  const sourceVisibleTasks = state.tasks.filter((t) => taskSourceVisible(t, state.hiddenCalendars));
  let visibleTasks = sourceVisibleTasks;
  // Starred, category and source chips narrow every layout alike (AND).
  if (filterState.starredOnly) visibleTasks = visibleTasks.filter((t) => t.important);
  if (filterCat)
    visibleTasks = visibleTasks.filter((t) => (t.categories || []).includes(filterCat));
  if (filterSource) visibleTasks = visibleTasks.filter((t) => t.source === filterSource);

  if (board) {
    // The board decides which completed tasks it shows (a status board's Done column).
    const ordered = sortOrder === 'manual';
    renderTaskBoard(
      container,
      sortTasks(visibleTasks, sortOrder),
      board,
      callbacks,
      ordered,
      sourceVisibleTasks,
      { source: filterSource, category: filterCat },
    );
    return;
  }

  let tasks;
  if (filterState.showDone) {
    // "Done" mode: show ONLY completed tasks, newest completion first
    tasks = visibleTasks.filter((t) => t.status === 'COMPLETED');
    if (sortOrder === 'manual') tasks = sortTasks(tasks, sortOrder);
    else tasks = [...tasks].sort((a, b) => (b.completed || '').localeCompare(a.completed || ''));
  } else {
    tasks = visibleTasks.filter((t) => t.status !== 'COMPLETED');
    tasks = sortTasks(tasks, sortOrder);
  }

  if (filterState.showDone) {
    renderByCompletionGroups(container, tasks, callbacks, sortOrder === 'manual');
  } else if (groupBy === 'category') {
    renderByCategoryGroups(container, tasks, hidden, callbacks, sortOrder === 'manual');
  } else {
    renderByDateGroups(container, tasks, callbacks, sortOrder === 'manual');
  }
}

function renderByDateGroups(container, tasks, callbacks, ordered) {
  const today = localDateStr(new Date());
  const tomorrow = localDateStr(new Date(Date.now() + 86400000));

  const overdue = [];
  const todayItems = [];
  const tomorrowItems = [];
  const byDate = new Map();
  const noDue = [];

  for (const task of tasks) {
    if (!task.due) {
      noDue.push(task);
    } else if (task.due < today) {
      overdue.push(task);
    } else if (task.due === today) {
      todayItems.push(task);
    } else if (task.due === tomorrow) {
      tomorrowItems.push(task);
    } else {
      if (!byDate.has(task.due)) byDate.set(task.due, []);
      byDate.get(task.due).push(task);
    }
  }

  const groups = [];
  if (overdue.length)
    groups.push({ key: 'overdue', label: 'Overdue', overdue: true, items: overdue });
  if (todayItems.length)
    groups.push({ key: 'today', label: `Today · ${formatDateHeader(today)}`, items: todayItems });
  if (tomorrowItems.length)
    groups.push({
      key: 'tomorrow',
      label: `Tomorrow · ${formatDateHeader(tomorrow)}`,
      items: tomorrowItems,
    });
  for (const [date, items] of [...byDate.entries()].sort()) {
    groups.push({ key: date, label: formatDateHeader(date), items });
  }
  if (noDue.length) groups.push({ key: 'none', label: 'No due date', items: noDue });

  renderGroups(container, groups, callbacks, tasks.length, false, ordered);
}

function renderByCompletionGroups(container, tasks, callbacks, ordered) {
  const byDate = new Map();
  const noDate = [];
  for (const task of tasks) {
    const dateStr = task.completed ? task.completed.slice(0, 10) : null;
    if (!dateStr) {
      noDate.push(task);
      continue;
    }
    if (!byDate.has(dateStr)) byDate.set(dateStr, []);
    byDate.get(dateStr).push(task);
  }
  const groups = [];
  for (const [date, items] of [...byDate.entries()].sort().reverse()) {
    groups.push({ key: date, label: formatDateHeader(date), items });
  }
  if (noDate.length) groups.push({ key: 'none', label: 'No completion date', items: noDate });
  renderGroups(container, groups, callbacks, tasks.length, true, ordered);
}

function renderByCategoryGroups(container, tasks, hidden, callbacks, ordered) {
  const grouped = groupTasksByCategory(tasks, hidden);
  const groups = [];
  for (const [key, items] of grouped) {
    groups.push({
      key: key || '__none__',
      label: key ? sentenceCase(key) : 'Uncategorized',
      category: key,
      items,
    });
  }
  renderGroups(container, groups, callbacks, tasks.length, true, ordered);
}

function renderGroups(container, groups, callbacks, totalCount, showDue = false, ordered = false) {
  let isEmpty = true;
  const canMove = ordered && !!callbacks.onBoardMove;
  const itemsBySection = new Map();
  for (const group of groups) {
    if (!group.items.length) continue;
    isEmpty = false;
    const section = document.createElement('section');
    section.className = 'tasks-section';

    const heading = document.createElement('h3');
    heading.className = 'tasks-section-heading' + (group.overdue ? ' is-overdue' : '');
    const label = document.createElement('span');
    label.textContent = group.label;
    const count = document.createElement('span');
    count.className = 'tasks-section-count';
    count.textContent = String(group.items.length);
    heading.append(label, count);
    section.appendChild(heading);

    const ul = document.createElement('ul');
    ul.className = 'task-list-group list-none';
    itemsBySection.set(ul, group.items);
    for (let position = 0; position < group.items.length; position++) {
      const task = group.items[position];
      const orderGroup = canMove ? taskOrderGroup(task, group.items, position) : null;
      ul.appendChild(
        buildTaskItem(task, {
          onComplete: callbacks.onComplete ? (t) => callbacks.onComplete(t) : null,
          onStar: callbacks.onStar ? (t) => callbacks.onStar(t) : null,
          onClick: callbacks.onEdit ? (t) => callbacks.onEdit(t) : null,
          onSnooze: callbacks.onSnooze ? (t) => callbacks.onSnooze(t) : null,
          onMove: orderGroup
            ? (t) =>
                showBoardMoveMenu(t, [orderGroup], async function moveFromMenu(target) {
                  refocusListTaskId = t.id;
                  try {
                    await callbacks.onBoardMove(t, target.changes, target.shifts || []);
                  } finally {
                    setTimeout(() => (refocusListTaskId = ''), 0);
                  }
                })
            : null,
          showDue,
          // The heading already names the category, so its badge would repeat it.
          hideCategory: group.category || '',
        }),
      );
    }
    section.appendChild(ul);
    container.appendChild(section);
  }

  if (isEmpty) {
    const empty = document.createElement('p');
    empty.className = 'px-md py-xl text-center text-md text-text-muted';
    empty.textContent = totalCount ? 'All done! ✓' : 'No tasks yet — add one below.';
    container.appendChild(empty);
  }
  if (canMove) {
    initListDnd(container, function dropInSection(id, section, index) {
      const items = itemsBySection.get(section);
      const task = items?.find((item) => item.id === id);
      if (!task) return;
      const { changes, shifts } = placedMove({}, task, items, index);
      if (Object.keys(changes).length || shifts.length)
        callbacks.onBoardMove(task, changes, shifts);
    });
  }
  if (refocusListTaskId) {
    setTimeout(function restoreListFocus() {
      if (document.activeElement && document.activeElement !== document.body) return;
      for (const button of container.querySelectorAll('.task-list-move')) {
        const move = /** @type {HTMLElement} */ (button);
        if (move.closest('li')?.dataset.id === refocusListTaskId) {
          move.focus();
          break;
        }
      }
    }, 0);
  }
}

function sortTasks(tasks, order) {
  const copy = [...tasks];
  if (order === 'alpha') return copy.sort((a, b) => a.title.localeCompare(b.title));
  if (order === 'created')
    return copy.sort((a, b) => (a.createdAt || '').localeCompare(b.createdAt || ''));
  // Shared with Tasks.org; set by reordering a board or list.
  if (order === 'manual') return copy.sort(compareManual);
  if (order === 'starred') {
    return copy.sort((a, b) => {
      if (a.important && !b.important) return -1;
      if (!a.important && b.important) return 1;
      return compareDue(a, b);
    });
  }
  if (order === 'priority') {
    return copy.sort(
      (a, b) => priorityRank(a.priority) - priorityRank(b.priority) || compareDue(a, b),
    );
  }
  return copy.sort(compareDue);
}

/** Earliest due first; tasks without a due date last. */
function compareDue(a, b) {
  if (a.due && b.due) return a.due.localeCompare(b.due);
  if (a.due) return -1;
  if (b.due) return 1;
  return 0;
}

// ── Utilities ──────────────────────────────────────────────

function formatDateHeader(dateStr) {
  const d = new Date(dateStr + 'T00:00:00');
  const weekday = d.toLocaleDateString('en-US', { weekday: 'short' });
  return `${weekday} ${formatShortDate(d, state.config.dateFormat || 'dmy')}`;
}
