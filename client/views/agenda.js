import { state } from '../app/state.js';
import { localDateStr } from '../app/utils.js';
import { dayWindow, shiftLabel, todayLabel } from '../app/dayWindow.js';
import { initLongPressCreate } from '../components/dnd.js';
import { getAllEventCategories } from '../app/eventUtils.js';
import { taskSourceVisible } from '../app/taskUtils.js';
import { buildDayHeader, buildEventRow, buildFreeTimeRow, buildTaskRow } from './agendaRows.js';
import { freeTimeBeforeEvents } from './agendaFreeTime.js';
import { icon } from '../components/icons.js';
import { initPullToLoad } from '../components/pullToLoad.js';

const PAST_CHUNK_DAYS = 7;

// The scroll listener lives on the view container, which survives re-renders —
// keep a handle so each render can detach the previous one.
let scrollHandler = null;
let detachPull = null;

/**
 * Render the agenda view into the given container element.
 * @param {HTMLElement} container
 * @param {(event: any) => void} onEventClick
 * @param {(task: any) => void} [onTaskClick]
 * @param {(task: any) => void} [onTaskComplete]
 * @param {(d: Date) => void} [onNewEvent] - long-press on a day opens a new event for that date
 * @param {(start: Date, end: Date) => void} [onFreeTimeClick]
 */
