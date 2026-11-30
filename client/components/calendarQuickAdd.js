import { state } from '../app/state.js';
import { formatTime } from '../app/utils.js';
import { effectiveTaskSource, resolveEventCalendar } from '../app/profileTargets.js';
import { parseTagsFromTitle } from '../app/taskUtils.js';
import { nlpEventEnd } from './eventTimes.js';
import { renderQuickAddTarget } from './quickAddTarget.js';
import { keepInputFocus, toggleKeepFocusMenu } from './keepFocusMenu.js';

/** @type {HTMLButtonElement} */
let kind;
/** @type {'event'|'task'} */
let kindValue = 'event';
/** @type {HTMLInputElement} */
let input;
/** @type {HTMLButtonElement} */
let submit;

export function renderCalendarQuickAdd() {
  kind.hidden = !state.config.enableTasksView;
  if (kind.hidden) kindValue = 'event';
  const isTask = kindValue === 'task';
  document.getElementById('cal-quickadd-kind-label').textContent = isTask ? 'Task' : 'Event';
  const label = kind.hidden ? 'Add an event' : 'Add an event or task';
  input.placeholder = `${label}...`;
  input.setAttribute('aria-label', label);
  submit.setAttribute('aria-label', isTask ? 'Add task' : 'Add event');
  if (isTask) document.getElementById('cal-quickadd-target').hidden = true;
  else renderQuickAddTarget();
}

async function parseText(text, isTask) {
  const res = await fetch(isTask ? '/api/nlp/parse-task' : '/api/nlp/parse', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ text }),
  });
  if (!res.ok) throw new Error('Quick-add parsing failed');
  return res.json();
}

/** @param {{onAddEvent: (data: any) => Promise<void>, onEditEvent: (title: string) => void,
 * onAddTask: (data: Partial<import('../app/state.js').Task>) => Promise<void>}} callbacks */
export function initCalendarQuickAdd({ onAddEvent, onEditEvent, onAddTask }) {
  kind = /** @type {HTMLButtonElement} */ (document.getElementById('cal-quickadd-kind'));
  input = /** @type {HTMLInputElement} */ (document.getElementById('cal-quickadd-input'));
  submit = /** @type {HTMLButtonElement} */ (document.getElementById('cal-quickadd-submit'));
  const feedback = document.getElementById('cal-quickadd-nlp-fb');
  let pendingPreview;
  let previewVersion = 0;

  function clearPreview() {
    clearTimeout(pendingPreview);
    previewVersion++;
    feedback.classList.add('hidden');
  }

  function handleInput() {
    clearPreview();
    const raw = input.value;
    const text = raw.trim();
    submit.disabled = !text;
    if (!text || kindValue === 'task') return;
    const version = previewVersion;
    pendingPreview = setTimeout(async function previewEvent() {
      try {
        const data = await parseText(text, false);
        if (version !== previewVersion || !data.parsed || !data.parsedText) return;
        feedback.replaceChildren();
        const index = raw.toLowerCase().indexOf(data.parsedText.toLowerCase());
        if (index >= 0) {
          const preview = document.createElement('div');
          preview.className = 'nlp-input-preview';
          const match = document.createElement('mark');
          match.className = 'nlp-match';
          match.textContent = raw.slice(index, index + data.parsedText.length);
          preview.append(raw.slice(0, index), match, raw.slice(index + data.parsedText.length));
          feedback.appendChild(preview);
        }
        const start = new Date(data.start);
        const timezone = state.config.timezone;
        const date = start.toLocaleDateString('en-US', {
          weekday: 'short',
          month: 'short',
          day: 'numeric',
          timeZone: data.allDay ? 'UTC' : timezone,
        });
        const time = data.allDay ? 'All day' : formatTime(start, state.config.timeFormat, timezone);
        const summary = document.createElement('div');
        summary.textContent = `${date} · ${time}${data.rrule ? ' · Repeats' : ''}`;
        feedback.appendChild(summary);
        feedback.classList.remove('hidden');
      } catch {
        // Preview is optional. Submitting still opens the editor when parsing fails.
      }
    }, 320);
  }

  async function submitQuickAdd(event) {
    event.preventDefault();
    if (state.isOffline || submit.disabled) return;
    const text = input.value.trim();
    const isTask = kindValue === 'task';
    const { title, tags } = isTask ? parseTagsFromTitle(text) : { title: text, tags: [] };
    if (!title) {
      input.value = '';
      handleInput();
      return;
    }
    const target = isTask ? effectiveTaskSource() : resolveEventCalendar();
    input.value = '';
    handleInput();
    const data = await parseText(title, isTask).catch(() => null);
    if (isTask) {
      await onAddTask({
        title: data?.title || title,
        due: data?.due || null,
        categories: tags,
        source: target || undefined,
        rrule: data?.rrule || undefined,
        xRecurringType: data?.xRecurringType || undefined,
        xRecurringInterval: data?.xRecurringInterval || undefined,
      });
    } else if (data?.parsed) {
      await onAddEvent({
        title: data.title,
        start: data.start,
        end: nlpEventEnd(data, state.config.defaultEventDuration),
        allDay: data.allDay,
        calendarId: target,
        description: '',
        rrule: data.rrule || undefined,
        alarmMinutes: state.config.alarmDefaultMinutes || null,
      });
    } else {
      onEditEvent(title);
    }
  }

  /** @param {'event'|'task'} value */
  function chooseKind(value) {
    kindValue = value;
    renderCalendarQuickAdd();
    handleInput();
  }
  // Menu and submit taps keep focus in the input so the keyboard stays open
  // and the bar does not drop and rise again under the finger.
  kind.addEventListener('mousedown', keepInputFocus);
  kind.addEventListener('click', function openKindMenu() {
    toggleKeepFocusMenu(
      kind,
      [
        { label: 'Event', checked: kindValue === 'event', onSelect: () => chooseKind('event') },
        { label: 'Task', checked: kindValue === 'task', onSelect: () => chooseKind('task') },
      ],
      { label: 'Quick-add type', input },
    );
  });
  submit.addEventListener('mousedown', keepInputFocus);
  input.addEventListener('input', handleInput);
  input.form.addEventListener('submit', submitQuickAdd);
  renderCalendarQuickAdd();
  handleInput();
}
