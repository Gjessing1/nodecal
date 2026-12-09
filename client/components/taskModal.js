import { state } from '../app/state.js';
import { getAllCategories, visibleCategories, withUnshownCategories } from '../app/taskUtils.js';
import {
  priorityOptions,
  priorityToSave,
  readOnlyStatusRows,
  statusOptions,
} from './taskStatusFields.js';
import { esc } from '../app/utils.js';
import { linkHref, locationTarget } from '../app/externalLinks.js';
import { isNativeAndroid } from '../app/nativeAndroid.js';
import { buildRecurrenceEditor } from './recurrenceUI.js';
import { buildDatePickerButton, mountLocationUrlSection, wireCategoryUI } from './modalHelpers.js';
import { mountPropertyRow, selectedLabel } from './propertyRow.js';
import { repeatSummary } from './rruleParser.js';
import { descriptionFieldHtml, mountDescriptionField } from './descriptionField.js';
import { editorFooterHtml } from './editorFooter.js';
import { trapFocus } from './focusTrap.js';
import { confirmEditorDismiss, rememberEditorState } from './editorDiscard.js';
import { editorHeaderHtml, watchEditorScroll } from './editorSheet.js';
import { assistantEnabled, openAssistant } from './termatePanel.js';
import { taskContext } from '../app/assistantTaskContext.js';

const MODE_BTN_CLASSES = 'flex-1 border-r border-border p-sm text-sm last:border-r-0';

/**
 * Fixed / After done segment of the repeat toggle.
 * @param {boolean} active
 */
function modeBtnClasses(active) {
  if (active) return `${MODE_BTN_CLASSES} bg-accent text-on-accent`;
  return `${MODE_BTN_CLASSES} text-text-muted`;
}

/** @type {(() => void)|null} */
let releaseTrap = null;
/** @type {(() => void)|null} */
let stopScrollWatch = null;
let backdropWired = false;

/**
 * Close on a backdrop tap. Wired once per page rather than per open: the
 * overlay element is shared and outlives every individual modal.
 * @param {HTMLElement} overlay
 */
function wireBackdrop(overlay) {
  if (backdropWired) return;
  backdropWired = true;
  overlay.addEventListener('click', function onBackdropClick(e) {
    if (e.target === overlay) requestClose();
  });
}

/**
 * Reveal the sheet and hand it the keyboard. Focus lands on the sheet itself,
 * not on the title field, so opening a task on a phone does not raise the
 * on-screen keyboard over the form.
 * @param {HTMLElement} overlay
 * @param {HTMLElement} sheet
 * @param {string} label - accessible name for the dialog
 */
function showSheet(overlay, sheet, label) {
  wireBackdrop(overlay);
  sheet.scrollTop = 0;
  overlay.classList.remove('hidden');
  if (releaseTrap) releaseTrap();
  releaseTrap = trapFocus(sheet, { watchEl: overlay, label, onEscape: requestClose });
  stopScrollWatch?.();
  stopScrollWatch = watchEditorScroll(sheet);
  rememberEditorState(sheet);
}

/** Escape and the backdrop: ask first if anything changed. */
async function requestClose() {
  if (await confirmEditorDismiss()) closeTaskModal();
}

// Modal fields are inputs/selects; querySelector returns bare Element — cast
// once here instead of at every read/write site.
/**
 * @param {ParentNode} root
 * @param {string} sel
 * @returns {HTMLInputElement}
 */
function field(root, sel) {
  return /** @type {HTMLInputElement} */ (root.querySelector(sel));
}

