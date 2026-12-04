import { icon } from './icons.js';
import { sentenceCase } from '../app/utils.js';

// Folding a kanban column to a narrow strip on desktop. The strip keeps its
// cells, so a card can still be dropped on it; boardDesktop.css hides the
// cards and writes the name down the strip. A phone never folds: the column
// tabs already take a reader straight to the column they want.

/**
 * The header's fold button, last in the row.
 * @param {HTMLElement} head
 * @param {string} label
 * @param {boolean} collapsed
 * @param {() => void} onToggle
 */
export function addCollapseToggle(head, label, collapsed, onToggle) {
  const name = sentenceCase(label);
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'task-board-collapse';
  button.innerHTML = icon(collapsed ? 'chevron_right' : 'chevron_left', 'symbol-small');
  button.setAttribute('aria-expanded', String(!collapsed));
  const action = collapsed ? 'Expand' : 'Collapse';
  button.setAttribute('aria-label', `${action} ${name}`);
  button.title = `${action} ${name}`;
  button.addEventListener('click', onToggle);
  head.appendChild(button);
  head.classList.toggle('is-collapsed', collapsed);
}

/**
 * Mark a folded column's cell and give it the label its strip shows.
 * @param {HTMLElement} cell
 * @param {string} label
 * @param {number} count
 */
export function collapseCell(cell, label, count) {
  cell.classList.add('is-collapsed');
  cell.dataset.collapsedLabel = `${sentenceCase(label)} · ${count}`;
}

/**
 * The board's column tracks: a full track for each open column and a strip
 * for each folded one. CSS defines both tracks per breakpoint.
 * @param {{ key: string }[]} columns
 * @param {Set<string>} collapsed
 * @returns {string}
 */
export function columnTracks(columns, collapsed) {
  const tracks = [];
  for (const column of columns) {
    if (collapsed.has(column.key)) tracks.push('var(--board-collapsed-track)');
    else tracks.push('var(--board-column-track)');
  }
  return tracks.join(' ');
}
