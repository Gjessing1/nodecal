import { icon } from './icons.js';

/**
 * The editor's action bar. It stays pinned to the bottom of the sheet while the
 * form scrolls, so Save is always one tap away. Delete is a quiet text button
 * on the far side: still there, but not competing with Save.
 * @param {{ prefix: string, canDelete: boolean }} opts - prefix: id prefix ('f' or 'tm')
 * @returns {string} HTML
 */
export function editorFooterHtml({ prefix, canDelete }) {
  const deleteBtn = canDelete
    ? `<button type="button" class="btn btn-text-danger" id="${prefix}-delete">${icon('delete', 'symbol-small')}Delete</button>`
    : '';
  return `
    <div class="modal-footer">
      ${deleteBtn}
      <span class="flex-1"></span>
      <button type="button" class="btn btn-ghost" id="${prefix}-cancel">Cancel</button>
      <button type="button" class="btn btn-primary" id="${prefix}-save">Save</button>
    </div>`;
}
