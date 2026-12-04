import { state } from '../app/state.js';
import { todayStr } from '../app/dayWindow.js';
import { buildBoard, DONE_WINDOW_DAYS } from '../app/boardModel.js';
import { dropChanges } from '../app/boardMoves.js';
import { bucketDraft, moveGroups } from '../app/boardActions.js';
import { placedMove } from '../app/boardOrder.js';
import { buildTaskCard } from '../components/taskCard.js';
import { buildColumnFootAdd, buildColumnHead, buildLaneHead } from '../components/boardHeads.js';
import { buildBoardJumpBar } from '../components/boardJumpBar.js';
import { showBoardMoveMenu } from '../components/boardMoveMenu.js';
import { initBoardDnd } from '../components/boardDnd.js';
import { addCollapseToggle, collapseCell, columnTracks } from '../components/boardCollapse.js';
import { readCollapsedColumns, storeCollapsedColumns } from './taskViewPrefs.js';

/**
 * @typedef {import('../app/state.js').Task} Task
 * @typedef {import('../app/boardBuckets.js').TaskBoard} TaskBoard
 * @typedef {import('../app/boardBuckets.js').BoardContext} BoardContext
 * @typedef {import('../app/boardBuckets.js').BoardPlace} BoardPlace
 * @typedef {import('../app/boardModel.js').BoardLayout} BoardLayout
 */

// Every drop, star or completion rebuilds the board. These keep the reader's
// place across that: where each board was scrolled to, which lanes are folded,
// and which card a menu move should hand keyboard focus back to.
/** @type {Map<string, {left: number, top: number}>} */
const scrollByBoard = new Map();
/** @type {Set<string>} */
const foldedLanes = new Set();
let refocusTaskId = '';

/** @returns {BoardContext} */
function boardContext() {
  return {
    today: todayStr(state.config.timezone),
    hiddenCategories: state.config.hiddenCategories || [],
    sources: (state.taskSources || []).filter((s) => !state.hiddenCalendars.has(s.url)),
  };
}

/**
 * Render tasks as a kanban board: a header row of columns, then one row of
 * cells per swim lane (a single unlabelled row when the board has no lanes).
 * @param {HTMLElement} container
 * @param {Task[]} tasks - already filtered and sorted by the tasks view
 * @param {TaskBoard} board
 * @param {Record<string, Function|null>} callbacks - onComplete, onStar, onEdit,
 *   onBoardMove(task, changes, shifts), onBoardAdd
 * @param {boolean} ordered - tasks are in manual order, so a card's place in its
 *   cell can be changed and is kept
 * @param {Task[]} [bucketTasks=tasks] - source-visible tasks before search and filters
 * @param {{source: string, category: string}} [viewFilters]
 */
