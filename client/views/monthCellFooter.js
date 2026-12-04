// The two things a month cell says about what it could not draw: how much did
// not fit, and what is due that day.
//
// The count sits directly under the last chip, where the eye already is when it
// runs out of events; the week row leaves a line free for it (monthFit.js).

/** The date number and the badges beside it share one box so the row stays level. */
export const DATE_ROW_BOX_CLASSES =
  'inline-flex size-month-date shrink-0 items-center justify-center rounded-full';

/**
 * The "+N more" line under the chips: a button, since it opens the day.
 *
 * @param {number} count - events with no room in this cell
 * @param {() => void} onSelectDay
 * @returns {HTMLElement | null} null when everything fits
 */
export function buildMoreLine(count, onSelectDay) {
  if (count === 0) return null;
  const more = document.createElement('button');
  more.type = 'button';
  more.className = 'month-more';
  more.textContent = `+${count} more`;
  more.addEventListener('click', function openDay(e) {
    e.stopPropagation();
    onSelectDay();
  });
  return more;
}

/**
 * The day's open tasks, on their own line under the chips.
 *
 * @param {any[]} tasks
 * @param {() => void} onSelectDay
 * @returns {HTMLElement | null} null when nothing is due
 */
export function buildTaskPill(tasks, onSelectDay) {
  if (tasks.length === 0) return null;

  const pill = document.createElement('div');
  pill.className = 'month-task-pill';
  // The pill's own ellipsis shortens the title to the cell, however wide it is.
  if (tasks.length === 1) {
    pill.textContent = tasks[0].title;
    pill.title = tasks[0].title;
  } else {
    pill.textContent = `${tasks.length} tasks`;
  }

  pill.addEventListener('click', (e) => {
    e.stopPropagation();
    onSelectDay();
  });
  return pill;
}
