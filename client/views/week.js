import { state } from '../app/state.js';
import { profileShowsWeekends } from '../app/profiles.js';
import { localDateStr } from '../app/utils.js';
import { HOUR_HEIGHT, updateCurrentTimeLine, timeToTop } from '../components/timeGrid.js';
import { taskSourceVisible } from '../app/taskUtils.js';
import { buildAllDayRow } from './weekAllDay.js';
import { shiftLabel, todayStr } from '../app/dayWindow.js';
import { buildWeekDayHeaders, buildWeekNavigation } from './weekHeader.js';
import { observeWeekEventLabels } from './weekEventLabels.js';
import { buildWeekGrid } from './weekGrid.js';
import { initWeekGridInteractions } from './weekGridInteractions.js';

let timerId = null;
let _container = null;
let _lastRenderedWeek = null;
let labelObserver = null;
let gutterObserver = null;
let fillObserver = null;
let cancelGestures = null;

/** Return the Monday of the week containing `date`. */
function weekStart(date) {
  return shiftLabel(date, -((date.getDay() + 6) % 7));
}

/**
 * Render the week view into container.
 * @param {HTMLElement} container
 * @param {object} callbacks - { onEventClick, onEventMove, onEventResize }
 */
export function renderWeek(container, callbacks) {
  _container = container;
  container.classList.add('internal-scroll');
  if (timerId) {
    clearInterval(timerId);
    timerId = null;
  }
  labelObserver?.disconnect();
  gutterObserver?.disconnect();
  fillObserver?.disconnect();
  cancelGestures?.();

  const wStart = weekStart(state.selectedDate);
  const dayCount = profileShowsWeekends() ? 7 : 5;
  const days = Array.from({ length: dayCount }, (_, i) => shiftLabel(wStart, i));
  const lastDay = days.at(-1);
  const tz = state.config.timezone;
  // "Today" is the current date in the configured zone, not the browser's — near
  // midnight the two are different days, and the column marked today has to be
  // the one the now-line is drawn in.
  const todayDateStr = todayStr(tz);

  // Re-rendering the same week (completing a task, editing an event) rebuilds the grid;
  // keep the scroll position instead of snapping back to the current time.
  const weekKey = localDateStr(wStart);
  const previousScroll = container.querySelector('.week-grid-scroll');
  const scrollTop = _lastRenderedWeek === weekKey ? previousScroll?.scrollTop : undefined;
  if (_lastRenderedWeek !== weekKey) state.selectedWeekEventId = null;
  _lastRenderedWeek = weekKey;

  container.innerHTML = '';

  // Navigation bar
  container.appendChild(
    buildWeekNavigation(wStart, lastDay, () => renderWeek(container, callbacks)),
  );

  // All-day row (events + optional tasks). All-day events are stored at UTC
  // midnight, so the week window is compared as date strings — new Date() here
  // shifts them by the browser offset and drags in the neighbouring day.
  const weekStartStr = localDateStr(wStart);
  const weekEndStr = localDateStr(lastDay);
  const allDayEvents = state.events.filter((ev) => {
    if (state.hiddenCalendars.has(ev.calendarId)) return false;
    if (!ev.allDay) return false;
    return ev.start.slice(0, 10) <= weekEndStr && ev.end.slice(0, 10) > weekStartStr;
  });
  const showTasksWeek = state.config.showTasksOnWeek ?? state.config.showTasksOnCalendar ?? false;
  const allDayTasks = showTasksWeek
    ? state.tasks.filter(
        (t) =>
          t.status !== 'COMPLETED' &&
          t.due &&
          days.some((d) => localDateStr(d) === t.due) &&
          taskSourceVisible(t, state.hiddenCalendars),
      )
    : [];
  if (allDayEvents.length > 0 || allDayTasks.length > 0) {
    container.appendChild(buildAllDayRow(days, allDayEvents, allDayTasks, todayDateStr, callbacks));
  }

  // Day-column headers (date numbers open the day popup on tap)
  container.appendChild(buildWeekDayHeaders(days, todayDateStr, callbacks));

  const view = buildWeekGrid(days, todayDateStr, tz, callbacks);
  const { scroll, timeLine, timeColumn, hours } = view;
  fillObserver = view.fillObserver;
  container.appendChild(scroll);
  cancelGestures = initWeekGridInteractions(view, navigate, callbacks);
  labelObserver = observeWeekEventLabels(container);
  // The scroll grid sizes the gutter to its hour labels. Keep the frozen rows aligned with it.
  gutterObserver = new ResizeObserver(function alignWeekRows([entry]) {
    container.style.setProperty('--week-time-gutter', `${entry.contentRect.width}px`);
  });
  gutterObserver.observe(timeColumn);

  function navigate(offset) {
    state.selectedDate = shiftLabel(wStart, offset);
    renderWeek(container, callbacks);
  }

  // Scroll to current time when the week changes
  requestAnimationFrame(() => {
    if (scrollTop !== undefined) {
      scroll.scrollTop = scrollTop;
      return;
    }
    const fromWindowTop = timeToTop(new Date(), tz) - hours.start * HOUR_HEIGHT;
    const offset = Math.max(0, (fromWindowTop - 128) * view.currentZoom());
    scroll.scrollTop = offset;
  });

  if (timeLine) {
    timerId = setInterval(() => updateCurrentTimeLine(timeLine, tz), 60000);
  }
}

/** Forget the kept scroll position so the next render snaps to the current time again. */
export function resetWeekScroll() {
  _lastRenderedWeek = null;
}

export function destroyWeek() {
  labelObserver?.disconnect();
  labelObserver = null;
  gutterObserver?.disconnect();
  gutterObserver = null;
  fillObserver?.disconnect();
  fillObserver = null;
  cancelGestures?.();
  cancelGestures = null;
  if (state.activeView !== 'week') state.selectedWeekEventId = null;
  if (timerId) {
    clearInterval(timerId);
    timerId = null;
  }
  if (_container) {
    _container.classList.remove('internal-scroll');
    _container.style.removeProperty('--week-time-gutter');
    _container = null;
  }
}
