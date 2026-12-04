import { state, calendarById } from '../app/state.js';
import { localDateStr } from '../app/utils.js';
import { dayWindow } from '../app/dayWindow.js';
import { profileWeekHours } from '../app/profiles.js';
import {
  HOUR_HEIGHT,
  buildTimeColumn,
  buildHourLines,
  buildCurrentTimeLine,
  buildNightOverlay,
  timeToTop,
} from '../components/timeGrid.js';
import { buildEventBlock } from '../components/eventBlock.js';
import { clipEventToDay } from './eventSegment.js';
import { layoutTimeGridSegments } from './timeGridLayout.js';

// The navigation-rail breakpoint (tokens.css, the `rail:` variant in app.css).
const RAIL_QUERY = '(min-width: 600px) and (min-height: 500px)';

export function buildWeekGrid(days, todayDateStr, tz, callbacks) {
  const { onEventClick, onEventMove, onEventResize } = callbacks;
  const scroll = document.createElement('div');
  scroll.className = 'grid-scroll week-grid-scroll';
  // The grid itself stays a full 24h day so every block, the now-line and the
  // drag maths keep their midnight-based positions. The window only clips it to
  // the profile's hours, shifting it up so the first visible hour sits on top.
  const frame = document.createElement('div');
  frame.className = 'week-grid-window';
  const grid = document.createElement('div');
  grid.className = 'week-grid';

  const timeColumn = buildTimeColumn();
  grid.appendChild(timeColumn);

  function getDayFromX(clientX, gridRect) {
    const gutterWidth = timeColumn.getBoundingClientRect().width;
    const x = clientX - gridRect.left - gutterWidth;
    const colWidth = (gridRect.width - gutterWidth) / days.length;
    const index = Math.max(0, Math.min(days.length - 1, Math.floor(x / colWidth)));
    return days[index];
  }

  const daySegmentsByDay = days.map(function segmentsForDay(day) {
    return collectDaySegments(localDateStr(day), tz);
  });
  const hours = visibleHours(daySegmentsByDay, tz);

  let timeLine = null;
  for (const [index, day] of days.entries()) {
    const dow = day.getDay();
    const isWeekend = (dow === 0 || dow === 6) && state.config.showWeekendBg !== false;
    const col = document.createElement('div');
    col.className = 'week-day-col' + (isWeekend ? ' weekend' : '');
    col.appendChild(buildHourLines());
    col.appendChild(buildNightOverlay());

    const dayStr = localDateStr(day);
    if (dayStr === todayDateStr) {
      col.classList.add('is-today');
      timeLine = buildCurrentTimeLine(tz);
      col.appendChild(timeLine);
    }

    for (const { ev, segment, layout } of layoutTimeGridSegments(daySegmentsByDay[index])) {
      const cal = calendarById(ev.calendarId);
      const canResize = !!(onEventMove && onEventResize && !cal?.readOnly && !state.isOffline);
      const block = buildEventBlock(ev, {
        color: cal?.color || '#4a90d9',
        onClick: onEventClick,
        timezone: tz,
        segment,
        layout,
        week: true,
        canResize,
      });
      if (!canResize) block.dataset.readOnly = 'true';
      col.appendChild(block);
    }

    grid.appendChild(col);
  }

  // HOUR_HEIGHT is the smallest hour. On desktop, when the visible hours fit
  // on screen, the hours stretch so the grid fills the surface instead of
  // leaving a blank band under the last hour.
  let fillZoom = 0;
  const railQuery = window.matchMedia(RAIL_QUERY);

  /** The zoom actually drawn: the reader's zoom, or the fill if that is larger. */
  function currentZoom() {
    return Math.max(state.weekZoom, fillZoom);
  }

  /** Size the window and the 24h grid behind it for a zoom level. */
  function applyZoom(zoom) {
    const hourHeight = HOUR_HEIGHT * Math.max(zoom, fillZoom);
    grid.style.height = `${24 * hourHeight}px`;
    grid.style.marginTop = `${-hours.start * hourHeight}px`;
    frame.style.height = `calc(${(hours.end - hours.start) * hourHeight}px + 2 * var(--spacing-sm))`;
  }
  applyZoom(state.weekZoom);

  const fillObserver = new ResizeObserver(function fillHeight() {
    const next = railQuery.matches ? measureFillZoom(scroll, frame, hours) : 0;
    if (Math.abs(next - fillZoom) < 0.001) return;
    fillZoom = next;
    applyZoom(state.weekZoom);
  });
  fillObserver.observe(scroll);

  frame.appendChild(grid);
  scroll.appendChild(frame);
  return {
    scroll,
    grid,
    frame,
    hours,
    applyZoom,
    currentZoom,
    fillObserver,
    getDayFromX,
    timeLine,
    timeColumn,
  };
}

/**
 * The zoom at which the visible hours exactly fill the scroll box, or 0 when
 * they would not fit at the default height anyway (the grid then scrolls).
 * @param {HTMLElement} scroll
 * @param {HTMLElement} frame
 * @param {{start: number, end: number}} hours
 */
function measureFillZoom(scroll, frame, hours) {
  const scrollStyle = getComputedStyle(scroll);
  const frameStyle = getComputedStyle(frame);
  const available =
    scroll.clientHeight -
    parseFloat(scrollStyle.paddingTop) -
    parseFloat(scrollStyle.paddingBottom) -
    parseFloat(frameStyle.paddingTop) -
    parseFloat(frameStyle.paddingBottom);
  const zoom = available / ((hours.end - hours.start) * HOUR_HEIGHT);
  if (zoom <= 1) return 0;
  return zoom;
}

/**
 * Timed events for one column, clipped to the day so an event running past
 * midnight continues at the top of the next column instead of being redrawn
 * there at the clock time it started at.
 */
function collectDaySegments(dayStr, tz) {
  const { start: windowStart, end: windowEnd } = dayWindow(dayStr, tz);
  const daySegments = [];
  for (const ev of state.events) {
    if (ev.allDay || state.hiddenCalendars.has(ev.calendarId)) continue;
    const segment = clipEventToDay(ev, windowStart, windowEnd);
    if (!segment) continue;
    daySegments.push({ ev, segment, windowEnd });
  }
  return daySegments;
}

/**
 * The profile's hours, widened to whole hours around any event this week that
 * falls outside them — a limited window must never hide an appointment.
 */
function visibleHours(daySegmentsByDay, tz) {
  let { start, end } = profileWeekHours();
  for (const daySegments of daySegmentsByDay) {
    for (const { segment, windowEnd } of daySegments) {
      const startMinutes = segment.continuesBefore ? 0 : minutesIntoDay(segment.start, tz);
      let endMinutes = 1440;
      if (!segment.continuesAfter && segment.end.getTime() < windowEnd.getTime()) {
        endMinutes = Math.max(startMinutes, minutesIntoDay(segment.end, tz));
      }
      start = Math.min(start, Math.floor(startMinutes / 60));
      end = Math.max(end, Math.ceil(endMinutes / 60));
    }
  }
  return { start, end };
}

function minutesIntoDay(date, tz) {
  return (timeToTop(date, tz) / HOUR_HEIGHT) * 60;
}
