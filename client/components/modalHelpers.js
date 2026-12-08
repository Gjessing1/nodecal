/**
 * Shared modal UI helpers used by both the event modal (modalEditor.js)
 * and the task modal (taskModal.js).
 */

import { showDatePicker } from './datePicker.js';
import { esc } from '../app/utils.js';
import { mountPropertyRow } from './propertyRow.js';
import { icon } from './icons.js';
import { linkSummary } from './linkSummary.js';
import { linkHref, locationTarget } from '../app/externalLinks.js';
import { isNativeAndroid } from '../app/nativeAndroid.js';
import { overlappingEvents, overlapSentence } from '../app/eventOverlaps.js';

/**
 * Build a date-picker display button and append it to wrapEl.
 * Shows formatted date when a value is set; emptyLabel when empty.
 * Syncs with the hidden inputEl via change events so NLP can update it.
 *
 * @param {HTMLInputElement} inputEl  - hidden <input type="hidden"> holding YYYY-MM-DD
 * @param {HTMLElement}      wrapEl   - container to append the button into
 * @param {{ emptyLabel?: string, onSelect?: function, icon?: boolean }} [opts]
 *   icon — lead with a small calendar symbol, so the date reads as tappable
 */
export function buildDatePickerButton(inputEl, wrapEl, opts = {}) {
  if (!inputEl || !wrapEl) return;
  const emptyLabel = opts.emptyLabel || 'Pick date';
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = 'date-picker-btn';
  btn.setAttribute('aria-haspopup', 'dialog');
  let label = /** @type {HTMLElement} */ (btn);
  if (opts.icon) {
    btn.classList.add('has-icon');
    btn.innerHTML = `${icon('calendar_today', 'date-picker-icon')}<span class="date-picker-label"></span>`;
    label = /** @type {HTMLElement} */ (btn.querySelector('.date-picker-label'));
  }

  function refresh() {
    if (inputEl.value) {
      const d = new Date(inputEl.value + 'T00:00:00');
      label.textContent = d.toLocaleDateString('en-US', {
        weekday: 'short',
        month: 'short',
        day: 'numeric',
      });
    } else {
      label.textContent = emptyLabel;
    }
  }
  refresh();

  btn.addEventListener('click', () => {
    const cur = inputEl.value ? new Date(inputEl.value + 'T00:00:00') : new Date();
    showDatePicker(cur, (selected) => {
      const y = selected.getFullYear();
      const mo = String(selected.getMonth() + 1).padStart(2, '0');
      const d = String(selected.getDate()).padStart(2, '0');
      inputEl.value = `${y}-${mo}-${d}`;
      refresh();
      inputEl.dispatchEvent(new Event('change'));
      opts.onSelect?.(selected);
    });
  });
  inputEl.addEventListener('change', refresh);
  wrapEl.appendChild(btn);
}

/**
 * Location and link as two icon-led rows (see propertyRow.js), each opening
 * one full-width field. The link row names what it opens — a domain, or the
 * app and note of a deep link — rather than the raw, encoded URL. A set
 * location or link gets an icon beside it that opens it in one tap.
 *
 * @param {HTMLElement} wrap
 * @param {{ locId: string, urlId: string, initLoc?: string, initUrl?: string }} opts
 */
export function mountLocationUrlSection(wrap, opts) {
  const { locId, urlId } = opts;
  if (!wrap) return;
  const locRow = document.createElement('div');
  const locBody = document.createElement('div');
  locBody.innerHTML = `<input type="text" id="${locId}" value="${esc(opts.initLoc ?? '')}" placeholder="Add location" aria-label="Location" autocomplete="off" class="w-full">`;
  const urlRow = document.createElement('div');
  const urlBody = document.createElement('div');
  urlBody.innerHTML = `<input type="url" id="${urlId}" value="${esc(opts.initUrl ?? '')}" placeholder="https://…" aria-label="Link" autocomplete="off" class="w-full">`;
  wrap.replaceChildren(locRow, locBody, urlRow, urlBody);
  const locInput = /** @type {HTMLInputElement} */ (locBody.querySelector(`#${locId}`));
  const urlInput = /** @type {HTMLInputElement} */ (urlBody.querySelector(`#${urlId}`));

  const loc = mountPropertyRow(locRow, locBody, {
    icon: 'location_on',
    label: 'Location',
    emptyText: 'Not set',
    summarize: () => locInput.value,
    action: function locationAction() {
      const { href, onMap } = locationTarget(locInput.value, { native: isNativeAndroid() });
      if (onMap) return { href, icon: 'map', label: 'Open in maps' };
      return { href, icon: 'open_in_new', label: 'Open link' };
    },
  });
  const url = mountPropertyRow(urlRow, urlBody, {
    icon: 'link',
    label: 'Link',
    emptyText: 'Not set',
    summarize: () => linkSummary(urlInput.value),
    action: function linkAction() {
      return { href: linkHref(urlInput.value), icon: 'open_in_new', label: 'Open link' };
    },
  });
  // The open icon follows the field while it is being typed in.
  locInput.addEventListener('input', loc.refresh);
  urlInput.addEventListener('input', url.refresh);
}

