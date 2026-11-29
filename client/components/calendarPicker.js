import { createPickerOverlay } from './pickerOverlay.js';
import { icon } from './icons.js';

/** @param {HTMLElement} sheet
 * @param {import('../app/state.js').Calendar[]} calendars */
export function mountCalendarPicker(sheet, calendars) {
  const field = /** @type {HTMLSelectElement} */ (sheet.querySelector('#f-calendar'));
  const trigger = /** @type {HTMLButtonElement} */ (sheet.querySelector('#f-calendar-trigger'));
  const swatch = /** @type {HTMLElement} */ (sheet.querySelector('#f-calendar-color'));
  const name = sheet.querySelector('#f-calendar-name');

  function updateSelection() {
    const selected = calendars.find((calendar) => calendar.id === field.value);
    swatch.style.backgroundColor = selected?.color || '';
    name.textContent = selected?.name || 'No writable calendars';
  }

  function chooseCalendar() {
    const { overlay, panel, close, mount } = createPickerOverlay({
      id: 'calendar-picker-overlay',
      label: 'Choose calendar',
      panelClass: 'material-bottom-sheet calendar-sheet',
    });
    overlay.classList.add('bottom-sheet-overlay');
    panel.innerHTML = `<div class="modal-handle" aria-hidden="true"></div>
      <div class="flex items-center justify-between gap-sm">
        <h2 class="text-title-large">Choose calendar</h2>
        <button type="button" class="sheet-close" aria-label="Close calendar selection">${icon('close')}</button>
      </div>`;
    panel.querySelector('button').addEventListener('click', close);
    for (const calendar of calendars) {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'calendar-option text-body-large';
      button.innerHTML = `<span class="calendar-swatch" aria-hidden="true"></span>
        <span class="min-w-0 flex-1 text-left"></span>`;
      /** @type {HTMLElement} */ (button.firstElementChild).style.backgroundColor = calendar.color;
      button.lastElementChild.textContent = calendar.name;
      if (field.value === calendar.id) {
        button.setAttribute('aria-current', 'true');
        button.insertAdjacentHTML('beforeend', icon('check'));
      }
      button.addEventListener('click', function selectCalendar() {
        field.value = calendar.id;
        updateSelection();
        close();
      });
      panel.appendChild(button);
    }
    mount();
  }

  trigger.disabled = calendars.length === 0;
  trigger.addEventListener('click', chooseCalendar);
  updateSelection();
}
