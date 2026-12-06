import { calendarById, state } from './state.js';
import { toDateInputValue, localDateStr } from './utils.js';
import { shiftDateStr, shiftLabel, weekStart } from './dayWindow.js';
import { profileShowsWeekends, profileWeekHours } from './profiles.js';
import { eventContext, timeOpts } from './termateContext.js';
import { calendarRangeContext } from './assistantRangeContext.js';
import { taskListContext } from './assistantTaskContext.js';
import { sparkleIcon } from '../components/icons.js';
import { showDropdownMenu } from '../components/dropdownMenu.js';
import { assistantEnabled, openAssistant } from '../components/termatePanel.js';

const EVENT_TARGETS =
  '.event-block[data-id], .allday-span[data-id], .month-event-chip[data-id], .event-card[data-id]';

/** @param {string} id */
function calendarName(id) {
  return calendarById(id)?.name || '';
}

/** @param {string} today */
function viewRange(today) {
  const selected = state.selectedDate;
  if (state.activeView === 'week') {
    const start = weekStart(selected);
    return [localDateStr(start), localDateStr(shiftLabel(start, profileShowsWeekends() ? 6 : 4))];
  }
  if (state.activeView === 'month') {
    const year = selected.getFullYear();
    const month = selected.getMonth();
    return [localDateStr(new Date(year, month, 1)), localDateStr(new Date(year, month + 1, 0))];
  }
  if (state.activeView === 'agenda') return [today, shiftDateStr(today, 13)];
  const day = localDateStr(selected);
  return [day, day];
}

/** @param {HTMLElement} container @param {() => void} closeMenu */
export function initAssistantActions(container, closeMenu) {
  const button = document.getElementById('assistant-btn');
  button.insertAdjacentHTML('afterbegin', sparkleIcon('text-text-muted'));
  document.getElementById('search-assistant').innerHTML = sparkleIcon();
  const more = document.getElementById('more-btn');
  button.addEventListener('click', function openViewAssistant() {
    closeMenu();
    const opts = timeOpts(state.config);
    const now = new Date();
    const today = toDateInputValue(now, opts.timezone);
    if (state.activeView === 'tasks') {
      openAssistant(taskListContext(state.tasks, state.hiddenCalendars, today), more);
      return;
    }
    const [first, last] = viewRange(today);
    const context = calendarRangeContext(first, last, state.events, {
      ...opts,
      now,
      calendarName,
      hours: profileWeekHours(),
      hiddenCalendars: state.hiddenCalendars,
      view: state.activeView,
      upcomingTasks: state.activeView === 'agenda' ? state.tasks : undefined,
    });
    openAssistant(context, more);
  });

  const finePointer = window.matchMedia('(hover: hover) and (pointer: fine)');
  container.addEventListener('contextmenu', function openEventMenu(e) {
    if (!assistantEnabled() || !finePointer.matches || !(e.target instanceof Element)) return;
    const anchor = /** @type {HTMLElement | null} */ (e.target.closest(EVENT_TARGETS));
    if (!anchor) return;
    const event = state.events.find((item) => item.id === anchor.dataset.id);
    if (!event) return;
    e.preventDefault();

    showDropdownMenu(
      anchor,
      [
        {
          items: [
            {
              label: 'Open in Assistant',
              iconHtml: sparkleIcon('symbol-small'),
              onSelect: function openEventAssistant() {
                const context = eventContext(
                  event,
                  calendarName(event.calendarId),
                  timeOpts(state.config),
                );
                openAssistant(context, anchor.tabIndex >= 0 ? anchor : more);
              },
            },
          ],
        },
      ],
      { label: 'Event actions', point: { x: e.clientX, y: e.clientY } },
    );
  });
}

export function updateAssistantButton() {
  for (const id of ['assistant-btn', 'search-assistant']) {
    document.getElementById(id).classList.toggle('hidden', !assistantEnabled());
  }
}
