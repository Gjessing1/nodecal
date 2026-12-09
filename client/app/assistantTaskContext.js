import { PRIORITY_LEVELS, priorityLevel, priorityRank, taskSourceVisible } from './taskUtils.js';

/** @typedef {import('./state.js').Task} Task */

/** @param {number | undefined} priority */
function priorityLabel(priority) {
  const level = priorityLevel(priority);
  return PRIORITY_LEVELS.find((item) => item.key === level).label;
}

/** @param {Task} task */
export function isOpenTask(task) {
  return task.status !== 'COMPLETED' && task.status !== 'CANCELLED';
}

/** @param {Task} task */
export function dueTaskLine(task) {
  const due = task.due ? ` · Due ${task.due}` : '';
  const check = task.status === 'COMPLETED' ? 'x' : ' ';
  return `- [${check}] ${task.title.trim() || 'Untitled task'}${due} · Priority: ${priorityLabel(task.priority)} · Status: ${task.status || 'NEEDS-ACTION'}`;
}

/**
 * @param {Pick<Task, 'title'|'due'|'status'|'description'|'priority'|'categories'|'important'> & { id?: string }} task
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
  // Lets the session's `nodecal` skill change this task directly; a new task has no id yet.
  if (task.id) lines.push('', 'Nodecal API reference:', `- Task id: ${task.id}`);
  return { kind: 'task', title, body: lines.join('\n') };
}

/**
 * @param {Task[]} tasks
 * @param {Set<string>} hiddenCalendars
 * @param {string} today - date label in the configured zone
 * @returns {import('./termateContext.js').TermateContext}
 */
export function taskListContext(tasks, hiddenCalendars, today) {
  const title = 'Deadlines and completion status';
  const lines = [`${title} as of ${today}`];
  const groups = {
    Overdue: [],
    Today: [],
    Upcoming: [],
    'No due date': [],
    Completed: [],
    Cancelled: [],
  };
  const visible = tasks.filter((task) => taskSourceVisible(task, hiddenCalendars));
  visible.sort(
    (a, b) =>
      (a.due || '').localeCompare(b.due || '') ||
      priorityRank(a.priority) - priorityRank(b.priority),
  );
  for (const task of visible) {
    if (task.status === 'COMPLETED') groups.Completed.push(task);
    else if (task.status === 'CANCELLED') groups.Cancelled.push(task);
    else if (!task.due) groups['No due date'].push(task);
    else if (task.due < today) groups.Overdue.push(task);
    else if (task.due === today) groups.Today.push(task);
    else groups.Upcoming.push(task);
  }

  for (const [heading, entries] of Object.entries(groups)) {
    if (!entries.length) continue;
    lines.push('', heading);
    for (const task of entries) lines.push(dueTaskLine(task));
  }
  if (!visible.length) lines.push('', 'No tasks in visible lists.');
  return { kind: 'tasks', title: 'Deadlines and status', body: lines.join('\n') };
}
