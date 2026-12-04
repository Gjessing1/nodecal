import { icon } from './icons.js';
import { state } from '../app/state.js';
import { visibleCategories } from '../app/taskUtils.js';
import { buildCompleteButton } from './taskItem.js';
import { buildCategoryTag, buildDueBadge, buildMetaIcon, buildPriorityBadge } from './taskMeta.js';

/**
 * A task as a kanban card: the list row's content restacked for a narrow
 * column. Snooze is left to the list — on a board, moving a card is the edit.
 * Starring lives in the overflow menu; a starred card keeps its star visible
 * so the state reads at a glance and can be cleared in one tap.
 * @param {import('../app/state.js').Task} task
 * @param {{ onComplete: Function|null, onStar: Function|null, onClick: Function|null,
 *   onMore: Function|null, hiddenFields?: import('../app/boardBuckets.js').BoardField[] }} callbacks
 *   - onMore opens the card's overflow menu (star, "Move to…"); hiddenFields names
 *   metadata already communicated by the card's column or lane
 * @returns {HTMLElement}
 */
export function buildTaskCard(task, { onComplete, onStar, onClick, onMore, hiddenFields = [] }) {
  const isDone = task.status === 'COMPLETED';
  const card = document.createElement('article');
  card.className = 'task-card';
  card.dataset.id = task.id;
  card.tabIndex = 0;
  card.setAttribute('aria-label', task.title);

  const body = document.createElement('div');
  body.className = 'min-w-0 flex-1';

  const title = document.createElement('span');
  title.className = 'task-card-title' + (isDone ? ' is-done' : '');
  title.textContent = task.title;
  body.appendChild(title);

  const meta = document.createElement('div');
  meta.className = 'task-meta';
  if (!hiddenFields.includes('priority')) {
    const priority = buildPriorityBadge(task);
    if (priority) meta.appendChild(priority);
  }
  if (task.due && !hiddenFields.includes('due')) meta.appendChild(buildDueBadge(task));
  if (!hiddenFields.includes('category')) {
    const hidden = state.config.hiddenCategories || [];
    for (const cat of visibleCategories(task.categories || [], hidden)) {
      meta.appendChild(buildCategoryTag(cat));
    }
  }
  if (task.recurring) meta.appendChild(buildMetaIcon('repeat', 'Repeats'));
  if (task.taskReminder && task.taskReminder !== 'none') {
    meta.appendChild(buildMetaIcon('notifications', 'Reminder set'));
  }
  if (meta.children.length) body.appendChild(meta);

  if (onClick) {
    card.addEventListener('click', function openFromCard() {
      onClick(task);
    });
    card.addEventListener('keydown', function openFromKeyboard(e) {
      if (e.key === 'Enter' && e.target === card) onClick(task);
    });
  }

  const actions = document.createElement('div');
  actions.className = 'flex shrink-0 items-start';
  if (task.important) actions.appendChild(buildStarMark(task, onStar));
  if (onMore) actions.appendChild(buildMoreButton(task, onMore));

  card.append(buildCompleteButton(task, onComplete), body, actions);
  return card;
}

/**
 * @param {import('../app/state.js').Task} task
 * @param {Function|null} onStar
 */
function buildStarMark(task, onStar) {
  const star = document.createElement(onStar ? 'button' : 'span');
  star.className = 'task-card-icon text-star';
  star.innerHTML = icon('star', 'symbol-small');
  if (!onStar) {
    star.setAttribute('aria-hidden', 'true');
    return star;
  }
  /** @type {HTMLButtonElement} */ (star).type = 'button';
  star.setAttribute('aria-label', 'Remove important');
  star.title = 'Remove important';
  star.addEventListener('click', function unstarFromCard(e) {
    e.stopPropagation();
    onStar(task);
  });
  return star;
}

/**
 * @param {import('../app/state.js').Task} task
 * @param {Function} onMore
 */
function buildMoreButton(task, onMore) {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'task-card-icon task-card-more text-text-muted hover:text-accent';
  button.innerHTML = icon('more_vert', 'symbol-small');
  button.title = 'More actions';
  button.setAttribute('aria-label', `More actions for ${task.title}`);
  button.setAttribute('aria-haspopup', 'dialog');
  button.addEventListener('click', function openCardMenu(e) {
    e.stopPropagation();
    onMore(task);
  });
  return button;
}
