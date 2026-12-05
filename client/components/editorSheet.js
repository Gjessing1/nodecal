import { icon } from './icons.js';
import { esc } from '../app/utils.js';

/**
 * The editor's pinned header: the drag handle and one compact row with the
 * heading and, on the right, the editor's own actions (duplicate). It stays in
 * view while the form scrolls, so the sheet never loses its context and the
 * content is clipped below it rather than against the status bar.
 * @param {{ heading: string, duplicate?: boolean }} opts
 * @returns {string} HTML
 */
export function editorHeaderHtml({ heading, duplicate = false }) {
  const duplicateBtn = duplicate
    ? `<button type="button" class="editor-header-action" id="f-duplicate" aria-label="Duplicate event" title="Duplicate event">${icon('content_copy')}</button>`
    : '';
  return `
    <div class="editor-header">
      <div class="modal-handle" aria-hidden="true"></div>
      <div class="editor-header-row">
        <h2 class="editor-heading">${esc(heading)}</h2>
        ${duplicateBtn}
      </div>
    </div>`;
}

/**
 * Behaviour of the sheet as the editor's one scroll container: the header
 * gains a divider once content passes under it, and when the on-screen
 * keyboard shrinks the viewport the focused field is scrolled back into view
 * (scroll-padding in editor.css keeps it clear of the header and action bar).
 * @param {HTMLElement} sheet
 * @returns {() => void} stops watching
 */
export function watchEditorScroll(sheet) {
  const header = sheet.querySelector('.editor-header');

  function markScrolled() {
    header?.classList.toggle('is-scrolled', sheet.scrollTop > 0);
  }

  function revealFocused() {
    const focused = document.activeElement;
    if (!(focused instanceof HTMLElement) || !sheet.contains(focused)) return;
    if (!focused.matches('input, textarea, select')) return;
    focused.scrollIntoView({ block: 'nearest' });
  }

  sheet.addEventListener('scroll', markScrolled, { passive: true });
  window.addEventListener('resize', revealFocused);
  markScrolled();
  return function stopWatching() {
    sheet.removeEventListener('scroll', markScrolled);
    window.removeEventListener('resize', revealFocused);
  };
}
