// A keyboard takes at least this much height; smaller changes are browser
// chrome (URL bar, system bars) appearing or hiding.
const KEYBOARD_MIN_PX = 120;

const COMPOSER_INPUTS = '.task-quickadd input, .calendar-quickadd input';

/**
 * Android's back gesture and the keyboard's own hide key close the on-screen
 * keyboard but leave the input focused, so a composer that expands on focus
 * stays expanded and outlined with nothing to type into. Blur the composer
 * input when the viewport grows back, the only signal the keyboard went away.
 * Relies on interactive-widget=resizes-content, so the keyboard shrinks the
 * layout viewport and window.innerHeight tracks it.
 */
export function initKeyboardDismiss() {
  let fullHeight = window.innerHeight;
  let fullWidth = window.innerWidth;
  let keyboardOpen = false;

  window.addEventListener('resize', function trackKeyboard() {
    // Rotation changes both the full height and the keyboard height.
    if (window.innerWidth !== fullWidth) {
      fullWidth = window.innerWidth;
      fullHeight = window.innerHeight;
      keyboardOpen = false;
      return;
    }
    fullHeight = Math.max(fullHeight, window.innerHeight);
    const open = fullHeight - window.innerHeight >= KEYBOARD_MIN_PX;
    const focused = document.activeElement;
    if (
      keyboardOpen &&
      !open &&
      focused instanceof HTMLElement &&
      focused.matches(COMPOSER_INPUTS)
    ) {
      focused.blur();
    }
    keyboardOpen = open;
  });
}
