import { state, calendarById } from '../app/state.js';
import { localDateStr, getISOWeek } from '../app/utils.js';
import { buildWeather } from '../components/weatherIcon.js';
import { dayWindow, shiftLabel, timeOnDay, todayLabel, todayStr } from '../app/dayWindow.js';
import { showDatePicker } from '../components/datePicker.js';
import {
  buildTimeColumn,
  buildHourLines,
  buildCurrentTimeLine,
  updateCurrentTimeLine,
  getTotalHeight,
  timeToTop,
  buildNightOverlay,
} from '../components/timeGrid.js';
import { buildEventBlock } from '../components/eventBlock.js';
import { initSwipe, initLongPressCreate } from '../components/dnd.js';
import { initTimeGridDnd } from '../components/timeGridDnd.js';
import { HOUR_HEIGHT } from '../components/timeGrid.js';
import { taskSourceVisible } from '../app/taskUtils.js';
import { splitCancelledTitle } from '../app/eventUtils.js';
import { clipEventToDay } from './eventSegment.js';
import { layoutTimeGridSegments } from './timeGridLayout.js';
import { NAV_TITLE_CLASSES, createNavArrow, createNavBar, createTodayButton } from './viewNav.js';

let timerId = null;
let _container = null;
let _lastRenderedDay = null;

/**
 * Render the day view into container.
 * @param {HTMLElement} container
 * @param {object} callbacks - { onEventClick, onEventMove, onEventResize }
 */
export function renderDay(container, callbacks) {
  _container = container;
  container.classList.add('internal-scroll');
  const { onEventClick, onEventMove, onEventResize, onTaskClick, onLongPress } = callbacks;
  if (timerId) {
    clearInterval(timerId);
    timerId = null;
  }

  const tz = state.config.timezone;
  const date = state.selectedDate;
  // The label for this column, and the instants it actually spans. The label is
  // browser-local midnight because that is what localDateStr and the nav read;
  // the window is the configured zone's, because that is what positions blocks.
  const dayLabel = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  const dayStr = localDateStr(dayLabel);
  const isToday = dayStr === todayStr(tz);
  const { start: windowStart, end: windowEnd } = dayWindow(dayStr, tz);

  // One entry per event visible in the column, already clipped to it. An event
  // crossing midnight lands in two days as two segments rather than one block
  // drawn twice at its start time.
  const daySegments = [];
  for (const ev of state.events) {
    if (ev.allDay || state.hiddenCalendars.has(ev.calendarId)) continue;
    const segment = clipEventToDay(ev, windowStart, windowEnd);
    if (segment) daySegments.push({ ev, segment });
  }
  const allDayEvents = state.events.filter((ev) => {
    if (state.hiddenCalendars.has(ev.calendarId)) return false;
    if (!ev.allDay) return false;
    return ev.start.slice(0, 10) <= dayStr && ev.end.slice(0, 10) > dayStr;
  });

  const dayTasks =
    (state.config.showTasksOnDay ?? state.config.showTasksOnCalendar)
      ? state.tasks.filter(
          (t) =>
            t.due === dayStr &&
            t.status !== 'COMPLETED' &&
            taskSourceVisible(t, state.hiddenCalendars),
        )
      : [];

  // Re-rendering the same day (completing a task, editing an event) rebuilds the grid;
  // keep the scroll position instead of snapping back to the time target.
  const sameDay = _lastRenderedDay === dayStr;
  const prevScrollTop = container.querySelector('.grid-scroll')?.scrollTop || 0;
  _lastRenderedDay = dayStr;

  container.innerHTML = '';

  // Navigation bar
  const nav = buildNavBar(date, isToday, callbacks);
  container.appendChild(nav);

  // All-day strip (events + tasks)
  if (allDayEvents.length > 0 || dayTasks.length > 0) {
    const strip = buildAllDayStrip(allDayEvents, dayTasks, onEventClick, onTaskClick);
    container.appendChild(strip);
  }

  // Scrollable time grid
  const scroll = document.createElement('div');
  scroll.className = 'grid-scroll';

  const wrapper = document.createElement('div');
  wrapper.className = 'day-grid';
  wrapper.style.height = `${getTotalHeight()}px`;

  const timeCol = buildTimeColumn();
  const eventsCol = document.createElement('div');
  eventsCol.className = 'events-col';
  eventsCol.style.height = `${getTotalHeight()}px`;
  eventsCol.appendChild(buildHourLines());
  eventsCol.appendChild(buildNightOverlay());

  const timeLine = buildCurrentTimeLine(tz);
  eventsCol.appendChild(timeLine);

  for (const { ev, segment, layout } of layoutTimeGridSegments(daySegments)) {
    const cal = calendarById(ev.calendarId);
    eventsCol.appendChild(
      buildEventBlock(ev, {
        color: cal?.color || '#4a90d9',
        onClick: onEventClick,
        timezone: tz,
        segment,
        layout,
      }),
    );
  }

  wrapper.appendChild(timeCol);
  wrapper.appendChild(eventsCol);
  scroll.appendChild(wrapper);
  container.appendChild(scroll);

  // Drag-and-drop
  if (onEventMove && onEventResize) {
    initTimeGridDnd(wrapper, {
      getDayFromX: () => dayLabel,
      onMove: onEventMove,
      onResize: onEventResize,
    });
  }

  // Swipe navigation
  initSwipe(
    scroll,
    () => {
      state.selectedDate = shiftLabel(dayLabel, -1);
      renderDay(container, callbacks);
    },
    () => {
      state.selectedDate = shiftLabel(dayLabel, 1);
      renderDay(container, callbacks);
    },
  );

  // Long-press on empty time grid → create event at that time
  if (onLongPress) {
    initLongPressCreate(eventsCol, {
      skipSelector: '.event-block',
      onLongPress(clientX, clientY) {
        const rect = eventsCol.getBoundingClientRect();
        const y = clientY - rect.top;
        const totalMinutes = Math.floor((y / HOUR_HEIGHT) * 2) * 30;
        onLongPress(timeOnDay(dayStr, Math.min(Math.max(totalMinutes, 0), 23 * 60), tz));
      },
    });
  }

  // On a new day, scroll to a useful time: current time for today, 8 AM for other days
  requestAnimationFrame(() => {
    if (sameDay && prevScrollTop) {
      scroll.scrollTop = prevScrollTop;
      return;
    }
    const scrollTarget = isToday ? new Date() : timeOnDay(dayStr, 8 * 60, tz);
    scroll.scrollTop = Math.max(0, timeToTop(scrollTarget, tz) - 128);
  });
  if (isToday) {
    timerId = setInterval(() => updateCurrentTimeLine(timeLine, tz), 60000);
  }
}

