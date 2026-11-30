import { icon } from './icons.js';

const MENU_ID = 'keep-focus-menu';

const PANEL_CLASSES =
  'dropdown-menu-panel fixed z-[var(--z-overlay)] flex w-menu flex-col overflow-y-auto rounded-md bg-surface-high py-xs shadow-popup';

/** @type {(() => void)|null} */
let closeOpenMenu = null;
/** @type {HTMLElement|null} */
let openAnchor = null;

/**
 * Cancelling mousedown stops the browser from moving focus to the tapped
 * control, so a text input keeps focus and the on-screen keyboard stays up.
 * @param {Event} event
 */
export function keepInputFocus(event) {
  event.preventDefault();
}

/**
 * A chip that opens a keep-focus menu: its label plus a drop-down caret, and
 * tapping it leaves focus where it was.
 * @param {string} ariaLabel
 * @param {string} className
 */
export function buildMenuChip(ariaLabel, className) {
  const chip = document.createElement('button');
  chip.type = 'button';
  chip.className = className;
  chip.setAttribute('aria-label', ariaLabel);
  chip.setAttribute('aria-haspopup', 'menu');
  chip.setAttribute('aria-expanded', 'false');
  chip.addEventListener('mousedown', keepInputFocus);
  const text = document.createElement('span');
  text.className = 'min-w-0 truncate';
  chip.innerHTML = icon('expand_more', 'symbol-small');
  chip.prepend(text);
  return {
    chip,
    /** @param {string} label */
    setLabel(label) {
      text.textContent = label;
    },
  };
}

export function closeKeepFocusMenu() {
  if (closeOpenMenu) closeOpenMenu();
}

/**
 * A choice menu for controls beside a text input. Unlike showDropdownMenu it
 * never takes focus, so picking an option leaves the keyboard open instead of
 * closing it and shifting the composer. It opens above the anchor because
 * the composers sit at the bottom of the screen. Tapping the same anchor
 * again closes it.
 * @param {HTMLElement} anchor
 * @param {{label: string, checked?: boolean, onSelect: () => void}[]} items
 * @param {{label: string, input: HTMLInputElement}} opts
 */
export function toggleKeepFocusMenu(anchor, items, { label, input }) {
  const reopen = openAnchor !== anchor;
  closeKeepFocusMenu();
  if (!reopen) return;

  const panel = document.createElement('div');
  panel.id = MENU_ID;
  panel.className = PANEL_CLASSES;
  panel.setAttribute('role', 'menu');
  panel.setAttribute('aria-label', label);
  panel.addEventListener('mousedown', keepInputFocus);

  for (const item of items) {
    panel.appendChild(buildItem(item, close));
  }

  function dismissOutside(event) {
    const target = /** @type {Node} */ (event.target);
    if (!panel.contains(target) && !anchor.contains(target)) close();
  }
  function closeOnEscape(event) {
    if (event.key === 'Escape') close();
  }

  function close() {
    panel.remove();
    anchor.setAttribute('aria-expanded', 'false');
    document.removeEventListener('pointerdown', dismissOutside, true);
    input.removeEventListener('blur', close);
    input.removeEventListener('keydown', closeOnEscape);
    closeOpenMenu = null;
    openAnchor = null;
  }

  document.getElementById('app')?.appendChild(panel);
  place(panel, anchor);
  anchor.setAttribute('aria-expanded', 'true');
  document.addEventListener('pointerdown', dismissOutside, true);
  input.addEventListener('blur', close);
  input.addEventListener('keydown', closeOnEscape);
  closeOpenMenu = close;
  openAnchor = anchor;
}

/**
 * @param {{label: string, checked?: boolean, onSelect: () => void}} item
 * @param {() => void} close
 */
function buildItem(item, close) {
  const button = document.createElement('button');
  button.type = 'button';
  button.tabIndex = -1;
  button.className = 'menu-item w-full';
  button.setAttribute('role', 'menuitemradio');
  button.setAttribute('aria-checked', String(!!item.checked));

  const name = document.createElement('span');
  name.className = 'menu-item-label min-w-0 flex-1 truncate';
  name.textContent = item.label;
  const check = document.createElement('span');
  check.className = 'menu-check flex shrink-0 text-accent';
  check.innerHTML = icon('check', 'symbol-small');
  button.append(name, check);

  button.addEventListener('click', function selectItem() {
    close();
    item.onSelect();
  });
  return button;
}

/**
 * Above the anchor, aligned to whichever edge keeps it on screen.
 * @param {HTMLElement} panel
 * @param {HTMLElement} anchor
 */
function place(panel, anchor) {
  const rect = anchor.getBoundingClientRect();
  const margin = 8;
  panel.style.maxHeight = `${Math.max(120, rect.top - margin * 2)}px`;
  panel.style.top = `${Math.max(margin, rect.top - panel.offsetHeight - margin / 2)}px`;
  if (rect.left + rect.width / 2 > window.innerWidth / 2) {
    panel.style.right = `${Math.max(margin, window.innerWidth - rect.right)}px`;
  } else {
    panel.style.left = `${Math.max(margin, rect.left)}px`;
  }
}
