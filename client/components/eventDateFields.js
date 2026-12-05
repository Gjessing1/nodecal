import { icon } from './icons.js';
import { toDateInputValue, toTimeInputValue, localToUTC } from '../app/utils.js';
import { buildTimePicker } from './timePicker.js';
import { buildDatePickerButton } from './modalHelpers.js';
import { shiftEndWithStart, addMinutes, allDayRange, lastDayOfTimedRange } from './eventTimes.js';

/**
 * @typedef {object} DateFieldsInit
 * @property {boolean} allDay
 * @property {string} allDayStart - 'YYYY-MM-DD'
 * @property {string} allDayLast - 'YYYY-MM-DD', inclusive
 * @property {Date} start - seed for the timed From fields
 * @property {Date} end - seed for the timed To fields
 * @property {string} tz - configured IANA timezone
 */

/**
 * One From or To line: a fixed label column, the date, and for timed events the
 * time. Stacked as two full-width rows, a date never has to wrap beside a time.
 * @param {string} labelId
 * @param {string} label
 * @param {string} inputs - hidden inputs and picker mount points
 */
function whenRowHtml(labelId, label, inputs) {
  return `
      <div class="when-row" role="group" aria-labelledby="${labelId}">
        <span class="when-label" id="${labelId}">${label}</span>
        ${inputs}
      </div>`;
}

/**
 * The date and time section of the event editor: the All-day switch, then From
 * and To rows — dates only for all-day events, date + time for timed ones. Only
 * the active pair is shown. A one-day all-day event shows a single Date row and
 * an "End date" action in place of the time instead of two identical dates.
 * @param {DateFieldsInit} init
 */
export function eventDateFieldsHtml(init) {
  const { allDay, allDayStart, allDayLast, start, end, tz } = init;
  const oneDay = allDayLast === allDayStart;
  return `
    <div class="when-group">
      <label class="when-allday" for="f-allday">
        ${icon('schedule', 'when-icon')}
        <span class="flex-1">All day</span>
        <input type="checkbox" role="switch" class="m3-switch" id="f-allday"${allDay ? ' checked' : ''}>
      </label>
      <div class="when-rows" id="allday-date-row"${allDay ? '' : ' style="display:none"'}>
        ${whenRowHtml(
          'f-date-from',
          oneDay ? 'Date' : 'From',
          `<input type="hidden" id="f-date" value="${allDayStart}">
        <div id="f-date-wrap" class="when-date"></div>
        <button type="button" class="when-add-end" id="f-add-end-date"${oneDay ? '' : ' hidden'}>${icon('add', 'symbol-small')}End date</button>`,
        )}
        <div id="f-date-last-row"${oneDay ? ' hidden' : ''}>
        ${whenRowHtml(
          'f-date-to',
          'To',
          `<input type="hidden" id="f-date-last" value="${allDayLast}">
        <div id="f-date-last-wrap" class="when-date"></div>`,
        )}
        </div>
      </div>
      <div class="when-rows" id="time-row"${allDay ? ' style="display:none"' : ''}>
        ${whenRowHtml(
          'f-time-from',
          'From',
          `<input type="hidden" id="f-start-date" value="${toDateInputValue(start, tz)}">
        <div id="f-start-date-wrap" class="when-date"></div>
        <div id="f-start-time-wrap" class="when-time"></div>`,
        )}
        ${whenRowHtml(
          'f-time-to',
          'To',
          `<input type="hidden" id="f-end-date" value="${toDateInputValue(end, tz)}">
        <div id="f-end-date-wrap" class="when-date"></div>
        <div id="f-end-time-wrap" class="when-time"></div>`,
        )}
      </div>
      <div class="hidden when-error text-sm text-danger" id="f-when-error" role="alert"></div>
    </div>`;
}

/**
 * Wire the rows rendered by eventDateFieldsHtml. Moving a From field moves the
 * matching To field by the same amount, so the event keeps its length — across
 * midnight and across a DST change alike (see eventTimes.js).
 *
 * @param {HTMLElement} sheet
 * @param {DateFieldsInit & {
 *   defaultDurationMinutes: number,
 *   preserveInitialInstants?: boolean,
 *   onStartDateChange?: (d: Date) => void,
 * }} init
 */
