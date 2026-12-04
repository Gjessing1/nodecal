import { state } from '../app/state.js';
import { localDateStr } from '../app/utils.js';
import { timeOnDay } from '../app/dayWindow.js';
import { initLongPressCreate, initSwipe } from '../components/dnd.js';
import { initTimeGridDnd } from '../components/timeGridDnd.js';
import { initWeekZoom } from './weekZoom.js';

export function initWeekGridInteractions(view, navigate, callbacks) {
  const { scroll, grid, frame, applyZoom, currentZoom, getDayFromX } = view;
  const { onEventMove, onEventResize, onLongPress } = callbacks;
  const previousSelection = grid.querySelector(
    `.week-event[data-id="${CSS.escape(state.selectedWeekEventId ?? '')}"]`,
  );
  selectEvent(previousSelection);

  grid.addEventListener('pointerdown', function clearSelection(event) {
    if (!event.isPrimary) return;
    const block = /** @type {HTMLElement | null} */ (
      /** @type {Element} */ (event.target).closest('.week-event')
    );
    if (block?.dataset.id !== state.selectedWeekEventId) selectEvent(null);
  });
  grid.addEventListener('focusin', function selectFocusedEvent(event) {
    const block = /** @type {HTMLElement} */ (event.target);
    if (block.matches('.week-event:focus-visible')) selectEvent(block);
  });
  grid.addEventListener('keydown', function clearSelectionOnEscape(event) {
    if (event.key === 'Escape') selectEvent(null);
  });

  const cancelSwipe = initSwipe(
    scroll,
    () => navigate(-7),
    () => navigate(7),
  );
  let cancelDrag = null;
  if (onEventMove && onEventResize) {
    cancelDrag = initTimeGridDnd(grid, {
      getDayFromX,
      onMove: onEventMove,
      onResize: onEventResize,
      onSelect(block) {
        cancelSwipe();
        selectEvent(block);
      },
    });
  }

  let cancelCreate = null;
  if (onLongPress) {
    cancelCreate = initLongPressCreate(grid, {
      skipSelector: '.event-block',
      onLongPress(clientX, clientY) {
        const gridRect = grid.getBoundingClientRect();
        // The grid is a whole day tall at whatever height it is drawn.
        const hour = (clientY - gridRect.top) / (gridRect.height / 24);
        const totalMinutes = Math.floor(hour * 2) * 30;
        const dayStr = localDateStr(getDayFromX(clientX, gridRect));
        onLongPress(
          timeOnDay(dayStr, Math.min(Math.max(totalMinutes, 0), 23 * 60), state.config.timezone),
        );
      },
    });
  }

  initWeekZoom(scroll, frame, applyZoom, currentZoom, cancelGestures);
  return cancelGestures;

  function selectEvent(block) {
    grid.querySelector('.week-event.is-selected')?.classList.remove('is-selected');
    state.selectedWeekEventId = null;
    if (!block?.querySelector('.resize-handle')) return;
    block.classList.add('is-selected');
    state.selectedWeekEventId = block.dataset.id;
  }

  function cancelGestures() {
    cancelDrag?.();
    cancelCreate?.();
  }
}
