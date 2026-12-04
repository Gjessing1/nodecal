import { state } from '../app/state.js';
import { initLongPressCreate } from '../components/dnd.js';
import { localDateStr } from '../app/utils.js';
import { buildWeather } from '../components/weatherIcon.js';
import { showDayPopup } from './dayPopup.js';
import { buildChip } from './monthChip.js';
import { DATE_ROW_BOX_CLASSES, buildMoreLine, buildTaskPill } from './monthCellFooter.js';

// One square of the month grid: the date number, the chip rows the week row
// handed this cell, a footer for what did not fit, and the taps that open the
// day. Which events land in which chip row is decided in monthRow.js — a cell
// picking for itself is what let a multi-day bar break where a neighbour filled
// up.

/**
 * @param {Date} day
 * @param {number} curMonth
 * @param {string} todayDateStr - today in the configured zone, 'YYYY-MM-DD'
 * @param {import('./monthRow.js').CellLayout} layout - this cell's chip rows
 * @param {any[]} dayTaskList - open tasks due that day
 * @param {any} cb - the month view's callbacks
 */
export function buildDayCell(day, curMonth, todayDateStr, layout, dayTaskList, cb) {
  const isOther = day.getMonth() !== curMonth;
  const dow = day.getDay();
  const isWeekend = (dow === 0 || dow === 6) && state.config.showWeekendBg !== false;
  const dayStr = localDateStr(day);
  const isToday = dayStr === todayDateStr;
  // The grid rows start on Monday, so this is the cell's column in its week row.
  const colIdx = (dow + 6) % 7;
  // Tapping anything in the cell that is not an event chip opens the day popup,
  // the same overlay the week view uses.
  const onSelect = () => showDayPopup(new Date(day), dayStr, cb);

  const cell = document.createElement('div');
  cell.className =
    'month-day' +
    (isToday ? ' today' : '') +
    (isOther ? ' other-month' : '') +
    (isWeekend ? ' weekend' : '');
  cell.dataset.day = dayStr;

  cell.appendChild(buildDayNum(day, dayStr, isOther, isToday, onSelect));

  // The only part of the cell allowed to shrink, so a short row loses a chip
  // rather than cutting the task pill through the middle of a word. On desktop
  // it stops growing too, so the task pill sits right under the last chip.
  const items = document.createElement('div');
  items.className = 'month-day-items min-h-0 flex-auto overflow-hidden';
  if (layout.spare) items.dataset.spare = String(layout.spare);
  for (let slot = 0; slot < layout.slots.length; slot++) {
    const ev = layout.slots[slot];
    // A null slot is a lane another cell's bar is using: an empty chip row keeps
    // the bars in this cell level with the ones on either side of it.
    if (!ev) {
      items.appendChild(buildSpacer());
      continue;
    }
    const chip = buildChip(ev, dayStr, colIdx, cb.onEventClick, onSelect);
    if (slot >= (layout.growFrom ?? layout.slots.length)) chip.classList.add('can-grow');
    items.appendChild(chip);
  }
  const more = buildMoreLine(layout.hidden, onSelect);
  if (more) items.appendChild(more);
  cell.appendChild(items);

  const pill = buildTaskPill(dayTaskList, onSelect);
  if (pill) cell.appendChild(pill);

  // Chips, pill and date number all stopPropagation, so this is empty space.
  cell.addEventListener('click', onSelect);

  if (cb.onNewEvent) {
    initLongPressCreate(cell, {
      skipSelector: '.month-event-chip,.month-task-pill,.month-day-num,.month-more',
      onLongPress() {
        cb.onNewEvent(new Date(day));
      },
    });
  }
  return cell;
}

function buildDayNum(day, dayStr, isOther, isToday, onSelect) {
  const numWrap = document.createElement('div');
  numWrap.className =
    'month-day-num flex shrink-0 cursor-pointer items-center justify-end gap-2xs [-webkit-tap-highlight-color:transparent]';
  const numSpan = document.createElement('span');
  numSpan.className = `${DATE_ROW_BOX_CLASSES} text-label-large rail:text-md`;
  if (isToday) {
    numSpan.classList.add('bg-accent', 'font-bold', 'text-on-accent');
  } else if (isOther) {
    numSpan.classList.add('text-text-muted');
  } else {
    numSpan.classList.add('font-semibold', 'text-text');
  }
  numSpan.textContent = String(day.getDate());
  numWrap.appendChild(numSpan);

  const wx = isOther
    ? null
    : buildWeather(dayStr, state.config.weatherDaysMonth ?? state.config.weatherDays ?? 4, false);
  if (wx) {
    // order puts the icon left of the date number, which is appended first.
    wx.className = `${DATE_ROW_BOX_CLASSES} -order-1 text-xs leading-none text-text-muted`;
    numWrap.appendChild(wx);
  }

  numWrap.addEventListener('click', (e) => {
    e.stopPropagation();
    onSelect();
  });
  return numWrap;
}

function buildSpacer() {
  const spacer = document.createElement('div');
  // An empty chip row holding open the lane a neighbouring cell's bar uses; the
  // .month-day chip variables keep it exactly one chip tall.
  spacer.className = 'h-[var(--month-chip-h)] mb-[var(--month-chip-gap)]';
  return spacer;
}
