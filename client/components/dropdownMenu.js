import { trapFocus } from './focusTrap.js';
import { icon } from './icons.js';

// backNav.js removes this element on a back gesture, like the other popovers.
export const DROPDOWN_MENU_ID = 'dropdown-menu';

const PANEL_CLASSES =
  'dropdown-menu-panel fixed flex w-menu flex-col overflow-y-auto rounded-md bg-surface-high py-xs shadow-popup';

/**
 * @typedef {object} MenuItem
 * @property {string} label
 * @property {string} [symbol] - Material Symbol shown before the label
 * @property {string} [iconHtml] - trusted icon markup
 * @property {'radio'|'checkbox'|'action'} [kind='action']
 * @property {boolean} [checked]
 * @property {() => void} onSelect
 */

/**
 * @typedef {object} MenuSection
 * @property {string} [title]
 * @property {MenuItem[]} items
 */

/**
 * A small menu anchored under the control that opened it. Radio and action
 * items close it; checkbox items stay open so several filters can be toggled
 * in one visit, and flip their own check mark in place.
 * @param {HTMLElement} anchor
 * @param {MenuSection[]} sections
 * @param {{ label: string, point?: { x: number, y: number } }} opts
 */
export function showDropdownMenu(anchor, sections, { label, point }) {
  document.getElementById(DROPDOWN_MENU_ID)?.remove();

  const overlay = document.createElement('div');
  overlay.id = DROPDOWN_MENU_ID;
  overlay.className = 'fixed inset-0 z-[var(--z-overlay)]';

  const panel = document.createElement('div');
  panel.className = PANEL_CLASSES;
  panel.setAttribute('role', 'menu');
  panel.setAttribute('aria-label', label);

  /** @type {HTMLElement|null} */
  let firstItem = null;
  /** @type {HTMLElement|null} */
  let checkedItem = null;
  for (const [index, section] of sections.entries()) {
    if (!section.items.length) continue;
    const group = document.createElement('div');
    group.setAttribute('role', 'group');
    if (index > 0 && panel.children.length) group.className = 'mt-xs border-t border-border pt-xs';
    if (section.title) {
      group.setAttribute('aria-label', section.title);
      const title = document.createElement('div');
      title.className = 'px-md pt-xs pb-2xs text-label-medium text-text-muted';
      title.textContent = section.title;
      group.appendChild(title);
    }
    for (const item of section.items) {
      const button = buildItem(item, close);
      group.appendChild(button);
      if (!firstItem) firstItem = button;
      if (!checkedItem && item.kind === 'radio' && item.checked) checkedItem = button;
    }
    panel.appendChild(group);
  }

  function close() {
    overlay.remove();
  }

  overlay.addEventListener('click', function dismissOnBackdrop(event) {
    if (event.target === overlay) close();
  });
  overlay.appendChild(panel);
  document.getElementById('app')?.appendChild(overlay);
  if (point) {
    const margin = 8;
    panel.style.left = `${Math.max(margin, Math.min(point.x, window.innerWidth - panel.offsetWidth - margin))}px`;
    panel.style.top = `${Math.max(margin, Math.min(point.y, window.innerHeight - panel.offsetHeight - margin))}px`;
  } else {
    place(panel, anchor);
    anchor.setAttribute('aria-expanded', 'true');
    new MutationObserver(function syncExpanded(_records, observer) {
      if (overlay.isConnected) return;
      anchor.setAttribute('aria-expanded', 'false');
      observer.disconnect();
    }).observe(overlay.parentElement || document.body, { childList: true });
  }

  const initialFocus = checkedItem || firstItem || undefined;
  trapFocus(panel, { watchEl: overlay, label, initialFocus, onEscape: close });
}

/**
 * @param {MenuItem} item
 * @param {() => void} close
 */
function buildItem(item, close) {
  const kind = item.kind || 'action';
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'menu-item w-full';
  let role = 'menuitem';
  if (kind === 'radio') role = 'menuitemradio';
  if (kind === 'checkbox') role = 'menuitemcheckbox';
  button.setAttribute('role', role);
  if (kind !== 'action') button.setAttribute('aria-checked', String(!!item.checked));

  if (item.iconHtml || item.symbol) {
    const lead = document.createElement('span');
    lead.className = 'flex shrink-0 text-icon-muted';
    lead.innerHTML = item.iconHtml || icon(item.symbol, 'symbol-small');
    button.appendChild(lead);
  }
  const name = document.createElement('span');
  name.className = 'menu-item-label min-w-0 flex-1 truncate';
  name.textContent = item.label;
  button.appendChild(name);
  if (kind !== 'action') {
    const check = document.createElement('span');
    check.className = 'menu-check flex shrink-0 text-accent';
    check.innerHTML = icon('check', 'symbol-small');
    button.appendChild(check);
  }

  button.addEventListener('click', function selectItem() {
    if (kind === 'checkbox') {
      button.setAttribute('aria-checked', String(button.getAttribute('aria-checked') !== 'true'));
      item.onSelect();
      return;
    }
    close();
    item.onSelect();
  });
  return button;
}

/**
 * Under the anchor, aligned to whichever edge keeps it on screen, and never
 * taller than the space left below.
 * @param {HTMLElement} panel
 * @param {HTMLElement} anchor
 */
function place(panel, anchor) {
  const rect = anchor.getBoundingClientRect();
  const margin = 8;
  panel.style.top = `${rect.bottom + margin / 2}px`;
  panel.style.maxHeight = `${Math.max(160, window.innerHeight - rect.bottom - margin * 2)}px`;
  if (rect.left + rect.width / 2 > window.innerWidth / 2) {
    panel.style.right = `${Math.max(margin, window.innerWidth - rect.right)}px`;
  } else {
    panel.style.left = `${Math.max(margin, rect.left)}px`;
  }
}
