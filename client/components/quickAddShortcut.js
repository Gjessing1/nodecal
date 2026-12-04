import { hasOpenTrap } from './focusTrap.js';

// `/` or `n` jumps to whichever quick-add bar the current view shows, the way
// search fields answer `/` elsewhere. Ignored while typing, with a modifier
// held, and while a dialog or the header menu is open.

const SHORTCUT_KEYS = new Set(['/', 'n']);
const QUICK_ADD_INPUT_IDS = ['cal-quickadd-input', 'task-quick-add-input'];

/** @param {EventTarget|null} target */
function isTypingTarget(target) {
  if (!(target instanceof HTMLElement)) return false;
  if (target.isContentEditable) return true;
  return target.matches('input, textarea, select');
}

/** @returns {HTMLInputElement|null} */
function visibleQuickAddInput() {
  for (const id of QUICK_ADD_INPUT_IDS) {
    const input = document.getElementById(id);
    if (!(input instanceof HTMLInputElement) || input.disabled) continue;
    // A hidden bar has no boxes; the calendar bar stays in the DOM when hidden.
    if (input.getClientRects().length) return input;
  }
  return null;
}

export function initQuickAddShortcut() {
  document.addEventListener('keydown', function focusQuickAdd(event) {
    if (!SHORTCUT_KEYS.has(event.key) || event.defaultPrevented) return;
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    if (isTypingTarget(event.target) || hasOpenTrap()) return;
    if (!document.getElementById('header-menu')?.classList.contains('hidden')) return;
    const input = visibleQuickAddInput();
    if (!input) return;
    event.preventDefault();
    input.focus();
  });
}
