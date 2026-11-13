import { state } from '../app/state.js';

// 50%, not rounded-full: a cell is wider than tall, and the oval is the look.
const CELL_CLASSES = 'min-w-preview-cell rounded-[50%] p-2xs text-center text-xs';

async function loadRRule() {
  // Kept lazy because recurrence previews are not needed during ordinary app boot.
  return import('rrule');
}

/**
 * Compute the next up-to-6 occurrences of an RRULE starting from startDate.
 * @param {string} rruleStr
 * @param {Date} startDate
 * @returns {Promise<Date[]>}
 */
export async function getOccurrences(rruleStr, startDate) {
  if (!rruleStr) return [];
  const mod = await loadRRule();
  if (!mod) return [];
  try {
    const { rrulestr } = mod;
    const y = startDate.getFullYear();
    const mo = String(startDate.getMonth() + 1).padStart(2, '0');
    const d = String(startDate.getDate()).padStart(2, '0');
    const rule = rrulestr(`DTSTART;VALUE=DATE:${y}${mo}${d}\nRRULE:${rruleStr}`);
    const cutoff = new Date(startDate.getTime() + 24 * 30 * 86400000);
    return rule.between(startDate, cutoff, true).slice(0, 6);
  } catch {
    return [];
  }
}

/**
 * Build a compact mini-calendar showing occurrence dots.
 * @param {Date[]} occurrences
 * @returns {HTMLElement}
 */
export function buildMiniCal(occurrences) {
  const wrap = document.createElement('div');
  wrap.className = 'text-xs';
  if (!occurrences.length) return wrap;

  const startOnMonday = state.config.weekStart !== 'sunday';
  const dayNames = startOnMonday
    ? ['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su']
    : ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'];

  // Collect unique months containing occurrences (max 3)
  const months = [];
  const seen = new Set();
  for (const d of occurrences) {
    const key = `${d.getFullYear()}-${d.getMonth()}`;
    if (!seen.has(key) && months.length < 3) {
      seen.add(key);
      months.push({ y: d.getFullYear(), m: d.getMonth() });
    }
  }

  const occSet = new Set(
    occurrences.map(
      (d) =>
        `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`,
    ),
  );

  for (const { y, m } of months) {
    const header = document.createElement('div');
    header.className = 'mt-xs mb-2xs text-sm font-semibold text-text-muted';
    header.textContent = new Date(y, m, 1).toLocaleDateString('en-US', {
      month: 'long',
      year: 'numeric',
    });
    wrap.appendChild(header);

    const grid = document.createElement('div');
    grid.className = 'grid grid-cols-7 gap-hairline';

    for (const name of dayNames) {
      const h = document.createElement('div');
      h.className = 'py-hairline text-center text-2xs font-medium text-text-muted';
      h.textContent = name;
      grid.appendChild(h);
    }

    const firstDow = new Date(y, m, 1).getDay();
    const offset = startOnMonday ? (firstDow === 0 ? 6 : firstDow - 1) : firstDow;
    const daysInM = new Date(y, m + 1, 0).getDate();

    for (let i = 0; i < offset; i++) {
      const e = document.createElement('div');
      e.className = CELL_CLASSES;
      grid.appendChild(e);
    }
    for (let day = 1; day <= daysInM; day++) {
      const key = `${y}-${String(m + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
      const cell = document.createElement('div');
      if (occSet.has(key)) {
        cell.className = `${CELL_CLASSES} bg-accent font-semibold text-on-accent`;
      } else {
        cell.className = CELL_CLASSES;
      }
      cell.textContent = String(day);
      grid.appendChild(cell);
    }
    wrap.appendChild(grid);
  }
  return wrap;
}
