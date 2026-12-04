import { icon } from '../components/icons.js';
import { readCollapsedSections, storeCollapsedSections } from './taskViewPrefs.js';

// A task list section's heading doubles as its fold button. Folding hides the
// rows in place rather than re-rendering, and is remembered per list grouping
// on this device.

/**
 * @param {HTMLElement} section - the <section> whose rows fold
 * @param {{ key: string, label: string, overdue?: boolean, items: any[] }} group
 * @param {string} grouping - 'date', 'category' or 'done'
 * @param {boolean} collapsed - folded when first drawn
 * @returns {HTMLElement}
 */
export function buildSectionHeading(section, group, grouping, collapsed) {
  const heading = document.createElement('h3');
  heading.className = 'tasks-section-heading' + (group.overdue ? ' is-overdue' : '');

  const toggle = document.createElement('button');
  toggle.type = 'button';
  toggle.className = 'tasks-section-toggle';
  const label = document.createElement('span');
  label.textContent = group.label;
  const count = document.createElement('span');
  count.className = 'tasks-section-count';
  count.textContent = String(group.items.length);
  toggle.append(label, count);
  toggle.insertAdjacentHTML('beforeend', icon('expand_more', 'tasks-section-chevron'));
  heading.appendChild(toggle);

  function showState(isCollapsed) {
    section.classList.toggle('is-collapsed', isCollapsed);
    toggle.setAttribute('aria-expanded', String(!isCollapsed));
  }
  showState(collapsed);

  toggle.addEventListener('click', function toggleSection() {
    const isCollapsed = !section.classList.contains('is-collapsed');
    showState(isCollapsed);
    const keys = readCollapsedSections(grouping);
    if (isCollapsed) keys.add(group.key);
    else keys.delete(group.key);
    storeCollapsedSections(grouping, keys);
  });
  return heading;
}