export function renderTaskBoard(
  container,
  tasks,
  board,
  callbacks,
  ordered,
  bucketTasks = tasks,
  viewFilters = { source: '', category: '' },
) {
  const ctx = boardContext();
  const layout = buildBoard(tasks, board, ctx, bucketTasks);
  const hiddenFields = board.lanes ? [board.columns, board.lanes] : [board.columns];

  const shell = document.createElement('div');
  shell.className = 'task-board-shell';

  const el = document.createElement('div');
  el.className =
    'task-board' +
    (board.lanes ? '' : ' task-board-unlaned') +
    (board.columns === 'status' ? ' task-board-status' : '');
  el.style.setProperty('--board-columns', String(layout.columns.length));
  const collapsedColumns = new Set(readCollapsedColumns(board.id));
  el.style.setProperty('--board-tracks', columnTracks(layout.columns, collapsedColumns));

  function rerenderBoard() {
    shell.remove();
    renderTaskBoard(container, tasks, board, callbacks, ordered, bucketTasks, viewFilters);
  }

  /**
   * The card's overflow: star or unstar, then every place it can move to.
   * @param {Task} task
   * @param {import('../app/boardActions.js').MoveGroup[]} groups
   */
  function openCardMenu(task, groups) {
    const actions = [];
    if (callbacks.onStar) {
      actions.push({
        label: task.important ? 'Remove star' : 'Star',
        symbol: 'star',
        onPick() {
          callbacks.onStar(task);
        },
      });
    }
    showBoardMoveMenu(
      task,
      groups,
      async function moveTo(target) {
        refocusTaskId = task.id;
        try {
          await callbacks.onBoardMove(task, target.changes, target.shifts || []);
        } finally {
          // The last re-render restores focus on its next frame; clear after that.
          requestAnimationFrame(function stopRefocusing() {
            refocusTaskId = '';
          });
        }
      },
      actions,
    );
  }

  const jumpColumns = [];
  /** @type {Map<string, () => void>} */
  const columnAdds = new Map();
  /** @type {Map<string, number>} */
  const columnCounts = new Map();
  for (const [columnIndex, column] of layout.columns.entries()) {
    let hint = '';
    if (column.key === 'done' && board.columns === 'status') {
      hint = `Completed in the last ${DONE_WINDOW_DAYS} days`;
    }
    const onAdd = addHandler(board.columns, column.key, ctx, callbacks, viewFilters);
    if (onAdd) columnAdds.set(column.key, onAdd);
    const count = columnCount(layout, column.key);
    columnCounts.set(column.key, count);
    const head = buildColumnHead(column.label, count, { hint, onAdd });
    addCollapseToggle(
      head,
      column.label,
      collapsedColumns.has(column.key),
      function toggleColumn() {
        if (collapsedColumns.has(column.key)) collapsedColumns.delete(column.key);
        else collapsedColumns.add(column.key);
        storeCollapsedColumns(board.id, [...collapsedColumns]);
        rerenderBoard();
        // The button was rebuilt; keep keyboard focus on the same column's toggle.
        const toggles = container.querySelectorAll('.task-board-collapse');
        /** @type {HTMLElement|undefined} */ (toggles[columnIndex])?.focus();
      },
    );
    el.appendChild(head);
    jumpColumns.push({ key: column.key, label: column.label, count, head });
  }
  const jumpBar = buildBoardJumpBar(el, jumpColumns, board.columns === 'status');
  shell.appendChild(jumpBar.element);
  for (const lane of layout.lanes) {
    const foldKey = `${board.id}\n${lane.key}`;
    const folded = foldedLanes.has(foldKey);
    if (board.lanes) {
      el.appendChild(
        buildLaneHead(lane.label, laneCount(layout, lane.key), {
          folded,
          onToggle: function toggleLane() {
            if (folded) foldedLanes.delete(foldKey);
            else foldedLanes.add(foldKey);
            rerenderBoard();
          },
          onAdd: addHandler(board.lanes, lane.key, ctx, callbacks, viewFilters),
        }),
      );
    }
    if (folded) continue;
    for (const column of layout.columns) {
      const cell = document.createElement('div');
      cell.className = 'task-board-cell';
      cell.dataset.lane = lane.key;
      cell.dataset.column = column.key;
      if (collapsedColumns.has(column.key)) {
        collapseCell(cell, column.label, columnCounts.get(column.key) || 0);
      }
      /** @type {BoardPlace} */
      const place = { lane: lane.key, column: column.key };
      for (const task of layout.cells.get(lane.key).get(column.key)) {
        let groups = [];
        if (callbacks.onBoardMove) groups = moveGroups(board, layout, task, ctx, ordered, place);
        let onMore = null;
        if (callbacks.onStar || groups.length) {
          onMore = function openCardMenuHere() {
            openCardMenu(task, groups);
          };
        }
        cell.appendChild(
          buildTaskCard(task, {
            onComplete: callbacks.onComplete,
            onStar: callbacks.onStar,
            onClick: callbacks.onEdit,
            onMore,
            hiddenFields,
          }),
        );
      }
      // Only without lanes: a lane's cell would also need the lane's prefill.
      const footAdd = columnAdds.get(column.key);
      if (!board.lanes && footAdd) cell.appendChild(buildColumnFootAdd(column.label, footAdd));
      el.appendChild(cell);
    }
  }
  shell.appendChild(el);
  container.appendChild(shell);
  // The tasks view builds its list before attaching it, and a detached board
  // has no layout to scroll or focus, so wait until it is on the page.
  if (el.isConnected) {
    restorePlace(el, board);
    jumpBar.update();
  } else {
    requestAnimationFrame(function restoreOnceAttached() {
      restorePlace(el, board);
      jumpBar.update();
    });
  }

  el.addEventListener(
    'scroll',
    function rememberScroll() {
      scrollByBoard.set(board.id, { left: el.scrollLeft, top: el.scrollTop });
      jumpBar.update();
    },
    { passive: true },
  );

  if (!callbacks.onBoardMove) return;
  /** @param {string} id */
  function findTask(id) {
    for (const task of tasks) {
      if (task.id === id) return task;
    }
    return null;
  }
  initBoardDnd(el, {
    ordered,
    jumpBar: jumpBar.element,
    canDropColumn(id, columnKey, origin) {
      const task = findTask(id);
      const from = cellPlace(origin);
      if (!task || from.column === columnKey) return false;
      return dropChanges(board, task, from.lane, columnKey, ctx, from) !== null;
    },
    onDropColumn(id, columnKey, origin) {
      const task = findTask(id);
      if (!task) return;
      const from = cellPlace(origin);
      let changes = dropChanges(board, task, from.lane, columnKey, ctx, from);
      if (!changes) return;
      /** @type {import('../app/manualOrder.js').OrderWrite[]} */
      let shifts = [];
      if (ordered) {
        const cellTasks = layout.cells.get(from.lane)?.get(columnKey);
        if (cellTasks)
          ({ changes, shifts } = placedMove(changes, task, cellTasks, cellTasks.length));
      }
      callbacks.onBoardMove(task, changes, shifts);
    },
    canDrop(id, cell, origin) {
      const task = findTask(id);
      if (!task) return false;
      const from = cellPlace(origin);
      return dropChanges(board, task, cell.dataset.lane, cell.dataset.column, ctx, from) !== null;
    },
    onDrop(id, cell, index, origin) {
      const task = findTask(id);
      if (!task) return;
      const from = cellPlace(origin);
      let changes = dropChanges(board, task, cell.dataset.lane, cell.dataset.column, ctx, from);
      if (!changes) return;
      /** @type {import('../app/manualOrder.js').OrderWrite[]} */
      let shifts = [];
      if (ordered) {
        const cellTasks = layout.cells.get(cell.dataset.lane).get(cell.dataset.column);
        ({ changes, shifts } = placedMove(changes, task, cellTasks, index));
      }
      if (Object.keys(changes).length || shifts.length) {
        callbacks.onBoardMove(task, changes, shifts);
      }
    },
  });
}

