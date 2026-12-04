import { state } from '../app/state.js';

const MIN_ZOOM = 0.625;
const MAX_ZOOM = 2;

/**
 * Pinch the time grid while keeping the time under the fingers in place.
 * @param {HTMLElement} scroll
 * @param {HTMLElement} frame - the clipped window around the grid; its height is what scrolls
 * @param {(zoom: number) => void} applyZoom
 * @param {() => number} currentZoom - the zoom on screen, which a desktop fill can raise
 * @param {() => void} cancelGestures
 */
export function initWeekZoom(scroll, frame, applyZoom, currentZoom, cancelGestures) {
  let pinch = null;

  function geometry(touches) {
    const [a, b] = touches;
    return {
      distance: Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY),
      y: (a.clientY + b.clientY) / 2 - scroll.getBoundingClientRect().top,
    };
  }

  scroll.addEventListener(
    'touchstart',
    function startPinch(event) {
      if (event.touches.length < 2) return;
      event.preventDefault();
      cancelGestures();
      if (event.touches.length !== 2) return;
      const { distance, y } = geometry(event.touches);
      pinch = {
        distance: Math.max(1, distance),
        // Start from what is drawn, so a pinch on a filled grid moves at once.
        zoom: currentZoom(),
        anchor: (scroll.scrollTop + y) / frame.offsetHeight,
      };
    },
    { passive: false },
  );

  scroll.addEventListener(
    'touchmove',
    function zoomGrid(event) {
      if (!pinch) return;
      event.preventDefault();
      if (event.touches.length !== 2) return;
      const { distance, y } = geometry(event.touches);
      state.weekZoom = Math.max(
        MIN_ZOOM,
        Math.min(MAX_ZOOM, (pinch.zoom * distance) / pinch.distance),
      );
      applyZoom(state.weekZoom);
      scroll.scrollTop = pinch.anchor * frame.offsetHeight - y;
    },
    { passive: false },
  );

  function endPinch(event) {
    if (!pinch) return;
    event.preventDefault();
    if (!event.touches.length) pinch = null;
  }
  scroll.addEventListener('touchend', endPinch, { passive: false });
  scroll.addEventListener('touchcancel', endPinch);
}
