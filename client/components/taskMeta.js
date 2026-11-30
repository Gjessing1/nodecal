import { icon } from './icons.js';
import { state } from '../app/state.js';
import { PRIORITY_LEVELS, priorityLevel } from '../app/taskUtils.js';
import { formatShortDate } from '../app/utils.js';

// The pieces of a task's one-line metadata, shared by list rows and board cards.

const PRIORITY_BADGE_CLASSES = {
  high: 'text-danger',
  medium: 'text-star',
  low: 'text-text-muted',
};

/**
 * @param {string} symbol
 * @param {string} label
 */
export function buildMetaIcon(symbol, label) {
  const mark = document.createElement('span');
  mark.className = 'task-meta-icon';
  mark.innerHTML = icon(symbol);
  mark.title = label;
  return mark;
}

/** @param {string} name */
export function buildCategoryTag(name) {
  const tag = document.createElement('span');
  tag.className = 'task-meta-cat';
  tag.textContent = name;
  return tag;
}

/**
 * The task's priority level as a small outlined label, or null when unset.
 * @param {import('../app/state.js').Task} task
 * @returns {HTMLElement|null}
 */
export function buildPriorityBadge(task) {
  const level = priorityLevel(task.priority);
  if (level === 'none') return null;
  const badge = document.createElement('span');
  badge.className = 'task-meta-priority ' + PRIORITY_BADGE_CLASSES[level];
  for (const item of PRIORITY_LEVELS) {
    if (item.key === level) badge.textContent = item.label;
  }
  badge.title = `${badge.textContent} priority`;
  return badge;
}

/**
 * The due date as Today / Tomorrow / a short date, red once overdue.
 * @param {import('../app/state.js').Task} task - must have a due date
 * @returns {HTMLElement}
 */
export function buildDueBadge(task) {
  const badge = document.createElement('span');
  const isOverdue = task.status !== 'COMPLETED' && isDueOverdue(task.due);
  badge.className = isOverdue ? 'font-medium text-danger' : 'text-text-muted';
  badge.textContent = formatDue(task.due);
  return badge;
}

function isDueOverdue(due) {
  const today = todayString();
  return due < today;
}

function formatDue(due) {
  const today = todayString();
  const tomorrow = tomorrowString();
  if (due === today) return 'Today';
  if (due === tomorrow) return 'Tomorrow';
  const d = new Date(due + 'T00:00:00');
  return formatShortDate(d, state.config.dateFormat || 'dmy');
}

function todayString() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function tomorrowString() {
  const d = new Date(Date.now() + 86400000);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
