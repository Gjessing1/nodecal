// The frame cannot read Nodecal's CSS across origins. Send plain sRGB colors so Termate
// can use the same palette for its UI and for xterm's renderer.
const TOKENS = {
  background: '--color-bg',
  panel: '--color-surface-low',
  border: '--color-border',
  text: '--color-text',
  muted: '--color-text-muted',
  accent: '--color-primary-action',
  onAccent: '--color-on-primary-action',
};

export function assistantTheme() {
  const css = getComputedStyle(document.documentElement);
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 1;
  const pixel = canvas.getContext('2d', { willReadFrequently: true });
  if (!pixel) return null;
  return Object.fromEntries(
    Object.entries(TOKENS).map(function rgb([key, token]) {
      pixel.clearRect(0, 0, 1, 1);
      pixel.fillStyle = css.getPropertyValue(token).trim();
      pixel.fillRect(0, 0, 1, 1);
      const rgb = pixel.getImageData(0, 0, 1, 1).data.slice(0, 3);
      return [key, '#' + Array.from(rgb, (value) => value.toString(16).padStart(2, '0')).join('')];
    }),
  );
}

/** @param {HTMLElement} panel */
export function fitAssistantToViewport(panel) {
  const viewport = window.visualViewport;
  if (!viewport) return;
  // Some Android WebViews resize only the visual viewport when the IME opens.
  function resize() {
    panel.style.setProperty('--assistant-height', `${viewport.height}px`);
    panel.style.setProperty('--assistant-top', `${viewport.offsetTop}px`);
  }
  viewport.addEventListener('resize', resize);
  viewport.addEventListener('scroll', resize);
  resize();
}
