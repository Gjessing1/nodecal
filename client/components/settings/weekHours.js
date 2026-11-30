import { field, row, select } from './fields.js';
import { profileWeekHours } from '../../app/profiles.js';

/**
 * The hours the week grid shows. Events outside them still widen the grid for
 * that week, so a narrow range only trims empty space.
 */
export function buildWeekHoursField(id, profile, draft) {
  const current = profileWeekHours(id, draft);
  const startOptions = [];
  const endOptions = [];
  for (let h = 0; h <= 24; h++) {
    const option = { value: String(h), label: `${String(h).padStart(2, '0')}:00` };
    if (h < 24) startOptions.push(option);
    if (h > 0) endOptions.push(option);
  }
  const start = select(current.start, startOptions, function setStart(value) {
    profile.weekStartHour = Number(value);
  });
  const end = select(current.end, endOptions, function setEnd(value) {
    profile.weekEndHour = Number(value);
  });
  const wrap = row(field('Week view from', start), field('Until', end));
  return field('', wrap, 'Events outside these hours still expand the grid for that week.');
}