function buildNavBar(date, isToday, callbacks) {
  const nav = createNavBar();

  const prev = createNavArrow('left', 'Previous day');
  prev.addEventListener('click', () => {
    state.selectedDate = shiftLabel(date, -1);
    renderDay(prev.closest('#view-container'), callbacks);
  });

  const fmt = (d) =>
    d.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' });
  const weekTag =
    (state.config.showWeekNumbersDay ?? state.config.showWeekNumbers)
      ? ` · W${getISOWeek(date)}`
      : '';
  const wx = buildWeather(localDateStr(date), state.config.weatherDays ?? 6, true);

  // Tap on title opens custom date picker (respects weekStart — native picker ignores it on iOS)
  const title = document.createElement('span');
  title.className = `${NAV_TITLE_CLASSES} cursor-pointer`;
  title.textContent = (isToday ? 'Today · ' + fmt(date) : fmt(date)) + weekTag;
  if (wx) title.append(' · ', wx);
  title.addEventListener('click', () => {
    showDatePicker(date, (selected) => {
      state.selectedDate = selected;
      renderDay(prev.closest('#view-container'), callbacks);
    });
  });

  const todayBtn = createTodayButton(isToday);
  todayBtn.addEventListener('click', () => {
    state.selectedDate = todayLabel(state.config.timezone);
    renderDay(prev.closest('#view-container'), callbacks);
  });

  const next = createNavArrow('right', 'Next day');
  next.addEventListener('click', () => {
    state.selectedDate = shiftLabel(date, 1);
    renderDay(next.closest('#view-container'), callbacks);
  });

  nav.appendChild(prev);
  nav.appendChild(title);
  nav.appendChild(todayBtn);
  nav.appendChild(next);
  return nav;
}

function buildAllDayStrip(events, tasks, onEventClick, onTaskClick) {
  const strip = document.createElement('div');
  strip.className = 'allday-strip';
  for (const ev of events) {
    const cal = calendarById(ev.calendarId);
    const chip = document.createElement('div');
    chip.className = 'allday-chip';
    chip.style.background = cal?.color || '#4a90d9';
    const shown = splitCancelledTitle(ev.title);
    chip.textContent = shown.title;
    if (shown.cancelled) chip.classList.add('event-cancelled', 'is-cancelled-title');
    chip.addEventListener('click', () => onEventClick(ev));
    strip.appendChild(chip);
  }
  for (const task of tasks) {
    const chip = document.createElement('div');
    chip.className = 'allday-chip task-allday-chip';
    chip.style.cursor = 'pointer';
    chip.textContent = task.title;
    if (onTaskClick) chip.addEventListener('click', () => onTaskClick(task));
    strip.appendChild(chip);
  }
  return strip;
}

/** Forget the kept scroll position so the next render snaps to the time target again. */
export function resetDayScroll() {
  _lastRenderedDay = null;
}

export function destroyDay() {
  if (timerId) {
    clearInterval(timerId);
    timerId = null;
  }
  if (_container) {
    _container.classList.remove('internal-scroll');
    _container = null;
  }
}
