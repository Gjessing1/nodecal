import { state } from '../app/state.js';
import { markModifiedBlock } from '../views/occurrenceMark.js';
import { getTotalHeight, timeToTop } from './timeGrid.js';
import { splitCancelledTitle } from '../app/eventUtils.js';
import { overlappingEvents, overlapSentence } from '../app/eventOverlaps.js';

/**
 * Build a positioned event block for a time-grid column.
 * @param {object} ev - event object from state
 * @param {object} opts
 * @param {string} opts.color - calendar color hex
 * @param {(ev: any) => void} opts.onClick
 * @param {string} [opts.timezone] - IANA timezone for vertical positioning
 * @param {import('../views/eventSegment.js').EventSegment} opts.segment
 * @param {import('../views/timeGridLayout.js').TimeGridLayout} opts.layout
 * @param {boolean} [opts.week]
 * @param {boolean} [opts.canResize]
 * @returns {HTMLElement}
 */
export function buildEventBlock(
  ev,
  { color, onClick, timezone = 'UTC', segment, layout, week = false, canResize = true },
) {
  const { start, end, continuesBefore, continuesAfter } = segment;
  const top = continuesBefore ? 0 : (timeToTop(start, timezone) / getTotalHeight()) * 100;
  const duration = ((end.getTime() - start.getTime()) / 86400000) * 100;
  const left = (layout.lane / layout.columns) * 100;
  const width = 100 / layout.columns;

  const block = document.createElement(week ? 'button' : 'div');
  block.className =
    'event-block ripple-target' +
    (week ? ' week-event' : '') +
    (continuesBefore ? ' continues-before' : '') +
    (continuesAfter ? ' continues-after' : '') +
    (layout.conflict ? ' has-conflict' : '');
  block.style.setProperty('--event-left', `${left}%`);
  block.style.setProperty('--event-width', `${width}%`);
  block.style.setProperty('--event-color', color);
  block.style.top = `${top}%`;
  const minHeight = week && duration > 0 ? '--spacing-2xs' : '--time-grid-event-min';
  const height = `min(max(${duration}%, var(${minHeight})), ${100 - top}%)`;
  block.style.height = week ? `calc(${height} - var(--spacing-hairline))` : height;
  block.dataset.id = ev.id;
  if (continuesBefore) block.dataset.continuation = 'true';

  const time = buildTimeLabel(ev, start, continuesBefore, timezone);
  const title = document.createElement('span');
  title.className = 'event-block-title';
  const shown = splitCancelledTitle(ev.title);
  title.textContent = shown.title;
  if (shown.cancelled) {
    block.classList.add('event-cancelled');
    title.classList.add('is-cancelled-title');
  }
  if (week) {
    title.lang = navigator.language || document.documentElement.lang;
    block.setAttribute('type', 'button');
    block.setAttribute(
      'aria-label',
      [ev.title, time.textContent, ev.location].filter(Boolean).join(', '),
    );
    block.title = ev.title;
    const labels = document.createElement('span');
    labels.className = 'week-event-labels';
    labels.setAttribute('aria-hidden', 'true');
    labels.appendChild(title);
    const minutes = (Date.parse(ev.end) - Date.parse(ev.start)) / 60000;
    if (minutes >= 60) labels.appendChild(time);
    if (minutes >= 90 && ev.location) {
      const location = document.createElement('span');
      location.className = 'event-block-location';
      location.textContent = ev.location;
      labels.appendChild(location);
    }
    block.appendChild(labels);
  } else {
    const height = (Math.min(duration, 100 - top) / 100) * getTotalHeight();
    if (height >= 40) block.appendChild(time);
    block.appendChild(title);
  }

  if (layout.conflict) markConflict(block, ev);

  if (canResize && !continuesBefore && !continuesAfter) {
    const handle = document.createElement('span');
    handle.className = 'resize-handle';
    block.appendChild(handle);
  }

  markModifiedBlock(block, ev);
  block.addEventListener('click', (event) => {
    event.stopPropagation();
    onClick(ev);
  });
  return block;
}

/** @param {any} ev @param {Date} start @param {boolean} continuesBefore @param {string} tz */
function buildTimeLabel(ev, start, continuesBefore, tz) {
  const is12h = state.config?.timeFormat === '12h';
  const label = document.createElement('span');
  label.className = 'event-block-time';
  const labelTime = continuesBefore ? new Date(ev.start) : start;
  label.textContent =
    (continuesBefore ? '\u2191 ' : '') +
    labelTime.toLocaleTimeString('en-US', {
      hour: 'numeric',
      minute: '2-digit',
      hour12: is12h,
      timeZone: tz,
    });
  return label;
}

/**
 * A quiet amber dot; which events it overlaps lives in the tooltip and the
 * accessible name, not on the card, so a busy week does not shout.
 * @param {HTMLElement} block @param {any} ev
 */
function markConflict(block, ev) {
  const sentence = overlapSentence(overlappingEvents(ev)) || 'Overlaps another event';
  block.title = `${ev.title} · ${sentence}`;
  const label = block.getAttribute('aria-label') || ev.title;
  block.setAttribute('aria-label', `${label}. ${sentence}`);
  const mark = document.createElement('span');
  mark.className = 'event-conflict-mark';
  mark.setAttribute('aria-hidden', 'true');
  block.appendChild(mark);
}
