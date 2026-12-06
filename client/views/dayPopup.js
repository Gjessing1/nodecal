import { icon, sparkleIcon } from '../components/icons.js';
import { state, calendarById } from '../app/state.js';
import { buildWeather } from '../components/weatherIcon.js';
import { dayEvents, dayTasks, buildEventRow, buildTaskRow } from './dayItems.js';
import { assistantEnabled, openAssistant } from '../components/termatePanel.js';
import { dayContext, timeOpts } from '../app/termateContext.js';

/**
 * Show the day popup overlay. The month grid, the week day headers and the week
 * all-day row all open it, and all three carry the same callback bag, so it is
 * taken whole rather than unpacked into eight positional arguments at each site.
 *
 * @param {Date} day
 * @param {string} dayStr - YYYY-MM-DD
 * @param {any} cb - the view's callback bag
 */
export function showDayPopup(day, dayStr, cb) {
  const { onEventClick, onDayClick, onTaskComplete, onTaskClick, onNewTask } = cb;
  const onNewEvent = cb.onNewEvent;
  document.getElementById('month-day-popup')?.remove();

  const dayEvs = dayEvents(day, dayStr);
  const tasks = dayTasks(dayStr);

  const overlay = document.createElement('div');
  overlay.id = 'month-day-popup';
  overlay.className =
    'fixed inset-0 z-[150] flex items-center justify-center bg-overlay-soft pt-[calc(var(--spacing-md)+var(--app-safe-area-top))] pr-[calc(var(--spacing-md)+var(--app-safe-area-right))] pb-[calc(var(--spacing-md)+var(--app-safe-area-bottom))] pl-[calc(var(--spacing-md)+var(--app-safe-area-left))]';
  overlay.addEventListener('click', () => overlay.remove());

  // The panel itself never scrolls: its rounded corners would clip whatever row
  // happened to be passing under them. Only the middle list scrolls, between a
  // pinned heading and a pinned action row.
  const panel = document.createElement('div');
  panel.className =
    'flex max-h-[70dvh] w-full max-w-popup flex-col overflow-hidden rounded-lg bg-surface-high shadow-popup';
  panel.addEventListener('click', (e) => e.stopPropagation());

  const heading = document.createElement('div');
  heading.className =
    'flex shrink-0 items-start justify-between gap-sm px-md pt-md pb-sm text-md font-semibold';
  const headingLeft = document.createElement('div');
  headingLeft.className = 'flex flex-col gap-2xs';
  headingLeft.textContent = day.toLocaleDateString('en-US', {
    weekday: 'long',
    month: 'long',
    day: 'numeric',
  });
  const wx = buildWeather(
    dayStr,
    state.config.weatherDaysMonth ?? state.config.weatherDays ?? 4,
    true,
  );
  if (wx) {
    const wxSpan = document.createElement('span');
    wxSpan.className = 'text-sm font-normal text-text-muted';
    wxSpan.appendChild(wx);
    headingLeft.appendChild(wxSpan);
  }
  const closeBtn = document.createElement('button');
  closeBtn.className = 'sheet-close';
  closeBtn.setAttribute('aria-label', 'Close day details');
  closeBtn.innerHTML = icon('close');
  closeBtn.addEventListener('click', () => overlay.remove());
  heading.appendChild(headingLeft);
  // In the heading, not the action row: a fourth footer button squeezes the row until its labels
  // wrap on a phone.
  if (assistantEnabled()) {
    const actions = document.createElement('div');
    actions.className = 'flex shrink-0 items-center gap-xs';
    const askBtn = document.createElement('button');
    askBtn.type = 'button';
    askBtn.className = 'sheet-close';
    askBtn.setAttribute('aria-label', 'Open in Assistant');
    askBtn.title = 'Open in Assistant';
    askBtn.innerHTML = sparkleIcon();
    askBtn.addEventListener('click', () => {
      overlay.remove();
      const label = day.toLocaleDateString('en-GB', {
        weekday: 'long',
        day: 'numeric',
        month: 'long',
        year: 'numeric',
      });
      const calendarName = (id) => calendarById(id)?.name || '';
      openAssistant(dayContext(label, dayEvs, tasks, calendarName, timeOpts(state.config)));
    });
    actions.append(askBtn, closeBtn);
    heading.appendChild(actions);
  } else {
    heading.appendChild(closeBtn);
  }
  panel.appendChild(heading);

  const body = document.createElement('div');
  body.className = 'min-h-0 flex-1 overflow-y-auto overscroll-contain px-md';
  panel.appendChild(body);

  if (!dayEvs.length && !tasks.length) {
    const empty = document.createElement('p');
    empty.className = 'py-sm text-sm text-text-muted';
    empty.textContent = 'Nothing scheduled';
    body.appendChild(empty);
  }

  for (const ev of dayEvs) {
    body.appendChild(
      buildEventRow(ev, (e) => {
        overlay.remove();
        onEventClick(e);
      }),
    );
  }

  for (const task of tasks) {
    body.appendChild(
      buildTaskRow(
        task,
        onTaskComplete &&
          ((t) => {
            onTaskComplete(t);
            overlay.remove();
          }),
        (t) => {
          overlay.remove();
          onTaskClick?.(t);
        },
      ),
    );
  }

  const footer = document.createElement('div');
  footer.className = 'flex shrink-0 gap-sm border-t border-border px-md py-sm';
  if (onNewEvent) {
    const btn = document.createElement('button');
    btn.className = 'btn btn-ghost flex-1 text-sm text-accent';
    btn.textContent = '+ Event';
    btn.addEventListener('click', () => {
      overlay.remove();
      onNewEvent(new Date(day));
    });
    footer.appendChild(btn);
  }
  if (onNewTask) {
    const btn = document.createElement('button');
    btn.className = 'btn btn-ghost flex-1 text-sm text-accent';
    btn.textContent = '+ Task';
    btn.addEventListener('click', () => {
      overlay.remove();
      onNewTask(new Date(day));
    });
    footer.appendChild(btn);
  }
  if (onDayClick) {
    const btn = document.createElement('button');
    btn.className = 'btn btn-ghost flex-1 text-sm';
    btn.innerHTML = `Day view ${icon('arrow_forward', 'symbol-small')}`;
    btn.addEventListener('click', () => {
      overlay.remove();
      onDayClick(new Date(day));
    });
    footer.appendChild(btn);
  }
  if (footer.children.length) panel.appendChild(footer);
  // Without an action row the list is the panel's last band, so it carries the
  // bottom padding the footer would otherwise have provided.
  else body.classList.add('pb-md');

  overlay.appendChild(panel);
  document.getElementById('app')?.appendChild(overlay);
}
