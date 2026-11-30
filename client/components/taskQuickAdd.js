import { state } from '../app/state.js';
import { getAllCategories, parseTagsFromTitle } from '../app/taskUtils.js';
import { localDateStr } from '../app/utils.js';
import { effectiveTaskSource, rememberTaskSource } from '../app/profileTargets.js';
import { openTaskModal } from './taskModal.js';
import { buildTaskQuickAddDetails } from './taskQuickAddDetails.js';
import { QUICK_CHIP_CLASSES, buildDueChip } from './taskQuickAddDue.js';
import { buildMenuChip, keepInputFocus, toggleKeepFocusMenu } from './keepFocusMenu.js';
import { icon } from './icons.js';

let _quickAddEl = null;
let _syncBoardFilters = null;
const statusByBoard = new Map();

export function destroyTaskQuickAdd() {
  if (_quickAddEl) {
    _quickAddEl.remove();
    _quickAddEl = null;
  }
  _syncBoardFilters = null;
  document.getElementById('app')?.classList.remove('tasks-quickadd-visible');
}

export function syncTaskQuickAddBoardFilters() {
  if (_syncBoardFilters) _syncBoardFilters();
}

export function focusTaskQuickAdd() {
  document.getElementById('task-quick-add-input')?.focus();
}

/**
 * @param {Record<string, Function|null>} callbacks
 * @param {{statusBoardId?: string, getFilters?: () => {source: string, category: string}}} [boardOptions]
 */
export function mountTaskQuickAdd(callbacks, boardOptions = {}) {
  destroyTaskQuickAdd();
  _quickAddEl = buildQuickAdd(callbacks, boardOptions);
  const app = document.getElementById('app');
  const bottomNav = document.getElementById('bottom-nav');
  if (bottomNav) app.insertBefore(_quickAddEl, bottomNav);
  app.classList.add('tasks-quickadd-visible');
}

/**
 * @param {Record<string, Function|null>} callbacks
 * @param {{statusBoardId?: string, getFilters?: () => {source: string, category: string}}} boardOptions
 */