export function openTaskModal(task, { onSave, onDelete }) {
  const overlay = document.getElementById('modal-overlay');
  const sheet = /** @type {HTMLElement} */ (overlay.querySelector('.modal-sheet'));

  const isRecAfterCompletion = task.recurringType === 'after-completion';
  const isRecRrule = task.recurringType === 'rrule';

  const hidden = state.config.hiddenCategories || [];
  const existingCats = getAllCategories(state.tasks).filter((c) => !hidden.includes(c));
  const taskCats = visibleCategories(task.categories || [], hidden);
  const heading = task.id || task.uid ? 'Edit task' : 'New task';

  sheet.innerHTML = `
    ${editorHeaderHtml({ heading, assistant: !!task.id && assistantEnabled() })}

    <div class="modal-field">
      <label>Title</label>
      <input type="text" id="tm-title" value="${esc(task.title || '')}" placeholder="Task title">
    </div>

    <div class="modal-field">
      <label>Due date</label>
      <input type="hidden" id="tm-due" value="${task.due || ''}">
      <div id="tm-due-wrap"></div>
    </div>

    ${descriptionFieldHtml({ id: 'tm-desc', label: 'Notes', value: task.description || '' })}

    <div class="prop-rows">
      <div id="tm-rec-row"></div>
      <div id="tm-rec-body">
        <div class="modal-field">
          <div class="mb-sm flex overflow-hidden rounded-sm border border-border" role="group" aria-label="Repeat mode">
            <button type="button" class="${modeBtnClasses(!isRecAfterCompletion)}" data-mode="fixed">Fixed</button>
            <button type="button" class="${modeBtnClasses(isRecAfterCompletion)}" data-mode="after">After done</button>
          </div>
          <div id="tm-rec-preset-target" style="${isRecAfterCompletion ? 'display:none' : ''}"></div>
          <div id="tm-rec-after" style="${isRecAfterCompletion ? '' : 'display:none'}">
            <div class="mt-xs flex flex-nowrap items-center gap-sm text-md">
              Every
              <!-- The width is important: .modal-field input stretches inputs to 100%. -->
              <input type="number" id="tm-after-n" class="w-after-field! p-sm text-center text-md" min="1" max="999"
                     aria-label="Interval"
                     value="${esc(task.recurringInterval?.replace(/[dw]$/, '') || '1')}">
              <select id="tm-after-unit" class="min-w-after-unit p-sm text-md" aria-label="Unit">
                <option value="d"${/d$/.test(task.recurringInterval || '') ? ' selected' : ''}>day(s)</option>
                <option value="w"${/w$/.test(task.recurringInterval || '') ? ' selected' : ''}>week(s)</option>
              </select>
              after completion
            </div>
          </div>
        </div>
        <div id="tm-rec-fixed" style="${isRecAfterCompletion ? 'display:none' : ''}"
             data-rrule="${esc(isRecRrule ? task.rrule || '' : '')}"></div>
      </div>

      <div id="tm-reminder-row"></div>
      <div id="tm-reminder-body">
        <div class="modal-field">
          <label for="tm-reminder">Remind me</label>
          <select id="tm-reminder">
            <option value="none"           ${!task.taskReminder || task.taskReminder === 'none' ? 'selected' : ''}>None</option>
            <option value="on-due"         ${task.taskReminder === 'on-due' ? 'selected' : ''}>Morning on due</option>
            <option value="evening-due"    ${task.taskReminder === 'evening-due' ? 'selected' : ''}>Evening on due</option>
            <option value="morning-before" ${task.taskReminder === 'morning-before' ? 'selected' : ''}>Morning before</option>
            <option value="evening-before" ${task.taskReminder === 'evening-before' ? 'selected' : ''}>Evening before</option>
            <option value="custom"         ${task.taskReminder?.startsWith('custom') ? 'selected' : ''}>Custom…</option>
          </select>
        </div>
        <div class="modal-field" id="tm-reminder-custom-row" style="${task.taskReminder?.startsWith('custom') ? '' : 'display:none'}">
          <label for="tm-reminder-custom-hours">Hours before morning time on due date</label>
          <input type="number" id="tm-reminder-custom-hours" value="${task.taskReminder?.startsWith('custom') ? task.taskReminder.replace('custom-', '').replace('h', '') : ''}" min="1" max="720" placeholder="e.g. 4">
        </div>
      </div>

      <div id="tm-location-url-wrap"></div>

      <div id="tm-cat-row"></div>
      <div id="tm-cat-body">
        <div class="tm-cats-combined">
          <div id="tm-cats-chips" class="tm-cats-chips-inline"></div>
          <input type="text" id="tm-cat-input" placeholder="Add category…" autocomplete="off" aria-label="Add category">
          <button type="button" id="tm-cat-add" class="btn btn-ghost tm-cat-add-btn" aria-label="Add category">+</button>
          <ul class="tasks-autocomplete tm-cat-autocomplete" style="display:none"></ul>
        </div>
      </div>
    </div>

    <div class="modal-row">
      <div class="modal-field">
        <label for="tm-priority">Priority</label>
        <select id="tm-priority">${priorityOptions(task)}</select>
      </div>
      <div class="modal-field">
        <label for="tm-status">Status</label>
        <select id="tm-status">${statusOptions(task)}</select>
      </div>
    </div>

    ${editorFooterHtml({ prefix: 'tm', canDelete: !!task.uid })}
  `;

  // ── Due date picker button ─────────────────────────────────────────────────
  buildDatePickerButton(sheet.querySelector('#tm-due'), sheet.querySelector('#tm-due-wrap'), {
    emptyLabel: 'No due date',
  });

  // ── Location / URL (collapsible) ─────────────────────────────────────────
  mountLocationUrlSection(sheet.querySelector('#tm-location-url-wrap'), {
    locId: 'tm-location',
    urlId: 'tm-url',
    initLoc: task.location || '',
    initUrl: task.url || '',
  });

  mountDescriptionField(sheet, { id: 'tm-desc', label: 'Notes' });

  // ── Categories ────────────────────────────────────────────────────────────
  const modalCats = [...taskCats];
  const catCtrl = wireCategoryUI(
    sheet.querySelector('#tm-cats-chips'),
    sheet.querySelector('#tm-cat-input'),
    sheet.querySelector('#tm-cat-add'),
    sheet.querySelector('.tm-cat-autocomplete'),
    modalCats,
    existingCats,
  );
  mountPropertyRow(sheet.querySelector('#tm-cat-row'), sheet.querySelector('#tm-cat-body'), {
    icon: 'sell',
    label: 'Categories',
    summarize: () => modalCats.join(', '),
    chips: () => modalCats,
  });

  // ── Reminder ──────────────────────────────────────────────────────────────
  const reminderSel = /** @type {HTMLSelectElement} */ (sheet.querySelector('#tm-reminder'));
  mountPropertyRow(
    sheet.querySelector('#tm-reminder-row'),
    sheet.querySelector('#tm-reminder-body'),
    {
      icon: 'notifications',
      label: 'Reminder',
      summarize: function summarizeReminder() {
        if (reminderSel.value === 'none') return '';
        if (reminderSel.value !== 'custom') return selectedLabel(reminderSel);
        const hours = parseInt(field(sheet, '#tm-reminder-custom-hours').value);
        return hours > 0 ? `${hours} h before morning on due date` : '';
      },
    },
  );

  // ── Recurrence mode toggle + editor ──────────────────────────────────────
  const fixedContainer = /** @type {HTMLElement} */ (sheet.querySelector('#tm-rec-fixed'));
  const afterContainer = /** @type {HTMLElement} */ (sheet.querySelector('#tm-rec-after'));
  const presetTarget = /** @type {HTMLElement} */ (sheet.querySelector('#tm-rec-preset-target'));
  let recMode = isRecAfterCompletion ? 'after' : 'fixed';

  if (fixedContainer && presetTarget) {
    const dueEl = field(sheet, '#tm-due');
    const dueDate = dueEl?.value ? new Date(dueEl.value + 'T00:00:00') : new Date();
    // presetContainer receives the preset select; returned root is the sub-UI
    const recSubRoot = buildRecurrenceEditor(
      dueDate,
      isRecRrule ? task.rrule || null : null,
      (newRrule) => {
        fixedContainer.dataset.rrule = newRrule || '';
      },
      { hideWeekdays: true, presetContainer: presetTarget },
    );
    fixedContainer.appendChild(recSubRoot);
  }

  /** @type {NodeListOf<HTMLElement>} */ (sheet.querySelectorAll('button[data-mode]')).forEach(
    (btn) => {
      btn.addEventListener('click', () => {
        recMode = btn.dataset.mode;
        /** @type {NodeListOf<HTMLElement>} */ (
          sheet.querySelectorAll('button[data-mode]')
        ).forEach((b) => {
          b.className = modeBtnClasses(b.dataset.mode === recMode);
        });
        if (presetTarget) presetTarget.style.display = recMode === 'fixed' ? '' : 'none';
        if (fixedContainer) fixedContainer.style.display = recMode === 'fixed' ? '' : 'none';
        if (afterContainer) afterContainer.style.display = recMode === 'after' ? '' : 'none';
      });
    },
  );

  mountPropertyRow(sheet.querySelector('#tm-rec-row'), sheet.querySelector('#tm-rec-body'), {
    icon: 'repeat',
    label: 'Repeat',
    summarize: function summarizeTaskRepeat() {
      if (recMode === 'after') {
        const n = parseInt(field(sheet, '#tm-after-n').value) || 1;
        const unit = field(sheet, '#tm-after-unit').value === 'w' ? 'week' : 'day';
        return `${n} ${unit}${n === 1 ? '' : 's'} after done`;
      }
      return repeatSummary(fixedContainer?.dataset.rrule);
    },
  });

  sheet.querySelector('#tm-reminder').addEventListener('change', (e) => {
    /** @type {HTMLElement} */ (sheet.querySelector('#tm-reminder-custom-row')).style.display =
      /** @type {HTMLSelectElement} */ (e.target).value === 'custom' ? '' : 'none';
  });

  function readTaskForm() {
    return {
      title: field(sheet, '#tm-title').value.trim(),
      due: field(sheet, '#tm-due').value || null,
      description: field(sheet, '#tm-desc').value.trim(),
      priority: priorityToSave(task, field(sheet, '#tm-priority').value),
      status: field(sheet, '#tm-status').value,
      categories: catCtrl.getCategories(),
    };
  }

  sheet.querySelector('#f-close-dialog').addEventListener('click', requestClose);
  sheet.querySelector('#f-assistant')?.addEventListener('click', function askAboutTask(event) {
    const list = state.taskSources.find((source) => source.url === task.source);
    const data = {
      ...readTaskForm(),
      id: task.id,
      important: task.important || task.categories?.includes('important'),
    };
    openAssistant(taskContext(data, list?.name || ''), event.currentTarget);
  });
  sheet.querySelector('#tm-save').addEventListener('click', () => {
    const data = readTaskForm();
    if (!data.title) {
      alert('Title is required');
      return;
    }

    let rrule = null,
      xRecurringType = null,
      xRecurringInterval = null;
    if (recMode === 'after') {
      const n = parseInt(field(sheet, '#tm-after-n')?.value) || 1;
      const unit = field(sheet, '#tm-after-unit')?.value || 'd';
      xRecurringType = 'after-completion';
      xRecurringInterval = `${n}${unit}`;
    } else {
      const fixedCont = /** @type {HTMLElement} */ (sheet.querySelector('#tm-rec-fixed'));
      rrule = fixedCont ? fixedCont.dataset.rrule || null : null;
    }

    let completed = null;
    if (data.status === 'COMPLETED') {
      // Re-saving a finished task must not move its completion to today.
      completed =
        task.status === 'COMPLETED' && task.completed ? task.completed : new Date().toISOString();
    }
    onSave({
      ...data,
      location: field(sheet, '#tm-location-url-wrap #tm-location')?.value.trim() || '',
      url: field(sheet, '#tm-location-url-wrap #tm-url')?.value.trim() || '',
      categories: withUnshownCategories(task.categories, data.categories, hidden),
      completed,
      // Carry the source the modal was opened with so new tasks land in the
      // profile's task source (passed in by the caller) instead of the
      // server's sources[0] fallback. Harmless for edits — the PUT path keys
      // off the existing task's source, not this field.
      source: task.source || undefined,
      rrule,
      xRecurringType,
      xRecurringInterval,
      taskReminder: (() => {
        const v = field(sheet, '#tm-reminder')?.value || 'none';
        if (v === 'custom') {
          const h = parseInt(field(sheet, '#tm-reminder-custom-hours')?.value || '0');
          return h > 0 ? `custom-${h}h` : 'none';
        }
        return v;
      })(),
    });
    closeTaskModal();
  });

  if (task.uid) {
    sheet.querySelector('#tm-delete').addEventListener('click', () => {
      if (confirm('Delete this task?')) {
        onDelete(task);
        closeTaskModal();
      }
    });
  }
  sheet.querySelector('#tm-cancel').addEventListener('click', closeTaskModal);
  showSheet(overlay, sheet, heading);
}

