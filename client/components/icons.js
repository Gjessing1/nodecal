// Line icons for the app chrome, drawn on one 24px grid with one stroke so the
// nav, the quick-add bar and the header read as a set. They take the text
// colour, so active/muted states need no per-icon styling.

const CAL = '<rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4M8 2v4M3 10h18"/>';

const PATHS = {
  agenda: '<path d="M3 6h.01M3 12h.01M3 18h.01M8 6h13M8 12h13M8 18h13"/>',
  day: CAL + '<rect x="7" y="14" width="4" height="4" rx="1"/>',
  week: CAL + '<path d="M8 14h.01M12 14h.01M16 14h.01M8 18h.01M12 18h.01M16 18h.01"/>',
  month: CAL,
  tasks: '<rect x="3" y="3" width="18" height="18" rx="2"/><path d="m9 12 2 2 4-4"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  arrowUp: '<path d="M12 19V5M5 12l7-7 7 7"/>',
};

/**
 * Inline SVG markup for one icon.
 * @param {keyof typeof PATHS} name
 * @param {string} [className] - sizing utilities; defaults to 1em square
 * @returns {string}
 */
export function icon(name, className = 'size-[1em]') {
  return `<svg class="${className}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${PATHS[name]}</svg>`;
}
