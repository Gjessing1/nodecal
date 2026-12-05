import { trapFocus } from './focusTrap.js';

/**
 * Unsaved-changes guard for the event and task editors. They share one sheet
 * and only one is open at a time, so one remembered state is enough.
 *
 * The state is a snapshot of every field's value, every toggle button and every
 * category chip, taken once the form is built. Comparing snapshots rather than
 * listening for edits means a change that is undone again counts as no change.
 */

/** @type {HTMLElement|null} */
let watched = null;
let baseline = '';
/** @type {Promise<boolean>|null} */
let pending = null;

/**
 * @param {HTMLElement} root
 * @returns {string}
 */
function snapshot(root) {
  const parts = [];
  for (const node of root.querySelectorAll('input, select, textarea')) {
    const el = /** @type {HTMLInputElement} */ (node);
    if (el.type === 'checkbox' || el.type === 'radio') parts.push(el.checked ? '1' : '0');
    else parts.push(el.value);
  }
  for (const node of root.querySelectorAll('[aria-pressed]')) {
    parts.push(node.getAttribute('aria-pressed') || '');
  }
  for (const node of root.querySelectorAll('[data-cat]')) {
    parts.push(/** @type {HTMLElement} */ (node).dataset.cat || '');
  }
  return JSON.stringify(parts);
}

/**
 * Remember the form as it opened. Call after the form is fully built.
 * @param {HTMLElement} sheet
 */
export function rememberEditorState(sheet) {
  watched = sheet;
  baseline = snapshot(sheet);
}

/** @returns {boolean} */
export function editorHasChanges() {
  if (!watched || !watched.isConnected) return false;
  return snapshot(watched) !== baseline;
}

/**
 * Whether the editor may close: straight away when nothing changed, otherwise
 * after the person confirms the discard. Escape, the backdrop and the close
 * button come here; Cancel is itself the choice to discard and does not.
 * Both editors listen to the same backdrop, so a second request while the
 * dialog is open shares the first one's answer instead of stacking a second.
 * @returns {Promise<boolean>}
 */
export function confirmEditorDismiss() {
  if (pending) return pending;
  if (!editorHasChanges()) return Promise.resolve(true);
  pending = showDiscardDialog().finally(function clearPending() {
    pending = null;
  });
  return pending;
}

/**
 * The same small centred dialog as the recurring-scope choice (scopeDialog.js),
 * stacked over the editor. Keep editing is the focused default, so a stray
 * Enter or a second Escape never throws the changes away.
 * @returns {Promise<boolean>} true to discard
 */
function showDiscardDialog() {
  return new Promise(function run(resolve) {
    const overlay = document.createElement('div');
    overlay.className = 'scope-dialog-overlay';
    const box = document.createElement('div');
    box.className = 'scope-dialog';
    box.setAttribute('aria-labelledby', 'discard-dialog-title');
    box.setAttribute('aria-describedby', 'discard-dialog-text');
    box.innerHTML = `
      <h2 class="scope-dialog-title" id="discard-dialog-title">Discard changes?</h2>
      <p class="discard-dialog-text" id="discard-dialog-text">Your changes have not been saved.</p>
      <div class="scope-dialog-actions">
        <button type="button" class="btn btn-ghost" data-act="keep">Keep editing</button>
        <button type="button" class="btn btn-danger" data-act="discard">Discard</button>
      </div>`;

    /** @type {(() => void)|null} */
    let release = null;

    /** @param {boolean} discard */
    function finish(discard) {
      if (release) release();
      overlay.remove();
      resolve(discard);
    }
    function keepEditing() {
      finish(false);
    }

    box.querySelector('[data-act="keep"]').addEventListener('click', keepEditing);
    box.querySelector('[data-act="discard"]').addEventListener('click', function discard() {
      finish(true);
    });
    overlay.addEventListener('click', function onBackdrop(e) {
      if (e.target === overlay) keepEditing();
    });
    overlay.appendChild(box);
    document.body.appendChild(overlay);
    release = trapFocus(box, {
      watchEl: overlay,
      initialFocus: /** @type {HTMLElement} */ (box.querySelector('[data-act="keep"]')),
      onEscape: keepEditing,
    });
  });
}
