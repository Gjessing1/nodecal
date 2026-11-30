const graphemes = new Intl.Segmenter(undefined, { granularity: 'grapheme' });

/**
 * @param {string} line
 * @param {(line: string) => boolean} fits
 */
function fitPrefix(line, fits) {
  let end = 0;
  for (const { segment, index } of graphemes.segment(line)) {
    const next = index + segment.length;
    if (!fits(line.slice(0, next).trimEnd())) break;
    end = next;
  }
  return line.slice(0, end).trimEnd();
}

/** @param {string} text @param {(line: string) => boolean} fits */
export function truncateWeekLabel(text, fits) {
  const line = text.trim().replace(/\s+/g, ' ');
  if (fits(line)) return line;
  const prefix = fitPrefix(line, (value) => fits(`${value}…`));
  if (prefix) return `${prefix}…`;
  return fitPrefix(line, fits);
}

/** Refit after an orientation change, a pinch, or the resize handle appearing. */
export function observeWeekEventLabels(container) {
  const context = document.createElement('canvas').getContext('2d');
  const labels = new Map();
  const hourLabel = container.querySelector('.week-grid .hour-label:not(:empty)');
  const observer = new ResizeObserver(function fitLabels(entries) {
    const resized = entries.map(({ target }) => target);
    // Text zoom can change the font without resizing an event card.
    const targets = resized.includes(hourLabel) ? [...labels.keys()] : resized;
    // Measure the unclamped title to see whether there is room for details.
    // Batch reads before applying new clamps so all cards share a layout pass.
    for (const target of targets) {
      const { title, time, location } = labels.get(target);
      if (time || location) title.style.webkitLineClamp = 'none';
    }

    const updates = [];
    for (const target of targets) {
      const { width, height } = target.getBoundingClientRect();
      const { title, time, location, fullTitle, fullLocation } = labels.get(target);
      if (target === title) {
        const fitted = fitSingleLine(title, fullTitle, width);
        updates.push(function updateAllDayTitle() {
          title.textContent = fitted;
          title.classList.add('is-fitted');
        });
        continue;
      }

      // Percentage heights in the grid can round down by a fraction of a pixel.
      const available = height + 1 / 32;
      const lineHeight = getLineHeight(title);
      const lineCount = Math.floor(available / lineHeight);
      let room = 0;
      if ((time || location) && title.scrollWidth <= title.clientWidth) {
        room = available - title.getBoundingClientRect().height;
      }
      const timeHeight = time ? getLineHeight(time) : 0;
      const showTime = time && room >= timeHeight && fitsSingleLine(time, time.textContent, width);
      if (showTime) room -= timeHeight;
      const locationText =
        location && room >= getLineHeight(location)
          ? fitSingleLine(location, fullLocation, width)
          : '';

      updates.push(function updateTimedLabels() {
        title.style.webkitLineClamp = String(Math.max(1, lineCount));
        if (time) time.hidden = !showTime;
        if (location) {
          location.textContent = locationText;
          location.hidden = !locationText;
        }
        target.classList.toggle('is-fitted', lineCount > 0);
      });
    }
    for (const update of updates) update();
  });

  for (const box of container.querySelectorAll('.week-event-labels')) {
    const title = box.querySelector('.event-block-title');
    const time = box.querySelector('.event-block-time');
    const location = box.querySelector('.event-block-location');
    labels.set(box, { title, time, location, fullLocation: location?.textContent });
    observer.observe(box);
  }
  for (const title of container.querySelectorAll('.allday-span-title')) {
    labels.set(title, { title, fullTitle: title.textContent });
    observer.observe(title);
  }
  if (hourLabel) observer.observe(hourLabel);
  return observer;

  function setFont(label) {
    const style = getComputedStyle(label);
    context.font = `${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
  }

  function fitsSingleLine(label, text, width) {
    setFont(label);
    return context.measureText(text).width <= width;
  }

  function fitSingleLine(label, text, width) {
    setFont(label);
    return truncateWeekLabel(text, (line) => context.measureText(line).width <= width);
  }
}

function getLineHeight(label) {
  return parseFloat(getComputedStyle(label).lineHeight);
}
