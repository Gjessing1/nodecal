import { PRIORITY_LEVELS, priorityLevel, priorityRank, taskSourceVisible } from './taskUtils.js';

/** @typedef {import('./state.js').Task} Task */

/** @param {number | undefined} priority */
function priorityLabel(priority) {
  const level = priorityLevel(priority);
  return PRIORITY_LEVELS.find((item) => item.key === level).label;
}

/**
 * @param {Pick<Task, 'title'|'due'|'status'|'description'|'priority'|'categories'|'important'>} task
 * @param {string} listName
 * @returns {import('./termateContext.js').TermateContext}
 */
export function taskContext(task, listName) {
  const title = task.title.trim() || 'Untitled task';
  const lines = [
    `Task: ${title}`,
    `Due: ${task.due || 'No due date'}`,
    `Priority: ${priorityLabel(task.priority)}`,
    `Status: ${task.status || 'NEEDS-ACTION'}`,
    `Starred: ${task.important ? 'Yes' : 'No'}`,
  ];
  if (listName) lines.push(`List: ${listName}`);
  if (task.categories?.length) lines.push(`Categories: ${task.categories.join(', ')}`);
  if (task.description) lines.push('', 'Notes:', task.description);
  return { kind: 'task', title, body: lines.join('\n') };
}

/**
 * @param {Task[]} tasks
 * @param {Set<string>} hiddenCalendars
 * @param {string} today - date label in the configured zone
 * @returns {import('./termateContext.js').TermateContext}
 */
export function taskListContext(tasks, hiddenCalendars, today) {
  const title = 'Open tasks';
  const lines = [`${title} as of ${today}`];
  const groups = { Overdue: [], Today: [], Upcoming: [], 'No due date': [] };
  const open = tasks.filter((task) => {
    return (
      task.status !== 'COMPLETED' &&
      task.status !== 'CANCELLED' &&
      taskSourceVisible(task, hiddenCalendars)
    );
  });
  open.sort(
    (a, b) =>
      (a.due || '').localeCompare(b.due || '') ||
      priorityRank(a.priority) - priorityRank(b.priority),
  );
  for (const task of open) {
    if (!task.due) groups['No due date'].push(task);
    else if (task.due < today) groups.Overdue.push(task);
    else if (task.due === today) groups.Today.push(task);
    else groups.Upcoming.push(task);
  }

  for (const [heading, entries] of Object.entries(groups)) {
    if (!entries.length) continue;
    lines.push('', heading);
    for (const task of entries) {
      const due = task.due ? ` · Due ${task.due}` : '';
      lines.push(
        `- [ ] ${task.title.trim() || 'Untitled task'}${due} · Priority: ${priorityLabel(task.priority)}`,
      );
    }
  }
  if (!open.length) lines.push('', 'No open tasks.');
  return { kind: 'tasks', title, body: lines.join('\n') };
}