/**
 * Wire category chip rendering, text input, and autocomplete into existing DOM elements.
 * Renders initial chips immediately and handles all user interaction.
 * Returns a controller with getCategories() for use at save time.
 *
 * @param {HTMLElement}  chipsEl     - container element for chip spans
 * @param {HTMLInputElement} inputEl - text input for new category
 * @param {HTMLElement}  addBtnEl    - '+' button (may be null)
 * @param {HTMLElement}  autoListEl  - autocomplete <ul>
 * @param {string[]}     modalCats   - mutable array (mutated in place)
 * @param {string[]}     existingCats - all known categories for autocomplete
 * @param {{ onAdd?: function, onRemove?: function }} [callbacks]
 * @returns {{ getCategories: function(): string[] }}
 */
export function wireCategoryUI(
  chipsEl,
  inputEl,
  addBtnEl,
  autoListEl,
  modalCats,
  existingCats,
  callbacks = {},
) {
  function renderChips() {
    chipsEl.innerHTML = '';
    for (const c of modalCats) {
      const chip = document.createElement('span');
      chip.className = 'task-cat-chip tm-cat-chip-rm';
      chip.textContent = c + ' ×';
      chip.dataset.cat = c;
      chip.addEventListener('click', () => {
        const idx = modalCats.indexOf(c);
        if (idx !== -1) {
          modalCats.splice(idx, 1);
          renderChips();
          callbacks.onRemove?.();
        }
      });
      chipsEl.appendChild(chip);
    }
  }
  renderChips();

  function addCategory(cat) {
    const c = cat.trim().toLowerCase();
    if (c && !modalCats.includes(c)) {
      modalCats.push(c);
      renderChips();
      callbacks.onAdd?.();
    }
  }

  function showAuto() {
    const q = inputEl.value.trim().toLowerCase();
    const matches = existingCats.filter((c) => !modalCats.includes(c) && c.startsWith(q));
    if (!matches.length) {
      autoListEl.style.display = 'none';
      return;
    }
    autoListEl.innerHTML = '';
    for (const cat of matches.slice(0, 8)) {
      const li = document.createElement('li');
      li.textContent = cat;
      li.addEventListener('mousedown', (e) => {
        e.preventDefault();
        addCategory(cat);
        inputEl.value = '';
        autoListEl.style.display = 'none';
      });
      autoListEl.appendChild(li);
    }
    autoListEl.style.display = '';
  }

  inputEl.addEventListener('input', showAuto);
  inputEl.addEventListener('blur', () =>
    setTimeout(() => {
      autoListEl.style.display = 'none';
    }, 150),
  );
  inputEl.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      addCategory(inputEl.value);
      inputEl.value = '';
      autoListEl.style.display = 'none';
    }
    if (e.key === 'Escape' && autoListEl.style.display !== 'none') {
      // The modal's focus trap closes the sheet on Escape, so consume the first
      // press here — it should only dismiss the suggestion list.
      e.stopPropagation();
      autoListEl.style.display = 'none';
    }
  });
  addBtnEl?.addEventListener('click', () => {
    addCategory(inputEl.value);
    inputEl.value = '';
    autoListEl.style.display = 'none';
  });

  return {
    getCategories() {
      const pending = inputEl.value.trim().toLowerCase();
      if (pending && !modalCats.includes(pending)) modalCats.push(pending);
      return [...modalCats];
    },
  };
}

/**
 * For an occurrence that has already been edited out of its series, a one-line
 * note in place of the scope question. Saving it never asks for a scope.
 *
 * That occurrence is a RECURRENCE-ID override of its own, so the three scopes
 * do not apply to it: "all" would edit the master it was detached from, and
 * "this and following" would cap the series at the override's new start, which
 * may be a different day than the occurrence it replaces.
 * @param {any} event
 * @returns {string} HTML
 */
export function detachedOccurrenceNoteHtml(event) {
  if (!event?.recurring || !event.recurrenceId) return '';
  return `
    <p class="field-hint occurrence-modified-note">
      This occurrence was edited separately from its series. Changes here apply to it alone.
    </p>`;
}

/**
 * Name the events a saved timed event shares time with, so the conflict the
 * grid marks with a dot is explained once the event is opened.
 * @param {any} event
 * @returns {string}
 */
export function overlapNoteHtml(event) {
  const sentence = overlapSentence(overlappingEvents(event));
  if (!sentence) return '';
  return `
    <p class="field-hint event-overlap-note">
      <span class="event-overlap-dot" aria-hidden="true"></span>${esc(sentence)}
    </p>`;
}
