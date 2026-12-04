// Finger travel is halved so the list trails the finger like a mail app's
// pull-to-refresh, and capped so a long drag does not open a huge gap.
const DAMPING = 0.5;
const MAX_PULL_PX = 96;
const TRIGGER_PX = 56;
const SETTLE_CLASSES = ['transition-[margin]', 'duration-200', 'ease-[ease]'];

/**
 * Pull-down-at-the-top gesture on a scroll container: dragging past the top
 * pushes `indicator` down, and releasing far enough calls `onTrigger`.
 * @param {HTMLElement} scroller - the element that scrolls
 * @param {HTMLElement} indicator - moved down by the pull; gets `data-armed` once releasing would trigger
 * @param {() => void} onTrigger
 * @returns {() => void} detaches the listeners
 */
export function initPullToLoad(scroller, indicator, onTrigger) {
  let startY = null;
  let pull = 0;

  function setPull(px) {
    pull = px;
    indicator.style.marginTop = px ? `${px}px` : '';
    indicator.toggleAttribute('data-armed', px >= TRIGGER_PX);
  }

  function onTouchStart(e) {
    startY = null;
    // The scroller is shared by every view; once another view has replaced the
    // agenda, the indicator is gone and the gesture belongs to that view.
    if (!indicator.isConnected) return;
    if (e.touches.length !== 1 || scroller.scrollTop > 0) return;
    startY = e.touches[0].clientY;
    indicator.classList.remove(...SETTLE_CLASSES);
  }

  function onTouchMove(e) {
    if (startY === null) return;
    const dy = e.touches[0].clientY - startY;
    // Scrolling up into the list first, then back down, must not count as a pull.
    if (dy <= 0 || scroller.scrollTop > 0) {
      if (pull) setPull(0);
      if (scroller.scrollTop > 0) startY = null;
      return;
    }
    // Stop the browser's own overscroll bounce or reload from fighting the pull.
    if (e.cancelable) e.preventDefault();
    setPull(Math.min(MAX_PULL_PX, dy * DAMPING));
  }

  function onTouchEnd() {
    if (startY === null) return;
    startY = null;
    const armed = pull >= TRIGGER_PX;
    indicator.classList.add(...SETTLE_CLASSES);
    setPull(0);
    if (armed) onTrigger();
  }

  scroller.addEventListener('touchstart', onTouchStart, { passive: true });
  // Not passive: preventDefault is how the native overscroll is held back.
  scroller.addEventListener('touchmove', onTouchMove, { passive: false });
  scroller.addEventListener('touchend', onTouchEnd);
  scroller.addEventListener('touchcancel', onTouchEnd);

  return function detachPullToLoad() {
    scroller.removeEventListener('touchstart', onTouchStart);
    scroller.removeEventListener('touchmove', onTouchMove);
    scroller.removeEventListener('touchend', onTouchEnd);
    scroller.removeEventListener('touchcancel', onTouchEnd);
  };
}
