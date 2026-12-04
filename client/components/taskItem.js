import { icon } from './icons.js';
import { state } from '../app/state.js';
import { visibleCategories } from '../app/taskUtils.js';
import { buildCategoryTag, buildDueBadge, buildMetaIcon, buildPriorityBadge } from './taskMeta.js';

/**
 * Build a task list item element.
 * @param {any} task - API shape task
 * @param {object} callbacks - { onComplete, onStar, onClick, ... }; hideCategory names a
 *   category the surrounding group heading already shows
 * @returns {HTMLElement}
 */
export function buildTaskItem(
  task,
  { onComplete, onStar, onClick, onSnooze, onMove, showDue = false, hideCategory = '' },
) {
  const li = document.createElement('li');
  li.className = 'task-row';
  li.dataset.id = task.id;

  li.appendChild(buildCompleteButton(task, onComplete));

  // Body
  const body = document.createElement('div');
  body.className = 'min-w-0 flex-1 cursor-pointer';
  if (onClick) body.addEventListener('click', () => onClick(task));

  const title = document.createElement('span');
  title.className = 'task-row-title' + (task.status === 'COMPLETED' ? ' is-done' : '');
  title.textContent = task.title;
  body.appendChild(title);

  if (task.description) {
    const notes = document.createElement('span');
    notes.className = 'task-row-notes';
    notes.textContent = task.description;
    body.appendChild(notes);
  }

  // Priority, due date, repeat, reminder and categories share one line so a
  // typical row stays two lines tall.
  const meta = document.createElement('div');
  meta.className = 'task-meta';
  const priority = buildPriorityBadge(task);
  if (priority) meta.appendChild(priority);
  if (showDue && task.due) meta.appendChild(buildDueBadge(task));
  if (task.recurring) meta.appendChild(buildMetaIcon('repeat', 'Repeats'));
  if (task.taskReminder && task.taskReminder !== 'none') {
    meta.appendChild(buildMetaIcon('notifications', 'Reminder set'));
  }
  const hidden = state.config.hiddenCategories || [];
  for (const cat of visibleCategories(task.categories || [], hidden)) {
    if (cat !== hideCategory) meta.appendChild(buildCategoryTag(cat));
  }
  if (meta.children.length) body.appendChild(meta);
  // A title-only row needs no room for a second line.
  if (!task.description && !meta.children.length) li.classList.add('is-compact');

  li.appendChild(body);

  // Snooze (+1 day) — only for tasks with a due date
  if (task.due && onSnooze && task.status !== 'COMPLETED') {
    const snooze = document.createElement('button');
    snooze.type = 'button';
    snooze.className = 'task-snooze';
    snooze.textContent = '+1d';
    snooze.setAttribute('aria-label', 'Defer by 1 day');
    snooze.title = 'Defer to tomorrow';
    snooze.addEventListener('click', (e) => {
      e.stopPropagation();
      onSnooze(task);
    });
    li.appendChild(snooze);
  }

  // Star
  const star = document.createElement(onStar ? 'button' : 'span');
  star.className = 'task-row-icon' + (task.important ? ' text-star' : ' text-task-control');
  star.innerHTML = icon('star', 'symbol-small');
  if (onStar) {
    /** @type {HTMLButtonElement} */ (star).type = 'button';
    star.setAttribute('aria-label', task.important ? 'Remove important' : 'Mark important');
    star.addEventListener('click', (e) => {
      e.stopPropagation();
      onStar(task);
    });
  } else {
    star.setAttribute('aria-hidden', 'true');
  }

  li.appendChild(star);
  if (onMove) {
    const move = document.createElement('button');
    move.type = 'button';
    move.className = 'task-list-move';
    move.innerHTML = icon('drag_indicator', 'symbol-small');
    move.setAttribute('aria-label', `Reorder ${task.title}`);
    move.setAttribute('aria-haspopup', 'dialog');
    move.title = 'Drag to reorder or tap for options';
    move.addEventListener('click', function openOrderMenu() {
      onMove(task);
    });
    li.appendChild(move);
  }
  return li;
}

/**
 * The round completion control shared by list rows and board cards. It draws
 * small but keeps a full touch target through its ::before (tasks.css).
 * @param {import('../app/state.js').Task} task
 * @param {Function|null} onComplete
 * @returns {HTMLButtonElement}
 */
export function buildCompleteButton(task, onComplete) {
  const isDone = task.status === 'COMPLETED';
  const check = document.createElement('button');
  check.type = 'button';
  check.className = 'task-check' + (isDone ? ' checked' : '');
  check.setAttribute('aria-label', isDone ? 'Mark incomplete' : 'Complete task');
  if (onComplete) {
    check.addEventListener('click', function completeTask(e) {
      e.stopPropagation();
      onComplete(task);
    });
  } else {
    check.disabled = true;
    check.title = 'Unavailable offline';
  }
  return check;
}