/** Open a cached task without exposing any mutation controls. */
export function openReadOnlyTaskModal(task) {
  const overlay = document.getElementById('modal-overlay');
  const sheet = /** @type {HTMLElement} */ (overlay.querySelector('.modal-sheet'));
  const source = state.taskSources.find((item) => item.url === task.source);
  const categories = visibleCategories(task.categories || [], state.config.hiddenCategories || []);
  const due = task.due
    ? new Date(task.due + 'T00:00:00').toLocaleDateString('en-US', {
        weekday: 'short',
        year: 'numeric',
        month: 'short',
        day: 'numeric',
      })
    : 'No due date';

  const rows = [
    '<div class="modal-handle"></div>',
    `<div class="modal-field"><div class="modal-title">${esc(task.title || '(No title)')}</div><div class="readonly-badge">${state.isOffline ? 'Offline copy · ' : ''}Read-only</div></div>`,
    `<div class="readonly-row"><span class="readonly-label">Due</span> ${esc(due)}</div>`,
  ];
  rows.push(...readOnlyStatusRows(task));
  if (source || task.source) {
    rows.push(
      `<div class="readonly-row"><span class="readonly-label">List</span> ${esc(source?.name || task.source)}</div>`,
    );
  }
  if (categories.length) {
    rows.push(
      `<div class="readonly-row"><span class="readonly-label">Categories</span> ${esc(categories.join(', '))}</div>`,
    );
  }
  if (task.location) {
    rows.push(
      `<div class="readonly-row"><span class="readonly-label">Location</span> <a href="${esc(locationTarget(task.location, { native: isNativeAndroid() }).href)}" target="_blank" rel="noopener noreferrer">${esc(task.location)}</a></div>`,
    );
  }
  if (task.rrule || task.xRecurringType) {
    rows.push(
      `<div class="readonly-row"><span class="readonly-label">Repeat</span> ${esc(task.xRecurringType === 'after-completion' ? `After completion${task.xRecurringInterval ? ` · ${task.xRecurringInterval}` : ''}` : task.rrule)}</div>`,
    );
  }
  if (task.taskReminder && task.taskReminder !== 'none') {
    rows.push(
      `<div class="readonly-row"><span class="readonly-label">Reminder</span> ${esc(task.taskReminder)}</div>`,
    );
  }
  if (task.description)
    rows.push(`<div class="readonly-row readonly-desc">${esc(task.description)}</div>`);
  if (task.url) {
    const href = linkHref(task.url);
    const value = href
      ? `<a href="${esc(href)}" target="_blank" rel="noopener noreferrer">${esc(task.url)}</a>`
      : esc(task.url);
    rows.push(`<div class="readonly-row"><span class="readonly-label">URL</span> ${value}</div>`);
  }
  rows.push(
    '<div class="modal-actions"><button class="btn btn-ghost" id="tm-close">Close</button></div>',
  );
  sheet.innerHTML = rows.join('');
  sheet.querySelector('#tm-close').addEventListener('click', closeTaskModal);
  showSheet(overlay, sheet, 'Task details');
}

export function closeTaskModal() {
  document.getElementById('modal-overlay').classList.add('hidden');
  if (releaseTrap) releaseTrap();
  releaseTrap = null;
  stopScrollWatch?.();
  stopScrollWatch = null;
}
