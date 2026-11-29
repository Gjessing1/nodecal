import { layoutWeekRow } from './monthRow.js';

// Read the cell's vertical budget from month.css so the layout counts actual rows.

/**
 * @typedef {object} CellMetrics
 * @property {(gridHeight: number) => number} rowHeight - one week row's height
 * @property {number} padY
 * @property {number} dateRow
 * @property {number} chipH
 * @property {number} chipGap
 * @property {number} moreH
 * @property {number} taskH
 */

/**
 * @param {HTMLElement} grid - a laid-out .month-grid
 * @param {number} weekCount
 * @returns {CellMetrics}
 */
export function readCellMetrics(grid, weekCount) {
  const css = getComputedStyle(grid);
  /** @param {string} name */
  function px(name) {
    return parseFloat(css.getPropertyValue(name)) || 0;
  }
  const rowMin = px('--month-row-min');
  return {
    rowHeight(gridHeight) {
      // Mirrors grid-template-rows: equal rows that never go under the floor.
      return Math.max(rowMin, gridHeight / weekCount);
    },
    padY: px('--month-cell-pad-y'),
    dateRow: px('--month-date-row'),
    chipH: px('--month-chip-h'),
    chipGap: px('--month-chip-gap'),
    moreH: px('--month-more-h'),
    taskH: px('--month-task-h'),
  };
}

/**
 * Chip rows that fit in one cell of a week row.
 * @param {CellMetrics} m
 * @param {number} rowHeight
 * @param {boolean} hasTasks - some cell in the row shows a task pill
 * @param {boolean} needsMore - the row has to make room for a "+N" line
 * @returns {number} at least 1, so a cramped grid still shows something
 */
function chipRowsFor(m, rowHeight, hasTasks, needsMore) {
  // The cell's bottom border is part of the row track's height.
  let room = rowHeight - 2 * m.padY - 1 - m.dateRow;
  if (hasTasks) room -= m.taskH + m.chipGap;
  // The last chip keeps its gap when the line follows it.
  if (needsMore) room -= m.moreH + m.chipGap;
  // n chips take n heights and n - 1 gaps; the last chip's gap is dropped in CSS.
  const rows = Math.floor((room + m.chipGap) / (m.chipH + m.chipGap));
  return Math.max(1, rows);
}

/**
 * Reserve footer space only in cells that show a task or an overflow count.
 * @param {string[]} dayStrs
 * @param {any[]} events
 * @param {any[][]} tasksByDay
 * @param {CellMetrics} metrics
 * @param {number} rowHeight
 */
export function fitWeekRow(dayStrs, events, tasksByDay, metrics, rowHeight) {
  const limits = tasksByDay.map((tasks) =>
    chipRowsFor(metrics, rowHeight, tasks.length > 0, false),
  );
  const overflowLimits = tasksByDay.map((tasks) =>
    chipRowsFor(metrics, rowHeight, tasks.length > 0, true),
  );

  // A span removed from one day is removed from every cell it crosses. Refit
  // when that gives another cell a footer. Each cell's limit can shrink once.
  while (true) {
    const layouts = layoutWeekRow(dayStrs, events, limits);
    let refit = false;
    for (let i = 0; i < layouts.length; i++) {
      if (layouts[i].hidden && limits[i] > overflowLimits[i]) {
        limits[i] = overflowLimits[i];
        refit = true;
      }
    }
    if (!refit) return layouts;
  }
}
