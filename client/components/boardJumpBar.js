import { sentenceCase } from '../app/utils.js';
// A compact overview for boards that show one column at a time on phones.

/**
 * @param {HTMLElement} board
 * @param {{key: string, label: string, count: number, head: HTMLElement}[]} columns
 * @param {boolean} [statusColumns] - the fixed three-column status board
 * @returns {{element: HTMLElement, update: () => void}}
 */
export function buildBoardJumpBar(board, columns, statusColumns = false) {
  const bar = document.createElement('nav');
  bar.className = 'task-board-jump' + (statusColumns ? ' task-board-jump-status' : '');
  bar.setAttribute('aria-label', 'Board columns');

  const buttons = [];
  // A tapped tab is marked at once; while the smooth scroll passes the columns
  // in between, update() leaves the mark alone until the board arrives.
  let pending = -1;
  let pendingTimer = 0;
  for (const [index, column] of columns.entries()) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'task-board-jump-button';
    button.dataset.column = column.key;
    button.setAttribute('aria-label', `Go to ${column.label} column, ${column.count} tasks`);
    const label = document.createElement('span');
    // Matches the column heading and the category chips.
    label.textContent = sentenceCase(column.label);
    const count = document.createElement('span');
    count.className = 'task-board-jump-count';
    count.textContent = String(column.count);
    button.append(label, count);
    button.addEventListener('click', function jumpToColumn() {
      pending = index;
      clearTimeout(pendingTimer);
      pendingTimer = window.setTimeout(function releasePending() {
        pending = -1;
        update();
      }, 1000);
      mark(index);
      board.scrollTo({
        left: column.head.offsetLeft - columns[0].head.offsetLeft,
        behavior: 'smooth',
      });
    });
    bar.appendChild(button);
    buttons.push(button);
  }

  let selected = -1;
  function update() {
    if (!columns.length) return;
    const center = board.scrollLeft + board.clientWidth / 2;
    const firstLeft = columns[0].head.offsetLeft;
    let closest = 0;
    let distance = Infinity;
    for (let i = 0; i < columns.length; i += 1) {
      const head = columns[i].head;
      const midpoint = head.offsetLeft - firstLeft + head.offsetWidth / 2;
      const gap = Math.abs(midpoint - center);
      if (gap < distance) {
        closest = i;
        distance = gap;
      }
    }
    if (pending !== -1) {
      if (closest !== pending) return;
      pending = -1;
      clearTimeout(pendingTimer);
    }
    mark(closest);
  }

  /** @param {number} closest */
  function mark(closest) {
    if (closest === selected) return;
    selected = closest;
    for (let i = 0; i < buttons.length; i += 1) {
      if (i === closest) buttons[i].setAttribute('aria-current', 'true');
      else buttons[i].removeAttribute('aria-current');
    }
    const button = buttons[closest];
    const left = button.offsetLeft - bar.offsetLeft;
    if (left < bar.scrollLeft || left + button.offsetWidth > bar.scrollLeft + bar.clientWidth) {
      bar.scrollTo({ left: left - (bar.clientWidth - button.offsetWidth) / 2, behavior: 'smooth' });
    }
  }

  return { element: bar, update };
}
