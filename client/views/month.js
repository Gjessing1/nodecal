import { state } from '../app/state.js';
import { profileShowsWeekends } from '../app/profiles.js';
import { initDayDnd, initSwipe } from '../components/dnd.js';
import { getISOWeek, localDateStr } from '../app/utils.js';
import { buildDayCell } from './monthCell.js';
import { buildNavBar, buildWeekDayHeader, goToMonth } from './monthNav.js';
import { todayStr } from '../app/dayWindow.js';
import { dayTasks } from './dayItems.js';
import { readCellMetrics, fitWeekRow, growLongTitles } from './monthFit.js';

// The grid of the last render. Its size changes without a re-render (rotation,
// the quick-add bar growing a row), and the number of chip rows has to follow.
/** @type {ResizeObserver | null} */
let gridObserver = null;

/**
 * The month grid.
 *
 * The callbacks arrive as one object rather than nine positional arguments
 * because every re-render inside this file — month nav, swipe — has to pass the
 * whole set through again, and the day popup takes the bag whole.
 *
 * @typedef {object} MonthCallbacks
 * @property {(event: any) => void} onEventClick
 * @property {(d: Date) => void} onDayClick
 * @property {((id: string, day: Date, startMin: number) => void) | null} [onEventMove]
 * @property {((d: Date) => void) | null} [onNewEvent] - new event on that day
 * @property {((task: any) => void) | null} [onTaskComplete]
 * @property {((task: any) => void) | null} [onTaskClick]
 * @property {((d: Date) => void) | null} [onNewTask]
 *
 * @param {HTMLElement} container
 * @param {MonthCallbacks} cb
 */
export function renderMonth(container, cb) {
  const anchor = state.selectedDate;
  const year = anchor.getFullYear();
  const month = anchor.getMonth();
  const todayDateStr = todayStr(state.config.timezone);
  const rerender = () => renderMonth(container, cb);
  const dayCount = profileShowsWeekends() ? 7 : 5;

  // If the month begins on a hidden weekend, its first visible row starts
  // the following Monday. Every subsequent row still advances a full week.
  const firstDayOffset = (new Date(year, month, 1).getDay() + 6) % 7;
  const skipFirstWeek = firstDayOffset >= dayCount ? 7 : 0;
  const monthDays = new Date(year, month + 1, 0).getDate();
  const weekCount = Math.ceil((firstDayOffset + monthDays - skipFirstWeek) / 7);
  const gridStart = new Date(year, month, 1 - firstDayOffset + skipFirstWeek);
  const showWN = state.config.showWeekNumbersMonth ?? state.config.showWeekNumbers;

  container.innerHTML = '';
  container.appendChild(buildNavBar(year, month, rerender));
  container.appendChild(buildWeekDayHeader(dayCount, showWN));

  const monthEvents = monthEventPool(gridStart, weekCount);
  const grid = document.createElement('div');
  grid.className = 'month-grid' + (showWN ? ' with-weeknum' : '');
  grid.style.setProperty('--month-day-count', String(dayCount));
  grid.style.setProperty('--month-week-count', String(weekCount));
  // In the document before it is filled: how many chips a cell gets depends on
  // how tall the rows turned out, and that is only known once it is laid out.
  container.appendChild(grid);
  const metrics = readCellMetrics(grid, weekCount);
  let rowHeight = metrics.rowHeight(grid.clientHeight);
  const rows = [];
  for (let week = 0; week < weekCount; week++) {
    rows.push(weekDays(gridStart, week, dayCount));
  }
  fillGrid(grid, rows, month, todayDateStr, monthEvents, cb, metrics, rowHeight);

  if (gridObserver) gridObserver.disconnect();
  gridObserver = new ResizeObserver(function refitGrid(_entries, observer) {
    // The view was switched away; this grid is gone for good.
    if (!grid.isConnected) {
      observer.disconnect();
      return;
    }
    const next = metrics.rowHeight(grid.clientHeight);
    if (next === rowHeight) return;
    rowHeight = next;
    fillGrid(grid, rows, month, todayDateStr, monthEvents, cb, metrics, rowHeight);
  });
  gridObserver.observe(grid);

  if (cb.onEventMove) {
    initDayDnd(grid, {
      chipSelector: '.month-event-chip',
      daySelector: '.month-day',
      onMove: cb.onEventMove,
    });
  }

  initSwipe(
    grid,
    () => goToMonth(year, month - 1, rerender),
    () => goToMonth(year, month + 1, rerender),
  );
}

// Everything visible that overlaps the displayed weeks, filtered once for the
// whole grid rather than per cell.
function monthEventPool(gridStart, weekCount) {
  const end = new Date(
    gridStart.getFullYear(),
    gridStart.getMonth(),
    gridStart.getDate() + weekCount * 7,
  );
  const firstStr = localDateStr(gridStart);
  const lastStr = localDateStr(new Date(end.getFullYear(), end.getMonth(), end.getDate() - 1));
  return state.events.filter((ev) => {
    if (state.hiddenCalendars.has(ev.calendarId)) return false;
    // All-day events are stored at UTC midnight, so they are windowed as date
    // strings; compared as Dates the browser offset drops the ones sitting on
    // the grid's first or last day. All-day ends are exclusive.
    if (ev.allDay) return ev.start.slice(0, 10) <= lastStr && ev.end.slice(0, 10) > firstStr;
    return new Date(ev.start) < end && new Date(ev.end) > gridStart;
  });
}

/**
 * (Re)build the cells. Drag-and-drop and swipe listen on the grid itself,
 * so replacing its children keeps them working.
 * @param {HTMLElement} grid
 * @param {Date[][]} rows
 * @param {number} month
 * @param {string} todayDateStr
 * @param {any[]} monthEvents
 * @param {MonthCallbacks} cb
 * @param {import('./monthFit.js').CellMetrics} metrics
 * @param {number} rowHeight
 */
function fillGrid(grid, rows, month, todayDateStr, monthEvents, cb, metrics, rowHeight) {
  const showWN = grid.classList.contains('with-weeknum');
  const cells = [];
  for (const days of rows) {
    if (showWN) {
      const wn = document.createElement('div');
      wn.className =
        'flex items-start justify-center border-r border-b border-month-grid-line bg-surface-low pt-xs text-xs font-semibold text-text-muted';
      wn.textContent = 'W' + getISOWeek(days[0]);
      cells.push(wn);
    }
    const dayStrs = days.map(localDateStr);
    const tasksByDay = dayStrs.map(dayTasks);
    const layouts = fitWeekRow(dayStrs, monthEvents, tasksByDay, metrics, rowHeight);
    for (let i = 0; i < days.length; i++) {
      cells.push(buildDayCell(days[i], month, todayDateStr, layouts[i], tasksByDay[i], cb));
    }
    cells.at(-1).classList.add('month-row-end');
  }
  grid.replaceChildren(...cells);
  growLongTitles(grid);
}

// The visible days of one grid row. Built from calendar fields, not millisecond
// arithmetic: adding 86400000ms across a DST fall-back lands on 23:00 of the
// same day and re-anchors to a duplicate date. The Date constructor rolls the
// day field over correctly.
function weekDays(gridStart, week, dayCount) {
  const days = [];
  for (let i = 0; i < dayCount; i++) {
    const offset = week * 7 + i;
    days.push(
      new Date(gridStart.getFullYear(), gridStart.getMonth(), gridStart.getDate() + offset),
    );
  }
  return days;
}