export function mountEventDateFields(sheet, init) {
  const { tz, defaultDurationMinutes, onStartDateChange } = init;
  /** @param {string} sel */
  function input(sel) {
    return /** @type {HTMLInputElement} */ (sheet.querySelector(sel));
  }
  const allDayEl = input('#f-allday');
  const dateEl = input('#f-date');
  const dateLastEl = input('#f-date-last');
  const startDateEl = input('#f-start-date');
  const endDateEl = input('#f-end-date');
  const errorEl = sheet.querySelector('#f-when-error');

  const withIcon = { icon: true };
  buildDatePickerButton(dateEl, sheet.querySelector('#f-date-wrap'), withIcon);
  buildDatePickerButton(dateLastEl, sheet.querySelector('#f-date-last-wrap'), withIcon);
  buildDatePickerButton(startDateEl, sheet.querySelector('#f-start-date-wrap'), withIcon);
  buildDatePickerButton(endDateEl, sheet.querySelector('#f-end-date-wrap'), withIcon);

  // An all-day event spanning one day shows one Date row. "End date" opens
  // the To row (and its picker) until an end other than the start is chosen;
  // picking the start day again folds it back to one row.
  const dateLastRow = /** @type {HTMLElement} */ (sheet.querySelector('#f-date-last-row'));
  const addEndBtn = /** @type {HTMLButtonElement} */ (sheet.querySelector('#f-add-end-date'));
  const dateFromLabel = sheet.querySelector('#f-date-from');
  let extending = false;
  function syncDaySpan() {
    const multiDay = extending || dateLastEl.value !== dateEl.value;
    dateLastRow.hidden = !multiDay;
    addEndBtn.hidden = multiDay;
    dateFromLabel.textContent = multiDay ? 'From' : 'Date';
  }
  addEndBtn.addEventListener('click', function addEndDate() {
    extending = true;
    syncDaySpan();
    /** @type {HTMLElement} */ (dateLastRow.querySelector('.date-picker-btn'))?.click();
  });

  sheet
    .querySelector('#f-start-time-wrap')
    .appendChild(buildTimePicker('f-start-time', init.start, tz, followStart));
  sheet
    .querySelector('#f-end-time-wrap')
    .appendChild(buildTimePicker('f-end-time', init.end, tz, clearError));

  function startValue() {
    return { date: startDateEl.value, time: input('#f-start-time').value };
  }
  function endValue() {
    return { date: endDateEl.value, time: input('#f-end-time').value };
  }

  /**
   * Set a hidden date input and let its picker button relabel itself.
   * @param {HTMLInputElement} el
   * @param {string} value
   */
  function setDate(el, value) {
    el.value = value;
    el.dispatchEvent(new Event('change'));
  }
  /**
   * @param {string} wrapSel
   * @param {string} value - 'HH:MM'
   */
  function setTime(wrapSel, value) {
    /** @type {any} */ (sheet.querySelector(`${wrapSel} .tp-wrap`)).updateTime(value);
  }
  /** @param {{ date: string, time: string }} end */
  function setEnd(end) {
    setDate(endDateEl, end.date);
    setTime('#f-end-time-wrap', end.time);
  }

  // The last From value the To fields were measured against. Every write to
  // the From fields goes through followStart (or resets this first), so the
  // delta below is only ever the user's own move.
  let prevStart = startValue();
  const initialStart = prevStart;
  const initialEnd = endValue();
  let prevAllDayStart = dateEl.value;

  function followStart() {
    const next = startValue();
    const delta = shiftEndWithStart(prevStart, next, endValue());
    const dateMoved = next.date !== prevStart.date;
    prevStart = next;
    setEnd(delta);
    clearError();
    if (dateMoved) onStartDateChange?.(new Date(next.date + 'T00:00'));
  }
  startDateEl.addEventListener('change', followStart);

  dateEl.addEventListener('change', function followAllDayStart() {
    const next = dateEl.value;
    const moved = shiftEndWithStart(
      { date: prevAllDayStart, time: '00:00' },
      { date: next, time: '00:00' },
      { date: dateLastEl.value, time: '00:00' },
    );
    const dateMoved = next !== prevAllDayStart;
    prevAllDayStart = next;
    // The end follows the start; that is no new choice of end date.
    const keepExtending = extending;
    setDate(dateLastEl, moved.date);
    extending = keepExtending;
    clearError();
    syncDaySpan();
    if (dateMoved) onStartDateChange?.(new Date(next + 'T00:00'));
  });
  dateLastEl.addEventListener('change', function followAllDayEnd() {
    extending = false;
    clearError();
    syncDaySpan();
  });
  endDateEl.addEventListener('change', clearError);

  /** @param {boolean} allDay */
  function showMode(allDay) {
    allDayEl.checked = allDay;
    /** @type {HTMLElement} */ (sheet.querySelector('#allday-date-row')).style.display = allDay
      ? ''
      : 'none';
    /** @type {HTMLElement} */ (sheet.querySelector('#time-row')).style.display = allDay
      ? 'none'
      : '';
    clearError();
  }

  allDayEl.addEventListener('change', function toggleAllDay() {
    if (allDayEl.checked) {
      const { date: startDate } = startValue();
      const end = endValue();
      setAllDay(startDate, lastDayOfTimedRange(startDate, end.date, end.time));
      return;
    }
    const start = { date: dateEl.value, time: input('#f-start-time').value };
    let end = { date: dateLastEl.value, time: input('#f-end-time').value };
    // A one-day all-day event keeps its seed times, which may end before they
    // start once put on the same date; fall back to the configured length then.
    if (`${end.date}T${end.time}` <= `${start.date}T${start.time}`) {
      end = addMinutes(start, defaultDurationMinutes);
    }
    setTimedFields(start, end);
    showMode(false);
  });

  /**
   * @param {{ date: string, time: string }} start
   * @param {{ date: string, time: string }} end
   */
  function setTimedFields(start, end) {
    const dateMoved = start.date !== prevStart.date;
    // Reset the baseline first so the change event below measures no move.
    prevStart = start;
    startDateEl.value = start.date;
    setTime('#f-start-time-wrap', start.time);
    setEnd(end);
    setDate(startDateEl, start.date);
    if (dateMoved) onStartDateChange?.(new Date(start.date + 'T00:00'));
  }

  /**
   * @param {string} startDate
   * @param {string} lastDate - inclusive
   */
  function setAllDay(startDate, lastDate) {
    const dateMoved = startDate !== prevAllDayStart;
    prevAllDayStart = startDate;
    setDate(dateEl, startDate);
    setDate(dateLastEl, lastDate);
    showMode(true);
    if (dateMoved) onStartDateChange?.(new Date(startDate + 'T00:00'));
  }

  /** @param {string} message */
  function showError(message) {
    errorEl.textContent = message;
    errorEl.classList.remove('hidden');
  }
  function clearError() {
    errorEl.classList.add('hidden');
  }

  return {
    /**
     * @param {Date} start
     * @param {Date} end
     */
    setTimed(start, end) {
      setTimedFields(
        { date: toDateInputValue(start, tz), time: toTimeInputValue(start, tz) },
        { date: toDateInputValue(end, tz), time: toTimeInputValue(end, tz) },
      );
      showMode(false);
    },
    setAllDay,
    /**
     * The chosen range, or null (with the reason shown under the fields) when
     * it ends before it starts.
     * @returns {{ allDay: boolean, start: Date, end: Date } | null}
     */
    read() {
      if (allDayEl.checked) {
        if (dateLastEl.value < dateEl.value) {
          showError('The event ends before it starts.');
          return null;
        }
        return { allDay: true, ...allDayRange(dateEl.value, dateLastEl.value) };
      }
      const s = startValue();
      const e = endValue();
      // A free slot can straddle the repeated hour when clocks turn back.
      const start =
        init.preserveInitialInstants && s.date === initialStart.date && s.time === initialStart.time
          ? init.start
          : localToUTC(s.date, s.time, tz);
      const end =
        init.preserveInitialInstants && e.date === initialEnd.date && e.time === initialEnd.time
          ? init.end
          : localToUTC(e.date, e.time, tz);
      if (end <= start) {
        showError('The event must end after it starts.');
        return null;
      }
      return { allDay: false, start, end };
    },
  };
}