export function renderAgenda(
  container,
  onEventClick,
  onTaskClick,
  onTaskComplete,
  onNewEvent,
  onFreeTimeClick,
) {
  container.innerHTML = '';
  if (scrollHandler) {
    container.removeEventListener('scroll', scrollHandler);
    scrollHandler = null;
  }
  if (detachPull) {
    detachPull();
    detachPull = null;
  }

  const tz = state.config.timezone;
  const today = todayLabel(tz);
  const agendaDays = state.config.agendaDays ?? 90;
  // How many days before today are shown; grows in chunks via the "Earlier"
  // button or by pulling down at the top of the list.
  let pastDays = 0;

  // ── Category filter ──────────────────────────────────────
  let activeCategoryFilter = '';

  const filterBar = document.createElement('div');
  filterBar.className =
    'sticky top-0 z-[5] flex shrink-0 items-center gap-xs overflow-x-auto border-b border-border bg-bg px-md py-xs [scrollbar-width:none] empty:hidden rail:mx-auto rail:max-w-agenda';

  function buildCatFilter() {
    const hiddenEvCats = state.config.hiddenEventCategories || [];
    const visibleEvents = state.events.filter((ev) => !state.hiddenCalendars.has(ev.calendarId));
    const allCats = getAllEventCategories(visibleEvents).filter((c) => !hiddenEvCats.includes(c));
    if (!allCats.length) return;

    const label = document.createElement('span');
    label.className = 'shrink-0 text-sm text-text-secondary';
    label.textContent = 'Filter:';
    filterBar.appendChild(label);

    for (const cat of ['', ...allCats]) {
      const chip = document.createElement('button');
      chip.type = 'button';
      // The same chip as the Tasks view's category filter.
      chip.className = 'filter-chip';
      chip.dataset.category = cat;
      chip.setAttribute('aria-pressed', String(activeCategoryFilter === cat));
      chip.textContent = cat || 'All';
      chip.addEventListener('click', function selectCategory() {
        activeCategoryFilter = activeCategoryFilter === cat ? '' : cat;
        for (const button of filterBar.querySelectorAll('button')) {
          button.setAttribute(
            'aria-pressed',
            String(button.dataset.category === activeCategoryFilter),
          );
        }
        renderDays();
      });
      filterBar.appendChild(chip);
    }
  }
  buildCatFilter();
  container.appendChild(filterBar);
  // Day headers stick just under the filter bar, which is sticky itself.
  container.style.setProperty('--agenda-sticky-top', `${filterBar.offsetHeight}px`);

  // ── Past days ────────────────────────────────────────────
  const earlierBtn = document.createElement('button');
  earlierBtn.type = 'button';
  // Understated on a phone: loading past days is occasional, the days ahead are
  // the point. On desktop muted text read as disabled, so it is a tonal button.
  earlierBtn.className =
    'group mx-auto flex min-h-agenda-earlier items-center gap-2xs rounded-full px-md text-label-medium text-text-secondary hover:bg-surface-low hover:text-text data-armed:bg-surface-high data-armed:text-text rail:my-sm rail:min-h-xl rail:bg-surface-high rail:pr-lg rail:pl-md rail:text-label-large rail:text-text rail:hover:bg-nav-indicator';
  // The bundled icon subset has expand_more only, so it is turned to point up.
  earlierBtn.innerHTML = `${icon('expand_more', 'symbol-small rotate-180')}<span class="group-data-armed:hidden">Earlier</span><span class="hidden group-data-armed:inline">Release for earlier</span>`;
  earlierBtn.addEventListener('click', loadEarlier);
  container.appendChild(earlierBtn);

  // ── Day groups ───────────────────────────────────────────
  const dayContainer = document.createElement('div');
  dayContainer.className = 'rail:mx-auto rail:max-w-agenda';
  container.appendChild(dayContainer);

  const todayChip = document.createElement('button');
  todayChip.type = 'button';
  // Parked at the right edge just above the quick-add bar, where it covers the
  // end of a row rather than a day header in the middle of the list.
  todayChip.className =
    'fixed right-[calc(var(--spacing-md)+var(--app-safe-area-right))] bottom-[calc(var(--nav-height)+var(--cal-quickadd-h)+var(--spacing-sm)+var(--app-safe-area-bottom))] z-40 flex items-center gap-xs rounded-lg bg-primary-action px-md py-xs text-label-large text-on-primary-action shadow-floating hidden';
  todayChip.textContent = 'Today';
  todayChip.addEventListener('click', scrollToToday);
  container.appendChild(todayChip);

  function todayEl() {
    return dayContainer.querySelector('.agenda-group.is-today');
  }

  // Prepending days shifts everything down — keep today's group visually still.
  function loadEarlier() {
    const before = todayEl()?.getBoundingClientRect().top ?? 0;
    pastDays += PAST_CHUNK_DAYS;
    renderDays();
    const after = todayEl()?.getBoundingClientRect().top ?? 0;
    container.scrollTop += after - before;
    updateTodayChip();
  }

  function scrollToToday() {
    const el = todayEl();
    if (!el) return;
    const delta = el.getBoundingClientRect().top - container.getBoundingClientRect().top;
    container.scrollTo({ top: container.scrollTop + delta, behavior: 'smooth' });
  }

  function updateTodayChip() {
    const el = todayEl();
    if (!el) {
      todayChip.classList.add('hidden');
      return;
    }
    const view = container.getBoundingClientRect();
    const rect = el.getBoundingClientRect();
    const above = rect.bottom < view.top;
    const below = rect.top > view.bottom;
    todayChip.innerHTML = `${icon(above ? 'arrow_upward' : 'arrow_downward', 'symbol-small')} Today`;
    todayChip.classList.toggle('hidden', !above && !below);
  }

  scrollHandler = updateTodayChip;
  container.addEventListener('scroll', scrollHandler, { passive: true });
  detachPull = initPullToLoad(container, earlierBtn, loadEarlier);

  function renderDays() {
    const fragments = [];
    const visibleEvents = state.events.filter((ev) => !state.hiddenCalendars.has(ev.calendarId));
    for (let i = -pastDays; i < agendaDays; i++) {
      const day = shiftLabel(today, i);
      const str = localDateStr(day);
      const window = dayWindow(str, tz);
      const dayEvents = visibleEvents.filter((ev) => {
        if (ev.allDay) return ev.start.slice(0, 10) <= str && ev.end.slice(0, 10) > str;
        return new Date(ev.start) < window.end && new Date(ev.end) > window.start;
      });
      const allDay = dayEvents.filter((ev) => ev.allDay);
      const timed = dayEvents
        .filter((ev) => !ev.allDay)
        .sort((a, b) => Date.parse(a.start) - Date.parse(b.start));
      const freeTime = state.config.showAgendaFreeTime && freeTimeBeforeEvents(timed);
      const dayTasks =
        (state.config.showTasksOnAgenda ?? state.config.showTasksOnCalendar)
          ? state.tasks.filter(
              (t) =>
                t.due === str &&
                t.status !== 'COMPLETED' &&
                taskSourceVisible(t, state.hiddenCalendars),
            )
          : [];

      const isToday = i === 0;
      const header = document.createElement('div');
      header.className = 'agenda-group px-sm' + (isToday ? ' is-today' : '');
      if (i < 0) header.classList.add('opacity-70');

      const shownEvents = [...allDay, ...timed].filter(function matchesFilter(ev) {
        return !activeCategoryFilter || ev.categories?.includes(activeCategoryFilter);
      });
      const isEmpty = !shownEvents.length && !dayTasks.length;
      header.appendChild(buildDayHeader(day, i, isEmpty));
      let lastShownGap = null;
      for (const ev of shownEvents) {
        const gap = !ev.allDay && freeTime && freeTime.get(Date.parse(ev.start));
        if (gap && gap !== lastShownGap) {
          header.appendChild(buildFreeTimeRow(gap, onFreeTimeClick));
          lastShownGap = gap;
        }
        header.appendChild(buildEventRow(ev, window, onEventClick));
      }
      for (const task of dayTasks) {
        header.appendChild(buildTaskRow(task, onTaskClick, onTaskComplete));
      }

      if (onNewEvent) {
        const capturedDay = new Date(day);
        initLongPressCreate(header, {
          skipSelector: '.event-card,.task-check,.agenda-gap',
          onLongPress() {
            onNewEvent(capturedDay);
          },
        });
      }

      fragments.push(header);
    }
    dayContainer.replaceChildren(...fragments);
  }
  renderDays();
}
