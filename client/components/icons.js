/**
 * Material Symbols Rounded. Add new ligatures to the locally bundled subset.
 * @param {string} name
 * @param {string} [className]
 */
export function icon(name, className = '') {
  return `<span class="material-symbol ${className}" aria-hidden="true">${name}</span>`;
}
