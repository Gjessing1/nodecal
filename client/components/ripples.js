/** @param {MouseEvent | PointerEvent} event */
function showRipple(event) {
  if (!(event.target instanceof Element)) return;
  const target = event.target.closest('.ripple-target');
  if (!target || target.matches(':disabled')) return;
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

  const rect = target.getBoundingClientRect();
  const x =
    event.detail === 0 && event.type === 'click' ? rect.width / 2 : event.clientX - rect.left;
  const y =
    event.detail === 0 && event.type === 'click' ? rect.height / 2 : event.clientY - rect.top;
  const radius = Math.hypot(Math.max(x, rect.width - x), Math.max(y, rect.height - y));
  const ripple = document.createElement('span');
  ripple.className = 'material-ripple';
  ripple.setAttribute('aria-hidden', 'true');
  ripple.style.width = ripple.style.height = `${2 * radius}px`;
  ripple.style.left = `${x - radius}px`;
  ripple.style.top = `${y - radius}px`;
  target.appendChild(ripple);
  const animation = ripple.animate(
    [
      { transform: 'scale(0)', opacity: 0.16 },
      { transform: 'scale(1)', opacity: 0 },
    ],
    { duration: 360, easing: 'cubic-bezier(0.2, 0, 0, 1)' },
  );
  void animation.finished.then(
    () => ripple.remove(),
    () => ripple.remove(),
  );
}

export function initRipples() {
  document.addEventListener('pointerdown', function onPointerDown(event) {
    if (event.isPrimary && event.button === 0) showRipple(event);
  });
  document.addEventListener(
    'click',
    function onKeyboardClick(event) {
      if (event.detail === 0) showRipple(event);
    },
    true,
  );
}
