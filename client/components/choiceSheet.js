import { createPickerOverlay } from './pickerOverlay.js';
import { icon } from './icons.js';

/**
 * A bottom sheet listing a few choices, the current one checked; picking one
 * closes it. Used where a property row changes its value in one step instead
 * of opening fields under itself.
 * @param {{
 *   id: string,
 *   title: string,
 *   choices: { value: string, label: string }[],
 *   current: string,
 *   onPick: (value: string) => void,
 * }} opts
 */
export function showChoiceSheet({ id, title, choices, current, onPick }) {
  const { overlay, panel, close, mount } = createPickerOverlay({
    id,
    label: title,
    panelClass: 'material-bottom-sheet calendar-sheet',
  });
  overlay.classList.add('bottom-sheet-overlay');
  panel.innerHTML = `<div class="modal-handle" aria-hidden="true"></div>
    <div class="flex items-center justify-between gap-sm">
      <h2 class="text-title-large"></h2>
      <button type="button" class="sheet-close" aria-label="Close">${icon('close')}</button>
    </div>`;
  panel.querySelector('h2').textContent = title;
  panel.querySelector('.sheet-close').addEventListener('click', close);
  /** @type {HTMLElement|undefined} */
  let currentBtn;
  for (const choice of choices) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'calendar-option text-body-large';
    button.innerHTML = '<span class="min-w-0 flex-1 text-left"></span>';
    button.firstElementChild.textContent = choice.label;
    if (choice.value === current) {
      button.setAttribute('aria-current', 'true');
      button.insertAdjacentHTML('beforeend', icon('check'));
      currentBtn = button;
    }
    button.addEventListener('click', function pick() {
      close();
      onPick(choice.value);
    });
    panel.appendChild(button);
  }
  mount(currentBtn);
}
