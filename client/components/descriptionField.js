import { createPickerOverlay } from './pickerOverlay.js';
import { icon } from './icons.js';
import { esc } from '../app/utils.js';

/**
 * A free-text field (event description, task notes) that starts two lines high,
 * grows with its content up to a cap, and opens a full editor for long text.
 * @param {{ id: string, label: string, value: string }} opts
 * @returns {string} HTML
 */
export function descriptionFieldHtml({ id, label, value }) {
  return `
    <div class="modal-field">
      <div class="field-label-row">
        <label for="${id}">${esc(label)}</label>
        <button type="button" class="field-expand-btn" id="${id}-expand" aria-label="Open ${esc(label.toLowerCase())} in full editor">${icon('open_in_full', 'symbol-small')}</button>
      </div>
      <textarea id="${id}" class="grow-textarea" rows="2">${esc(value)}</textarea>
    </div>`;
}

// Where CSS can size the field to its text, it does; elsewhere the height is
// set from scrollHeight, and the CSS max-height still caps it.
const cssSizesToContent =
  typeof CSS !== 'undefined' && CSS.supports?.('field-sizing', 'content') === true;

/** @param {HTMLTextAreaElement} textarea */
function fitToContent(textarea) {
  if (cssSizesToContent || !textarea.isConnected) return;
  textarea.style.height = 'auto';
  // Hidden (the sheet is not shown yet) — measure on the next frame instead.
  if (textarea.scrollHeight === 0) return;
  const border = textarea.offsetHeight - textarea.clientHeight;
  textarea.style.height = `${textarea.scrollHeight + border}px`;
}

/**
 * Wire the field rendered by descriptionFieldHtml inside `root`.
 * @param {ParentNode} root
 * @param {{ id: string, label: string }} opts
 */
export function mountDescriptionField(root, { id, label }) {
  const textarea = /** @type {HTMLTextAreaElement} */ (root.querySelector(`#${id}`));
  const expandBtn = root.querySelector(`#${id}-expand`);
  textarea.addEventListener('input', () => fitToContent(textarea));
  // The sheet is revealed after the form is built; measure once it is shown.
  window.requestAnimationFrame?.(() => fitToContent(textarea));
  expandBtn.addEventListener('click', () => openFullEditor(textarea, label));
}

/**
 * A large editor stacked over the sheet. Every keystroke is copied back to the
 * inline field, so closing it any way — Done, Escape, a backdrop tap — keeps
 * what was typed.
 * @param {HTMLTextAreaElement} inline
 * @param {string} label
 */
function openFullEditor(inline, label) {
  const { panel, close, mount } = createPickerOverlay({
    id: 'description-editor-overlay',
    label,
    panelClass: 'description-editor',
  });
  panel.innerHTML = `
    <div class="flex items-center justify-between gap-sm">
      <h2 class="text-title-large">${esc(label)}</h2>
      <button type="button" class="btn btn-primary description-editor-done">Done</button>
    </div>
    <textarea class="description-editor-text" aria-label="${esc(label)}"></textarea>`;
  const big = /** @type {HTMLTextAreaElement} */ (panel.querySelector('textarea'));
  big.value = inline.value;
  big.addEventListener('input', function copyBack() {
    inline.value = big.value;
    fitToContent(inline);
  });
  panel.querySelector('.description-editor-done').addEventListener('click', close);
  mount(big);
  big.setSelectionRange(big.value.length, big.value.length);
}
