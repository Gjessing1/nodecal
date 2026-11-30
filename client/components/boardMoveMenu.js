import { createPickerOverlay } from './pickerOverlay.js';
import { icon } from './icons.js';

const OPTION_CLASSES =
  'flex min-h-touch w-full items-center gap-sm rounded-sm px-sm text-left text-md text-text transition-colors hover:bg-surface focus-visible:bg-surface disabled:cursor-default disabled:bg-transparent disabled:text-text-muted';

/**
 * @typedef {import('../app/boardActions.js').MoveGroup} MoveGroup
 * @typedef {import('../app/boardActions.js').MoveTarget} MoveTarget
 * @typedef {import('../app/state.js').Task} Task
 */

/**
 * @typedef {object} CardAction
 * @property {string} label
 * @property {string} symbol
 * @property {() => void} onPick
 */

/**
 * "Move to…" for a board card: the places the card can go, grouped by column
 * and lane, with its current place marked. The same moves a drag makes, for a
 * keyboard, a screen reader, or a phone where the target column is off screen.
 * Card actions such as starring are listed above the moves.
 * @param {Task} task
 * @param {MoveGroup[]} groups - from boardActions.moveGroups
 * @param {(target: MoveTarget) => void} onPick
 * @param {CardAction[]} [actions]
 */
export function showBoardMoveMenu(task, groups, onPick, actions = []) {
  const picker = createPickerOverlay({
    id: 'board-move-menu',
    label: actions.length ? task.title : `Move ${task.title}`,
    panelClass: 'max-h-full overflow-y-auto',
  });

  const reorderOnly = groups.length === 1 && groups[0].title === 'Order';
  /** @type {HTMLButtonElement|null} */
  let firstOption = null;
  if (actions.length) {
    // With actions on top, the task names the menu and the moves get a caption.
    picker.panel.appendChild(buildHeading(task.title));
    for (const action of actions) {
      const option = buildOption(action.label, false);
      option.firstElementChild.innerHTML = icon(action.symbol, 'symbol-small');
      option.addEventListener('click', function pickAction() {
        picker.close();
        action.onPick();
      });
      if (!firstOption) firstOption = option;
      picker.panel.appendChild(option);
    }
    if (groups.length) {
      const caption = buildHeading(reorderOnly ? 'Reorder' : 'Move to');
      caption.classList.add('mt-sm', 'border-t', 'border-border', 'pt-sm');
      picker.panel.appendChild(caption);
    }
  } else if (reorderOnly) {
    picker.panel.appendChild(buildHeading(`Reorder “${task.title}”`));
  } else {
    picker.panel.appendChild(buildHeading(`Move “${task.title}” to`));
  }

  for (const group of groups) {
    const section = document.createElement('div');
    section.setAttribute('role', 'group');
    section.setAttribute('aria-label', group.title);
    section.className = 'mt-sm';
    // Only name the axis when there are two; one group is plainly the columns.
    if (groups.length > 1) {
      const title = document.createElement('p');
      title.className =
        'px-sm pb-2xs text-xs font-semibold tracking-wider text-text-muted uppercase';
      title.textContent = group.title;
      section.appendChild(title);
    }
    for (const target of group.targets) {
      const option = buildOption(target.label, target.current);
      if (!target.current) {
        option.addEventListener('click', function pickTarget() {
          picker.close();
          onPick(target);
        });
        if (!firstOption) firstOption = option;
      }
      section.appendChild(option);
    }
    picker.panel.appendChild(section);
  }

  picker.mount(firstOption || undefined);
}

/** @param {string} text */
function buildHeading(text) {
  const heading = document.createElement('p');
  heading.className = 'mb-xs truncate px-sm text-sm text-text-muted';
  heading.textContent = text;
  return heading;
}

/**
 * @param {string} label
 * @param {boolean} current
 * @returns {HTMLButtonElement}
 */
function buildOption(label, current) {
  const option = document.createElement('button');
  option.type = 'button';
  option.className = OPTION_CLASSES;
  const mark = document.createElement('span');
  mark.className = 'w-md shrink-0 text-accent';
  mark.setAttribute('aria-hidden', 'true');
  const name = document.createElement('span');
  name.className = 'min-w-0 flex-1 truncate';
  name.textContent = label;
  option.append(mark, name);
  if (current) {
    mark.textContent = '✓';
    option.disabled = true;
    option.setAttribute('aria-current', 'true');
  }
  return option;
}