/**
 * Put the scroll position back and, after a menu move, focus the moved card in
 * its new cell (which scrolls it into view). Focus is only taken back from the
 * page body — where it falls when the old card was removed — never from
 * wherever the user has since moved it.
 * @param {HTMLElement} el
 * @param {TaskBoard} board
 */
function restorePlace(el, board) {
  if (!el.isConnected) return;
  const saved = scrollByBoard.get(board.id);
  if (saved) {
    el.scrollLeft = saved.left;
    el.scrollTop = saved.top;
  }
  if (!refocusTaskId) return;
  const active = document.activeElement;
  if (active && active !== document.body) return;
  for (const card of el.querySelectorAll('.task-card')) {
    const cardEl = /** @type {HTMLElement} */ (card);
    if (cardEl.dataset.id === refocusTaskId) {
      cardEl.focus();
      return;
    }
  }
}

/**
 * @param {HTMLElement} cell
 * @returns {BoardPlace}
 */
function cellPlace(cell) {
  return { lane: cell.dataset.lane || '', column: cell.dataset.column || '' };
}

/**
 * The "+" handler for a bucket, or null where a new task has no clear place.
 * @param {import('../app/boardBuckets.js').BoardField} field
 * @param {string} key
 * @param {BoardContext} ctx
 * @param {Record<string, Function|null>} callbacks
 * @param {{source: string, category: string}} viewFilters
 * @returns {(() => void)|null}
 */
function addHandler(field, key, ctx, callbacks, viewFilters) {
  if (!callbacks.onBoardAdd) return null;
  const draft = bucketDraft(field, key, ctx, viewFilters);
  if (!draft) return null;
  return function addToBucket() {
    callbacks.onBoardAdd(draft);
  };
}

/**
 * Tasks, not cards: a task shown under every category lane is still one task
 * in its column.
 * @param {BoardLayout} layout
 * @param {string} columnKey
 */
function columnCount(layout, columnKey) {
  const ids = new Set();
  for (const row of layout.cells.values()) {
    for (const task of row.get(columnKey)) ids.add(task.id);
  }
  return ids.size;
}

/**
 * @param {BoardLayout} layout
 * @param {string} laneKey
 */
function laneCount(layout, laneKey) {
  const ids = new Set();
  for (const tasks of layout.cells.get(laneKey).values()) {
    for (const task of tasks) ids.add(task.id);
  }
  return ids.size;
}
