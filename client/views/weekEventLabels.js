const graphemes = new Intl.Segmenter(undefined, { granularity: 'grapheme' });

/**
 * @param {string} text
 * @param {(line: string) => boolean} fits
 */
function fitPrefix(text, fits) {
  let end = 0;
  for (const { segment, index } of graphemes.segment(text)) {
    const next = index + segment.length;
    if (!fits(text.slice(0, next).trimEnd())) break;
    end = next;
  }
  return text.slice(0, end).trimEnd();
}

/**
 * Prefer whole words on wrapped lines, and fill the final line before truncating.
 * @param {string} title
 * @param {number} maxLines
 * @param {(line: string) => boolean} fits
 */
export function fitWeekEventTitle(title, maxLines, fits) {
  let remaining = title.trim().replace(/\s+/g, ' ');
  const lines = [];
  while (remaining && lines.length < maxLines) {
    if (fits(remaining)) {
      lines.push(remaining);
      break;
    }
    if (lines.length + 1 === maxLines) {
      const prefix = fitPrefix(remaining, (text) => fits(`${text}…`));
      const last = prefix ? `${prefix}…` : fitPrefix(remaining, fits);
      if (last) lines.push(last);
      break;
    }

    let line = '';
    for (
      let space = remaining.indexOf(' ');
      space !== -1;
      space = remaining.indexOf(' ', space + 1)
    ) {
      const possibleLine = remaining.slice(0, space);
      if (!fits(possibleLine)) break;
      line = possibleLine;
    }
    if (!line) line = fitPrefix(remaining, fits);
    if (!line) break;
    lines.push(line);
    remaining = remaining.slice(line.length).trimStart();
  }
  return lines.join('\n');
}

/** @param {HTMLElement} element */
function labelStyle(element) {
  const style = getComputedStyle(element);
  return {
    font: `${style.fontWeight} ${style.fontSize} ${style.fontFamily}`,
    lineHeight: parseFloat(style.lineHeight),
  };
}

/** Refit after an orientation change, a pinch, or the resize handle appearing. */
export function observeWeekEventLabels(container) {
  const context = document.createElement('canvas').getContext('2d');
  const labels = new Map();
  const observer = new ResizeObserver(function fitLabels(entries) {
    for (const {
      target,
      contentRect: { width, height },
    } of entries) {
      const { title, time, location, fullTitle, fullLocation } = labels.get(target);
      const titleStyle = labelStyle(title);
      // Percentage heights in the grid can round down by a fraction of a pixel.
      const available = height + 1 / 32;
      const lineCount = target === title ? 1 : Math.floor(available / titleStyle.lineHeight);
      context.font = titleStyle.font;
      const fitted = fitWeekEventTitle(fullTitle, lineCount, fits);
      const titleLines = fitted ? fitted.split('\n').length : 0;
      const fullTitleFits =
        titleLines && fullTitle.replace(/\s/g, '') === fitted.replace(/\s/g, '');
      let room = fullTitleFits ? available - titleLines * titleStyle.lineHeight : 0;

      title.textContent = fitted;
      if (time) {
        const timeStyle = labelStyle(time);
        context.font = timeStyle.font;
        time.hidden = room < timeStyle.lineHeight || !fits(time.textContent);
        if (!time.hidden) room -= timeStyle.lineHeight;
      }
      if (location) {
        const locationStyle = labelStyle(location);
        context.font = locationStyle.font;
        location.textContent =
          room >= locationStyle.lineHeight ? fitWeekEventTitle(fullLocation, 1, fits) : '';
        location.hidden = !location.textContent;
      }
      target.classList.add('is-fitted');

      function fits(line) {
        return context.measureText(line).width <= width;
      }
    }
  });

  for (const box of container.querySelectorAll('.week-event-labels')) {
    const title = box.querySelector('.event-block-title');
    const time = box.querySelector('.event-block-time');
    const location = box.querySelector('.event-block-location');
    labels.set(box, {
      title,
      time,
      location,
      fullTitle: title.textContent,
      fullLocation: location?.textContent,
    });
    observer.observe(box);
  }
  for (const title of container.querySelectorAll('.allday-span-title')) {
    labels.set(title, { title, fullTitle: title.textContent });
    observer.observe(title);
  }
  return observer;
}
