import { icon } from './icons.js';
import { state } from '../app/state.js';
import { weatherForDate } from '../app/utils.js';

// Material Symbols for the met.no symbol codes.
const SYMBOLS = {
  sun: 'sunny',
  moon: 'bedtime',
  partly: 'partly_cloudy_day',
  cloud: 'cloud',
  fog: 'foggy',
  drizzle: 'rainy_light',
  rain: 'rainy',
  sleet: 'weather_mix',
  snow: 'weather_snowy',
  thunder: 'thunderstorm',
};

/**
 * Which drawing a met.no symbol_code gets. Checked most-severe first, because
 * the codes compound ("lightsleetshowersandthunder").
 * @param {string} code
 * @returns {string | null} a SYMBOLS key, or null for a code we do not know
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
  const shape = shapeFor(d.symbol);
  if (shape) wrap.innerHTML = icon(SYMBOLS[shape], 'symbol-small');
  else if (d.emoji) wrap.append(d.emoji);
  else if (!withTemp) return null;
  if (withTemp) wrap.append(`${d.tempMax}°`);
  wrap.title = `${d.tempMax}°`;
  return wrap;
}
