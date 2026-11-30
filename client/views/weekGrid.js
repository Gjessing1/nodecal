import { state, calendarById } from '../app/state.js';
import { localDateStr } from '../app/utils.js';
import { dayWindow } from '../app/dayWindow.js';
import {
  buildTimeColumn,
  buildHourLines,
  buildCurrentTimeLine,
  getTotalHeight,
  buildNightOverlay,
} from '../components/timeGrid.js';
import { buildEventBlock } from '../components/eventBlock.js';
import { clipEventToDay } from './eventSegment.js';
import { layoutTimeGridSegments } from './timeGridLayout.js';

export function buildWeekGrid(days, todayDateStr, tz, callbacks) {
  const { onEventClick, onEventMove, onEventResize } = callbacks;
  const scroll = document.createElement('div');
  scroll.className = 'grid-scroll week-grid-scroll';
  const grid = document.createElement('div');
  grid.className = 'week-grid';
  grid.style.height = `${getTotalHeight() * state.weekZoom}px`;

  const timeColumn = buildTimeColumn();
  grid.appendChild(timeColumn);

  function getDayFromX(clientX, gridRect) {
    const gutterWidth = timeColumn.getBoundingClientRect().width;
    const x = clientX - gridRect.left - gutterWidth;
    const colWidth = (gridRect.width - gutterWidth) / days.length;
    const index = Math.max(0, Math.min(days.length - 1, Math.floor(x / colWidth)));
    return days[index];
  }

  let timeLine = null;
  for (const day of days) {
    const dow = day.getDay();
    const isWeekend = (dow === 0 || dow === 6) && state.config.showWeekendBg !== false;
    const col = document.createElement('div');
    col.className = 'week-day-col' + (isWeekend ? ' weekend' : '');
    col.appendChild(buildHourLines());
    col.appendChild(buildNightOverlay());

    const dayStr = localDateStr(day);
    const isToday = dayStr === todayDateStr;
    if (isToday) {
      col.classList.add('is-today');
      timeLine = buildCurrentTimeLine(tz);
      col.appendChild(timeLine);
    }

    // Blocks are clipped to their own column, so an event running past midnight
    // continues at the top of the next day instead of being redrawn there at
    // the clock time it started at.
    const { start: windowStart, end: windowEnd } = dayWindow(dayStr, tz);
    const daySegments = [];
    for (const ev of state.events) {
      if (ev.allDay || state.hiddenCalendars.has(ev.calendarId)) continue;
      const segment = clipEventToDay(ev, windowStart, windowEnd);
      if (!segment) continue;
      daySegments.push({ ev, segment });
    }
    for (const { ev, segment, layout } of layoutTimeGridSegments(daySegments)) {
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

  scroll.appendChild(grid);
  return { scroll, grid, getDayFromX, timeLine, timeColumn };
}
