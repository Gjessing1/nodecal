import { trapFocus } from './focusTrap.js';

const CHOICES = [
  ['single', 'This event'],
  ['future', 'This and following events'],
  ['all', 'All events'],
];

let dialogCount = 0;

/**
 * Ask which occurrences of a recurring event a save or delete applies to: a
 * small dialog with the three scopes as radio options. Saving asks only when
 * Save is pressed, so the choice does not take room in the editor itself.
 * Resolves with 'single' | 'future' | 'all', or null if cancelled.
 *
 * @param {{ action: 'save' | 'delete' }} opts
 * @returns {Promise<string|null>}
 */
export function showScopeDialog({ action }) {
  dialogCount += 1;
  const name = `scope-choice-${dialogCount}`;
  const isDelete = action === 'delete';
  // Deleting starts from the narrowest scope; saving keeps the editor's old
  // default, which moves the rest of the series along with this occurrence.
  const initial = isDelete ? 'single' : 'future';

  return new Promise(function run(resolve) {
    const overlay = document.createElement('div');
    overlay.className = 'scope-dialog-overlay';

    const box = document.createElement('div');
    box.className = 'scope-dialog';
    box.innerHTML = `
      <h2 class="scope-dialog-title" id="${name}-title">${isDelete ? 'Delete recurring event' : 'Save recurring event'}</h2>
      <div class="scope-dialog-options" role="radiogroup" aria-labelledby="${name}-title"></div>
      <div class="scope-dialog-actions">
        <button type="button" class="btn btn-ghost" data-act="cancel">Cancel</button>
        <button type="button" class="btn ${isDelete ? 'btn-danger' : 'btn-primary'}" data-act="confirm">${isDelete ? 'Delete' : 'Save'}</button>
      </div>`;
    const options = box.querySelector('.scope-dialog-options');
    for (const [value, label] of CHOICES) {
      const row = document.createElement('label');
      row.className = 'scope-option';
      row.innerHTML = `<input type="radio" name="${name}" value="${value}"><span></span>`;
      const radio = /** @type {HTMLInputElement} */ (row.firstElementChild);
      radio.checked = value === initial;
      row.lastElementChild.textContent = label;
      options.appendChild(row);
    }

    /** @type {(() => void)|null} */
    let release = null;

    /** @param {string|null} value */
    function finish(value) {
      if (release) release();
      overlay.remove();
      resolve(value);
    }
    function cancel() {
      finish(null);
    }
    function confirmChoice() {
      const picked = /** @type {HTMLInputElement|null} */ (
        box.querySelector(`input[name="${name}"]:checked`)
      );
      finish(picked ? picked.value : null);
    }

    box.querySelector('[data-act="cancel"]').addEventListener('click', cancel);
    box.querySelector('[data-act="confirm"]').addEventListener('click', confirmChoice);
    overlay.addEventListener('click', function onBackdrop(e) {
      if (e.target === overlay) cancel();
    });
    overlay.appendChild(box);
    document.body.appendChild(overlay);

    // Sits on top of the still-open event editor, so it takes the focus trap
    // from it until a choice or Cancel resolves the promise.
    release = trapFocus(box, {
      watchEl: overlay,
      initialFocus: /** @type {HTMLElement} */ (box.querySelector('input:checked')),
      onEscape: cancel,
    });
    box.setAttribute('aria-labelledby', `${name}-title`);
  });
}
