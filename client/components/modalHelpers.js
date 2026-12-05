/**
 * Shared modal UI helpers used by both the event modal (modalEditor.js)
 * and the task modal (taskModal.js).
 */

import { showDatePicker } from './datePicker.js';
import { esc } from '../app/utils.js';
import { mountPropertyRow } from './propertyRow.js';
import { icon } from './icons.js';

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
 * Location and URL as one icon-led row (see propertyRow.js) whose collapsed
 * line shows what is set; the two inputs live in its body.
 *
 * @param {HTMLElement} wrap
 * @param {{ locId: string, urlId: string, initLoc?: string, initUrl?: string, showUrlLink?: boolean }} opts
 *   showUrlLink — event modal shows an "↗ Open" link; task modal does not
 */
export function mountLocationUrlSection(wrap, opts) {
  const { locId, urlId, showUrlLink = false } = opts;
  if (!wrap) return;
  const rowHost = document.createElement('div');
  const body = document.createElement('div');
  body.innerHTML = `
    <div class="modal-field">
      <label for="${locId}">Location</label>
      <input type="text" id="${locId}" value="${esc(opts.initLoc ?? '')}" placeholder="Location (optional)" autocomplete="off">
    </div>
    <div class="modal-field">
      <label for="${urlId}">URL</label>
      <input type="url" id="${urlId}" value="${esc(opts.initUrl ?? '')}" placeholder="https://…">
    </div>`;
  wrap.replaceChildren(rowHost, body);
  const locInput = /** @type {HTMLInputElement} */ (body.querySelector(`#${locId}`));
  const urlInput = /** @type {HTMLInputElement} */ (body.querySelector(`#${urlId}`));

  mountPropertyRow(rowHost, body, {
    icon: 'location_on',
    label: 'Location / URL',
    summarize: function summarizeLocation() {
      const parts = [locInput.value.trim(), urlInput.value.trim()];
      return parts.filter(Boolean).join(' · ');
    },
  });

  if (!showUrlLink) return;
  function updateUrlLink() {
    body.querySelector('.url-open-link')?.remove();
    if (!urlInput.value.trim()) return;
    const link = document.createElement('a');
    link.href = urlInput.value.trim();
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    link.textContent = '↗ Open';
    link.className = 'url-open-link btn btn-ghost';
    urlInput.parentElement.appendChild(link);
  }
  updateUrlLink();
  urlInput.addEventListener('input', updateUrlLink);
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

const SCOPE_HINTS = {
  single: 'Only this occurrence changes.',
  future: 'Changes will also affect future occurrences.',
  all: 'Changes apply to every occurrence, past and future.',
};

/**
 * The "Apply changes to" field for a recurring event — or, for an occurrence
 * that has already been edited out of its series, a note in place of it. It
 * stays in view rather than under a disclosure: it decides what Save touches.
 *
 * That occurrence is a RECURRENCE-ID override of its own, so the three scopes
 * do not apply to it: "all" would edit the master it was detached from, and
 * "this and following" would cap the series at the override's new start, which
 * may be a different day than the occurrence it replaces.
 * @param {any} event
 * @returns {string} HTML
 */
export function scopeFieldHtml(event) {
  if (!event?.recurring) return '';
  if (event.recurrenceId) {
    return `
    <p class="field-hint occurrence-modified-note">
      This occurrence was edited separately from its series. Changes here apply to it alone.
    </p>`;
  }
  return `
    <div class="modal-field">
      <label for="f-scope">Apply changes to</label>
      <select id="f-scope" aria-describedby="f-scope-hint">
        <option value="single">This event only</option>
        <option value="future" selected>This and following events</option>
        <option value="all">All events in series</option>
      </select>
      <p class="field-hint" id="f-scope-hint">${SCOPE_HINTS.future}</p>
    </div>`;
}

/**
 * Keep the scope hint in step with the chosen scope.
 * @param {ParentNode} root
 */
export function wireScopeHint(root) {
  const select = /** @type {HTMLSelectElement|null} */ (root.querySelector('#f-scope'));
  const hint = root.querySelector('#f-scope-hint');
  if (!select || !hint) return;
  select.addEventListener('change', function updateScopeHint() {
    hint.textContent = SCOPE_HINTS[select.value] || '';
  });
}
