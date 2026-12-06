/**
 * Material Symbols Rounded. Add new ligatures to the locally bundled subset.
 * @param {string} name
 * @param {string} [className]
 */
export function icon(name, className = '') {
  return `<span class="material-symbol ${className}" aria-hidden="true">${name}</span>`;
}

/**
 * The Assistant's sparkle. Inline SVG rather than a ligature: the bundled Material Symbols subset
 * has no sparkle glyph. Sized and coloured like a symbol (see .assistant-icon).
 * @param {string} [className]
 */
export function sparkleIcon(className = '') {
  return `<svg class="assistant-icon ${className}" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M11 3c.6 4.6 2.8 6.8 7.4 7.4-4.6.6-6.8 2.8-7.4 7.4-.6-4.6-2.8-6.8-7.4-7.4C8.2 9.8 10.4 7.6 11 3Z"/><path d="M18.5 14.5c.3 2.2 1.3 3.2 3.5 3.5-2.2.3-3.2 1.3-3.5 3.5-.3-2.2-1.3-3.2-3.5-3.5 2.2-.3 3.2-1.3 3.5-3.5Z"/></svg>`;
}
