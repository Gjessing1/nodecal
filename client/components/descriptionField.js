import { createPickerOverlay } from './pickerOverlay.js';
import { icon } from './icons.js';
import { esc } from '../app/utils.js';

/**
 * A free-text field (event description, task notes). With text in it, it opens
 * as a preview of the beginning, capped in height and faded where it is cut,
 * that never scrolls on its own; a tap turns it into a textarea that grows with
 * the text, so the sheet stays the only scroller. Empty, it is the textarea.
 * The expand button opens a full-screen editor either way.
 * @param {{ id: string, label: string, value: string }} opts
 * @returns {string} HTML
 */
export function descriptionFieldHtml({ id, label, value }) {
  const hasText = !!value.trim();
  return `
    <div class="modal-field">
      <div class="field-label-row">
        <label for="${id}" id="${id}-label">${esc(label)}</label>
        <button type="button" class="field-expand-btn" id="${id}-expand" aria-label="Open ${esc(label.toLowerCase())} in full editor">${icon('open_in_full', 'symbol-small')}</button>
      </div>
      <div class="desc-preview" id="${id}-preview" role="button" tabindex="0" aria-labelledby="${id}-label"${hasText ? '' : ' hidden'}>${esc(value)}</div>
      <textarea id="${id}" class="grow-textarea" rows="2" placeholder="Add ${esc(label.toLowerCase())}"${hasText ? ' hidden' : ''}>${esc(value)}</textarea>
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
  const preview = /** @type {HTMLElement} */ (root.querySelector(`#${id}-preview`));
  const expandBtn = root.querySelector(`#${id}-expand`);

  function markClipped() {
    preview.classList.toggle('is-clipped', preview.scrollHeight > preview.clientHeight + 1);
  }

  function showPreview() {
    if (!textarea.value.trim()) return;
    preview.textContent = textarea.value;
    preview.hidden = false;
    textarea.hidden = true;
    markClipped();
  }

  function startEditing() {
    preview.hidden = true;
    textarea.hidden = false;
    fitToContent(textarea);
    // The caret goes to the start: the text the preview showed stays in view.
    textarea.focus({ preventScroll: true });
    textarea.setSelectionRange(0, 0);
  }

  preview.addEventListener('click', startEditing);
  preview.addEventListener('keydown', function editOnKey(e) {
    if (e.key !== 'Enter' && e.key !== ' ') return;
    e.preventDefault();
    startEditing();
  });
  // The label points at the textarea, which is hidden while previewing.
  root.querySelector(`#${id}-label`).addEventListener('click', function editFromLabel(e) {
    if (!textarea.hidden) return;
    e.preventDefault();
    startEditing();
  });
  textarea.addEventListener('blur', showPreview);
  textarea.addEventListener('input', function syncField() {
    fitToContent(textarea);
    if (!preview.hidden) preview.textContent = textarea.value;
  });
  // The sheet is revealed after the form is built; measure once it is shown.
  window.requestAnimationFrame?.(function measure() {
    fitToContent(textarea);
    if (!preview.hidden) markClipped();
  });
  expandBtn.addEventListener('click', () =>
    openFullEditor(textarea, label, function afterFullEditor() {
      if (textarea.hidden || document.activeElement !== textarea) showPreview();
    }),
  );
}

/**
 * A large editor stacked over the sheet. Every keystroke is copied back to the
 * inline field, so closing it any way — Done, Escape, a backdrop tap — keeps
 * what was typed.
 * @param {HTMLTextAreaElement} inline
 * @param {string} label
 * @param {() => void} onClose
 */
function openFullEditor(inline, label, onClose) {
  const { overlay, panel, close, mount } = createPickerOverlay({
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
    inline.dispatchEvent(new Event('input'));
  });
  panel.querySelector('.description-editor-done').addEventListener('click', close);
  // However it closes, the overlay leaves the DOM; refresh the preview then.
  const watcher = new MutationObserver(function onOverlayGone() {
    if (overlay.isConnected) return;
    watcher.disconnect();
    onClose();
  });
  watcher.observe(document.getElementById('app') || document.body, { childList: true });
  mount(big);
  big.setSelectionRange(big.value.length, big.value.length);
}
