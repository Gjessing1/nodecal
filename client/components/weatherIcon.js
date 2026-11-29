import { state } from '../app/state.js';
import { weatherForDate } from '../app/utils.js';

// Monochrome line icons for the met.no symbol codes. Emoji rendered in each
// platform's own colours and sizes, so a row of days never looked like one set;
// these follow the surrounding text colour and size instead.

const CLOUD_TOP = '<path d="M4 14.9A7 7 0 1 1 15.7 8h1.8a4.5 4.5 0 0 1 2.5 8.24"/>';

const SHAPES = {
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41"/>',
  moon: '<path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z"/>',
  partly:
    '<path d="M12 2v2M4.93 4.93l1.41 1.41M20 12h2M19.07 4.93l-1.41 1.41M15.95 12.65a4 4 0 0 0-5.93-4.13"/><path d="M13 22H7a5 5 0 1 1 4.9-6H13a3 3 0 0 1 0 6Z"/>',
  cloud: '<path d="M17.5 19H9a7 7 0 1 1 6.71-9h1.79a4.5 4.5 0 1 1 0 9Z"/>',
  fog: CLOUD_TOP + '<path d="M16 17H7M17 21H9"/>',
  drizzle: CLOUD_TOP + '<path d="M8 19v1M8 14v1M16 19v1M16 14v1M12 21v1M12 16v1"/>',
  rain: CLOUD_TOP + '<path d="M16 14v6M8 14v6M12 16v6"/>',
  sleet: CLOUD_TOP + '<path d="M8 14v3M16 14v3M12 16v3M8 21h.01M16 21h.01M12 22h.01"/>',
  snow: CLOUD_TOP + '<path d="M8 15h.01M8 19h.01M12 17h.01M12 21h.01M16 15h.01M16 19h.01"/>',
  thunder:
    '<path d="M6 16.33A7 7 0 1 1 15.7 8h1.8a4.5 4.5 0 0 1 .5 8.97"/><path d="m13 12-3 5h4l-3 5"/>',
};

/**
 * Which drawing a met.no symbol_code gets. Checked most-severe first, because
 * the codes compound ("lightsleetshowersandthunder").
 * @param {string} code
 * @returns {string | null} a SHAPES key, or null for a code we do not know
 */
function shapeFor(code) {
  if (!code) return null;
  const night = code.endsWith('_night');
  const base = code.replace(/_day$|_night$|_polartwilight$/, '').toLowerCase();
  if (base === 'clearsky') {
    if (night) return 'moon';
    return 'sun';
  }
  if (base === 'fair' || base === 'partlycloudy') return 'partly';
  if (base === 'cloudy') return 'cloud';
  if (base === 'fog') return 'fog';
  if (base.includes('thunder')) return 'thunder';
  if (base.includes('sleet')) return 'sleet';
  if (base.includes('snow')) return 'snow';
  if (base.startsWith('lightrain')) return 'drizzle';
  if (base.includes('rain')) return 'rain';
  return null;
}

/**
 * The bare icon, sized to the text around it.
 * @param {string} code - met.no symbol_code
 * @returns {SVGSVGElement | null}
 */
export function weatherSvg(code) {
  const shape = shapeFor(code);
  if (!shape) return null;
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('fill', 'none');
  svg.setAttribute('stroke', 'currentColor');
  svg.setAttribute('stroke-width', '1.75');
  svg.setAttribute('stroke-linecap', 'round');
  svg.setAttribute('stroke-linejoin', 'round');
  svg.setAttribute('aria-hidden', 'true');
  svg.classList.add('wx-icon');
  svg.innerHTML = SHAPES[shape];
  return svg;
}

/**
 * Icon, optionally followed by the day's high, for the day at `dateStr`.
 * Falls back to the server's emoji when a cached forecast predates `symbol`.
 * @param {string} dateStr - 'YYYY-MM-DD'
 * @param {number} maxDays - the view's configured weather horizon
 * @param {boolean} withTemp
 * @returns {HTMLElement | null} null when there is no forecast for that day
 */
export function buildWeather(dateStr, maxDays, withTemp) {
  const d = weatherForDate(dateStr, state.weather, maxDays);
  if (!d) return null;
  const wrap = document.createElement('span');
  wrap.className = 'inline-flex items-center gap-2xs';
  const svg = weatherSvg(d.symbol);
  if (svg) wrap.appendChild(svg);
  else if (d.emoji) wrap.append(d.emoji);
  else if (!withTemp) return null;
  if (withTemp) wrap.append(`${d.tempMax}°`);
  wrap.title = `${d.tempMax}°`;
  return wrap;
}
