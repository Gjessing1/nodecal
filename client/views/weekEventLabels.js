/**
 * Pack whole words into the available lines. An oversized word is represented
 * by the ellipsis too, so a narrow overlap lane never shows half a word.
 * @param {string} title
 * @param {number} maxLines
 * @param {(line: string) => boolean} fits
 */
export function fitWeekEventTitle(title, maxLines, fits) {
  if (maxLines < 1) return '';
  const lines = [''];
  for (const word of title.trim().split(/\s+/)) {
    const last = lines.length - 1;
    const next = lines[last] ? `${lines[last]} ${word}` : word;
    if (fits(next)) {
      lines[last] = next;
    } else if (lines.length < maxLines && fits(word)) {
      lines.push(word);
    } else {
      const words = lines[last] ? lines[last].split(' ') : [];
      while (words.length && !fits(words.join(' ') + '…')) words.pop();
      lines[last] = fits('…') ? words.join(' ') + '…' : '';
      break;
    }
  }
  return lines.join('\n');
}

/** Refit after an orientation change, a pinch, or the resize handle appearing. */
export function observeWeekEventLabels(container) {
  const context = document.createElement('canvas').getContext('2d');
  const labels = new Map();
  const observer = new ResizeObserver(function fitLabels(entries) {
    for (const { target, contentRect } of entries) {
      const { title, time, fullTitle } = labels.get(target);
      const width = contentRect.width;
      const titleStyle = getComputedStyle(title);
      let lineCount = 1;
      let showTime = false;
      if (time) {
        const timeStyle = getComputedStyle(time);
        const titleHeight = parseFloat(titleStyle.lineHeight);
        const timeHeight = parseFloat(timeStyle.lineHeight);
        measureWith(timeStyle);
        showTime =
          contentRect.height >= titleHeight + timeHeight &&
          context.measureText(time.textContent).width <= width;
        lineCount = Math.floor((contentRect.height - (showTime ? timeHeight : 0)) / titleHeight);
      }
      measureWith(titleStyle);
      title.textContent = fitWeekEventTitle(
        fullTitle,
        lineCount,
        (line) => context.measureText(line).width <= width,
      );
      if (time) {
        title.hidden = !title.textContent;
        time.hidden = !showTime || title.hidden;
      }
      target.classList.add('is-fitted');
    }
  });

  function measureWith(style) {
    context.font = `${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
  }

  for (const box of container.querySelectorAll('.week-event-labels')) {
    const [title, time] = /** @type {HTMLCollectionOf<HTMLElement>} */ (box.children);
    labels.set(box, { title, time, fullTitle: title.textContent });
    observer.observe(box);
  }
  for (const title of container.querySelectorAll('.allday-span-title')) {
    labels.set(title, { title, time: null, fullTitle: title.textContent });
    observer.observe(title);
  }
  return observer;
}
