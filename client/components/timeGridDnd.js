import { LONG_PRESS_MS } from './dnd.js';
const SNAP_MIN = 15;

function snap(minutes) {
  return Math.round(minutes / SNAP_MIN) * SNAP_MIN;
}

/**
 * Initialize drag-to-move and resize for event blocks in a time grid.
 * Works for desktop (immediate on movement > 5px) and mobile (400ms long press).
 *
 * Event blocks are `touch-action: pan-y`, so a finger that moves before the
 * long press fires is scrolling the timeline and is left to the browser. Once
 * the press has lifted (or selected) the event, a non-passive touchmove
 * listener cancels the pan instead — touch-action cannot change mid-gesture.
 *
 * @param {HTMLElement} gridEl  - .day-grid or .week-grid
 * @param {object} opts
 * @param {(clientX: number, gridRect: DOMRect) => Date} opts.getDayFromX
 * @param {(id: string, day: Date, startMin: number) => void} opts.onMove
 * @param {(id: string, endMin: number) => void} opts.onResize
 * @param {(block: HTMLElement) => void} [opts.onSelect]
 */
export function initTimeGridDnd(gridEl, opts) {
  let cancelDrag = null;
  let clearClickSuppression = null;
  let touchPressed = false;
  let touchHolding = false;

  gridEl.addEventListener(
    'touchmove',
    function holdScrollWhileDragging(e) {
      if (touchHolding && e.cancelable) e.preventDefault();
    },
    { passive: false },
  );
  // Android opens a context menu on the same long press that lifts an event.
  gridEl.addEventListener('contextmenu', function suppressLongPressMenu(e) {
    if (touchPressed) e.preventDefault();
  });

  gridEl.addEventListener('pointerdown', (e) => {
    if (!e.isPrimary || e.button !== 0) return;
    clearClickSuppression?.();

    const target = /** @type {HTMLElement} */ (e.target);
    const isResize = !!target.closest('.resize-handle');
    const block = /** @type {HTMLElement} */ (target.closest('.event-block'));
    if (!block || block.dataset.readOnly) return;
    // The tail of an event that started on an earlier day: dragging it would
    // move the whole event onto this one, so leave it to the click handler.
    if (block.dataset.continuation) return;

    const isMouse = e.pointerType === 'mouse';
    // A mouse press would start a text selection; a touch press keeps its
    // default so the timeline can still be scrolled from an event.
    if (isMouse) e.preventDefault();
    touchPressed = !isMouse;
    const blockRect = block.getBoundingClientRect();
    const grabOffsetY = isResize ? 0 : e.clientY - blockRect.top;

    let active = false;
    let held = false;
    let ghost = null;

    const timer = setTimeout(function holdEvent() {
      touchHolding = !isMouse;
      if (opts.onSelect && !isResize) {
        held = true;
        opts.onSelect(block);
      } else if (!opts.onSelect) {
        activate();
      }
    }, LONG_PRESS_MS);
    cancelDrag = cleanup;

    function activate() {
      active = true;
      block.style.opacity = '0.3';
      ghost = /** @type {HTMLElement} */ (block.cloneNode(true));
      ghost.inert = true;
      if (isResize) ghost.classList.add('resize-preview');
      ghost.style.cssText +=
        `position:fixed;width:${blockRect.width}px;height:${blockRect.height}px;` +
        `left:${blockRect.left}px;top:${isResize ? blockRect.top : e.clientY - grabOffsetY}px;` +
        `opacity:0.8;pointer-events:none;z-index:200;box-shadow:0 8px 24px rgba(0,0,0,0.35);` +
        `border-radius:6px;`;
      document.body.appendChild(ghost);
    }

    function handleMove(ev) {
      const tolerance = ev.pointerType === 'mouse' ? 5 : 8;
      const distance = Math.max(Math.abs(ev.clientX - e.clientX), Math.abs(ev.clientY - e.clientY));
      if (!active && distance > tolerance) {
        clearTimeout(timer);
        if (ev.pointerType === 'mouse' || held || (isResize && opts.onSelect)) activate();
      }
      if (!ghost) return;
      if (isResize) {
        ghost.style.height = `${Math.max(24, ev.clientY - blockRect.top)}px`;
      } else {
        ghost.style.top = `${ev.clientY - grabOffsetY}px`;
      }
    }

    function handleUp(ev) {
      if (active || held || isResize) {
        block.addEventListener('click', suppressClick, { capture: true, once: true });
        clearClickSuppression = () => block.removeEventListener('click', suppressClick, true);
      }
      if (active) {
        const gridRect = gridEl.getBoundingClientRect();
        const minutesPerPixel = (24 * 60) / gridRect.height;
        const y = ev.clientY - gridRect.top;
        if (isResize) {
          opts.onResize(
            block.dataset.id,
            snap(Math.max(SNAP_MIN, Math.min(y * minutesPerPixel, 1440))),
          );
        } else {
          const startMin = snap(Math.max(0, Math.min((y - grabOffsetY) * minutesPerPixel, 1425)));
          opts.onMove(block.dataset.id, opts.getDayFromX(ev.clientX, gridRect), startMin);
        }
      }
      cleanup();
    }

    function cleanup() {
      clearTimeout(timer);
      cancelDrag = null;
      touchPressed = false;
      touchHolding = false;
      block.removeEventListener('pointermove', handleMove);
      block.removeEventListener('pointerup', handleUp);
      block.removeEventListener('pointercancel', cleanup);
      if (ghost) {
        ghost.remove();
        ghost = null;
      }
      block.style.opacity = '';
    }

    function suppressClick(event) {
      if (event.detail) event.stopImmediatePropagation();
    }

    block.setPointerCapture(e.pointerId);
    block.addEventListener('pointermove', handleMove);
    block.addEventListener('pointerup', handleUp);
    block.addEventListener('pointercancel', cleanup);
  });
  return () => cancelDrag?.();
}
