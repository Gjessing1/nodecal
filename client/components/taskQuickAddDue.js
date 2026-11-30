import { localDateStr } from '../app/utils.js';
import { showDatePicker } from './datePicker.js';
import { buildMenuChip, toggleKeepFocusMenu } from './keepFocusMenu.js';

export const QUICK_CHIP_CLASSES =
  'inline-flex h-filter-chip shrink-0 items-center gap-2xs rounded-chip border-0 bg-surface-high pr-xs pl-sm text-sm text-text-muted';

/**
 * Due-date chip for the task composer. Its menu keeps the keyboard open; only
 * "Pick date…" hands focus to the calendar picker, which returns it to the
 * input when a day is picked or the picker is dismissed.
 * @param {HTMLInputElement} input
 * @param {() => void} onPick - the user chose a due date (or cleared it)
 */
export function buildDueChip(input, onPick) {
  /** @type {string|null} */
  let due = null;
  const { chip, setLabel } = buildMenuChip('New task due date', QUICK_CHIP_CLASSES);

  function render() {
    // Today and tomorrow are recomputed each time; the app can stay open past midnight.
    const today = localDateStr(new Date());
    const tomorrow = localDateStr(new Date(Date.now() + 86400000));
    if (!due) setLabel('Due');
    else if (due === today) setLabel('Today');
    else if (due === tomorrow) setLabel('Tomorrow');
    else {
      const date = new Date(due + 'T00:00:00');
      setLabel(date.toLocaleDateString('en-US', { month: 'short', day: 'numeric' }));
    }
  }

  /** @param {string|null} value */
  function choose(value) {
    due = value;
    render();
    onPick();
  }

  function pickDate() {
    const current = due ? new Date(due + 'T00:00:00') : new Date();
    showDatePicker(current, function pickDue(picked) {
      choose(localDateStr(picked));
      input.focus();
    });
  }

  chip.addEventListener('click', function openDueMenu() {
    const today = localDateStr(new Date());
    const tomorrow = localDateStr(new Date(Date.now() + 86400000));
    const custom = !!due && due !== today && due !== tomorrow;
    toggleKeepFocusMenu(
      chip,
      [
        { label: 'No due date', checked: !due, onSelect: () => choose(null) },
        { label: 'Today', checked: due === today, onSelect: () => choose(today) },
        { label: 'Tomorrow', checked: due === tomorrow, onSelect: () => choose(tomorrow) },
        { label: 'Pick date…', checked: custom, onSelect: pickDate },
      ],
      { label: 'Due date', input },
    );
  });

  render();
  return {
    chip,
    value() {
      return due;
    },
    clear() {
      due = null;
      render();
    },
  };
}
