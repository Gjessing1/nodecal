// How many chip rows a month cell has room for. The grid's rows share whatever
// height the screen leaves them, so a fixed count either clipped chips on a
// short phone or left a tall one with empty space under "+3". The sizes come
// from month.css (custom properties on .month-grid), read once per render.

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
 * @returns {CellMetrics}
 */
export function readCellMetrics(grid) {
  const css = getComputedStyle(grid);
  /** @param {string} name */
  function px(name) {
    return parseFloat(css.getPropertyValue(name)) || 0;
  }
  const rowMin = px('--month-row-min');
  return {
    rowHeight(gridHeight) {
      // Mirrors grid-template-rows: six equal rows that never go under the floor.
      return Math.max(rowMin, gridHeight / 6);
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
export function chipRowsFor(m, rowHeight, hasTasks, needsMore) {
  // The cell's bottom border is part of the row track's height.
  let room = rowHeight - 2 * m.padY - 1 - m.dateRow;
  if (hasTasks) room -= m.taskH + m.chipGap;
  // The last chip keeps its gap when the line follows it.
  if (needsMore) room -= m.moreH + m.chipGap;
  // n chips take n heights and n - 1 gaps; the last chip's gap is dropped in CSS.
  const rows = Math.floor((room + m.chipGap) / (m.chipH + m.chipGap));
  return Math.max(1, rows);
}