function buildQuickAdd(callbacks, boardOptions) {
  const bar = document.createElement('div');
  bar.className = 'task-quickadd border-t border-border';

  const inputWrap = document.createElement('div');
  inputWrap.className = 'relative flex-1';

  const input = document.createElement('input');
  input.type = 'text';
  input.id = 'task-quick-add-input';
  input.className =
    'min-h-touch w-full rounded-fab border-0 bg-surface-high px-md py-sm text-body-large';
  input.placeholder = 'Add a task…';
  input.title =
    'Dates and #categories are picked up as you type, e.g. "buy milk tomorrow #groceries"';

  const autocompleteList = document.createElement('ul');
  autocompleteList.className = 'tasks-autocomplete';
  autocompleteList.style.display = 'none';

  function getCurrentHashWord() {
    const val = input.value;
    const pos = input.selectionStart;
    const before = val.slice(0, pos);
    const m = before.match(/#(\S*)$/);
    return m ? { word: m[0], partial: m[1], start: pos - m[0].length } : null;
  }

  function showAutocomplete() {
    const hw = getCurrentHashWord();
    if (!hw) {
      autocompleteList.style.display = 'none';
      return;
    }
    const hidden = state.config.hiddenCategories || [];
    const cats = getAllCategories(state.tasks).filter(
      (c) => !hidden.includes(c) && c.startsWith(hw.partial.toLowerCase()),
    );
    if (!cats.length) {
      autocompleteList.style.display = 'none';
      return;
    }

    autocompleteList.innerHTML = '';
    for (const cat of cats.slice(0, 8)) {
      const li = document.createElement('li');
      li.textContent = cat;
      li.addEventListener('mousedown', (e) => {
        e.preventDefault();
        const hw2 = getCurrentHashWord();
        if (!hw2) return;
        const val = input.value;
        input.value =
          val.slice(0, hw2.start) + '#' + cat + ' ' + val.slice(hw2.start + hw2.word.length);
        input.focus();
        autocompleteList.style.display = 'none';
      });
      autocompleteList.appendChild(li);
    }
    autocompleteList.style.display = '';
  }

  // NLP feedback shown below the input (similar to calendar quick-add)
  const nlpFb = document.createElement('div');
  nlpFb.className = 'nlp-feedback hidden';

  let nlpTimer = null;
  function updateNlpFeedback() {
    const raw = input.value.trim();
    if (!raw || raw.startsWith('#') || due.value()) {
      nlpFb.classList.add('hidden');
      return;
    }
    clearTimeout(nlpTimer);
    nlpTimer = setTimeout(async () => {
      try {
        const res = await fetch('/api/nlp/parse-task', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ text: raw }),
        });
        const data = await res.json();
        if (!data.parsed) {
          nlpFb.classList.add('hidden');
          return;
        }
        const parts = [];
        if (data.due) {
          const d = new Date(data.due + 'T00:00:00');
          const today = localDateStr(new Date());
          const tomorrow = localDateStr(new Date(Date.now() + 86400000));
          if (data.due === today) parts.push('Today');
          else if (data.due === tomorrow) parts.push('Tomorrow');
          else
            parts.push(
              d.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' }),
            );
        }
        if (data.rrule) parts.push('Repeats');
        else if (data.xRecurringType) parts.push('Repeats after done');
        if (parts.length) {
          nlpFb.textContent = parts.join(' · ');
          nlpFb.classList.remove('hidden');
        } else {
          nlpFb.classList.add('hidden');
        }
      } catch {
        nlpFb.classList.add('hidden');
      }
    }, 300);
  }

  input.addEventListener('input', () => {
    showAutocomplete();
    updateNlpFeedback();
  });
  input.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      autocompleteList.style.display = 'none';
    }
    if (e.key === 'Enter') {
      autocompleteList.style.display = 'none';
      nlpFb.classList.add('hidden');
      submit();
    }
  });
  input.addEventListener('blur', () => {
    setTimeout(() => {
      autocompleteList.style.display = 'none';
    }, 150);
  });

  inputWrap.appendChild(input);
  inputWrap.appendChild(autocompleteList);
  inputWrap.appendChild(nlpFb);

  const choices = document.createElement('div');
  // Due, status and source choices only show while the composer has focus, so
  // the resting bar is a single row above the navigation.
  choices.className = 'task-quickadd-extra mb-xs flex items-center gap-xs';

  const due = buildDueChip(input, function onDuePicked() {
    nlpFb.classList.add('hidden');
  });
  choices.append(due.chip);

  // One compact choice keeps quick-add usable on the status board without
  // adding a separate action button for every status.
  let selectedStatus = 'NEEDS-ACTION';
  if (boardOptions.statusBoardId) {
    selectedStatus = statusByBoard.get(boardOptions.statusBoardId) || selectedStatus;
    const statusLabels = { 'NEEDS-ACTION': 'To do', 'IN-PROCESS': 'Doing' };
    const status = buildMenuChip('New task status', QUICK_CHIP_CLASSES);
    status.setLabel(statusLabels[selectedStatus]);
    /** @param {string} value */
    function chooseStatus(value) {
      selectedStatus = value;
      statusByBoard.set(boardOptions.statusBoardId, value);
      status.setLabel(statusLabels[value]);
    }
    status.chip.addEventListener('click', function openStatusMenu() {
      const items = [];
      for (const [value, label] of Object.entries(statusLabels)) {
        items.push({
          label,
          checked: value === selectedStatus,
          onSelect: () => chooseStatus(value),
        });
      }
      toggleKeepFocusMenu(status.chip, items, { label: 'Status', input });
    });
    choices.prepend(status.chip);
  }

  // Boards can narrow the source; keep that as the add target until the user
  // deliberately chooses another source.
  let filterSource = boardOptions.getFilters?.().source || '';
  const sources = state.taskSources || [];
  const visibleSources = sources.filter((source) => !state.hiddenCalendars.has(source.url));
  const inlineSource = visibleSources.length > 1;
  function resolveSource() {
    const wanted = filterSource || effectiveTaskSource();
    if (sources.some((source) => source.url === wanted)) return wanted;
    return sources[0]?.url || null;
  }
  let selectedSource = resolveSource();
  let sourceExplicit = false;

  function currentFields(tags) {
    const categories = [...tags];
    const boardCategory = boardOptions.getFilters?.().category;
    if (boardCategory && !categories.includes(boardCategory)) categories.push(boardCategory);
    return {
      categories: categories.length ? categories : undefined,
      source: selectedSource || undefined,
      status: selectedStatus,
      ...details.read(),
    };
  }

  const details = buildTaskQuickAddDetails(
    function openFullEditor() {
      const { title, tags } = parseTagsFromTitle(input.value.trim());
      openTaskModal(
        { title, due: due.value(), ...currentFields(tags) },
        { onSave: (data) => callbacks.onAdd(data), onDelete: () => {} },
      );
    },
    {
      sources,
      source: selectedSource,
      inlineSource,
      input,
      onSourceChange(url) {
        sourceExplicit = true;
        selectedSource = url;
        rememberTaskSource(url);
      },
    },
  );
  if (details.sourceControl) {
    choices.insertBefore(details.sourceControl, due.chip);
  }
  _syncBoardFilters = function syncBoardFilters() {
    const nextSource = boardOptions.getFilters?.().source || '';
    if (nextSource === filterSource) return;
    filterSource = nextSource;
    if (sourceExplicit) return;
    selectedSource = resolveSource();
    details.setSource(selectedSource);
  };

  async function submit() {
    const raw = input.value.trim();
    if (!raw) return;
    const { title: rawTitle, tags } = parseTagsFromTitle(raw);
    if (!rawTitle) {
      input.value = '';
      return;
    }
    input.value = '';
    nlpFb.classList.add('hidden');
    const taskFields = currentFields(tags);

    // If user has selected a specific due date, use it and skip NLP date parsing
    const pickedDue = due.value();
    if (pickedDue) {
      due.clear();
      await callbacks.onAdd({
        title: rawTitle,
        due: pickedDue,
        ...taskFields,
      });
      return;
    }

    // Run NLP to extract date and recurrence from the title
    try {
      const res = await fetch('/api/nlp/parse-task', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text: rawTitle }),
      });
      const nlp = await res.json();
      if (nlp.parsed) {
        await callbacks.onAdd({
          title: nlp.title || rawTitle,
          due: nlp.due || null,
          ...taskFields,
          rrule: nlp.rrule || undefined,
          xRecurringType: nlp.xRecurringType || undefined,
          xRecurringInterval: nlp.xRecurringInterval || undefined,
        });
      } else {
        await callbacks.onAdd({
          title: rawTitle,
          due: null,
          ...taskFields,
        });
      }
    } catch {
      await callbacks.onAdd({
        title: rawTitle,
        due: null,
        ...taskFields,
      });
    }
  }

  const submitBtn = document.createElement('button');
  submitBtn.className = 'quickadd-submit ripple-target';
  submitBtn.innerHTML = icon('arrow_upward');
  submitBtn.setAttribute('aria-label', 'Quick add task');
  // Keeps the keyboard up so several tasks can be added in a row.
  submitBtn.addEventListener('mousedown', keepInputFocus);
  submitBtn.addEventListener('click', submit);

  const row = document.createElement('div');
  row.className = 'flex gap-sm';
  row.appendChild(inputWrap);
  row.appendChild(submitBtn);

  choices.appendChild(details.trigger);
  bar.appendChild(choices);
  bar.appendChild(details.panel);
  bar.appendChild(row);
  return bar;
}
