import { state } from '../app/state.js';
import { showDatePicker } from './datePicker.js';
import {
  DAY_LONG,
  JS_DOW_TO_CODE,
  WEEKDAYS_SET,
  ordinal,
  parseRrule,
  serializeConfig,
  humanReadable,
} from './rruleParser.js';
import { getOccurrences, buildMiniCal } from './recurrencePreview.js';

// The preset row always sits inside a .modal-field, whose `width: 100%` on
// inputs and selects wins over utilities, so these only set what it leaves alone.
const INLINE_EXTRA_CLASSES = 'flex items-center gap-xs text-sm whitespace-nowrap';
// Custom extras drop to their own line under the preset select at full width.
const CUSTOM_EXTRA_CLASSES = 'mt-xs flex basis-full gap-sm';
const NUMBER_PADDING_CLASSES = 'px-field-y py-xs text-center';
const SECTION_CLASSES = 'flex flex-col gap-xs border-t border-border pt-xs';
const RADIO_ROW_CLASSES = 'flex cursor-pointer items-center gap-sm py-2xs text-md';
const RADIO_CLASSES = 'w-auto shrink-0';
const LABEL_CLASSES = 'text-sm font-medium text-text-muted';
const CHIP_CLASSES = 'rounded-lg border px-control py-xs text-sm transition-colors duration-100';

/** @param {boolean} active */
function chipClasses(active) {
  if (active) return `${CHIP_CLASSES} border-accent bg-accent text-on-accent`;
  return `${CHIP_CLASSES} border-border text-text-muted`;
}

/**
 * Build the full recurrence editor UI.
 * @param {Date} startDate - event/task start date (used to derive presets)
 * @param {string|null} currentRrule - existing RRULE string or null
 * @param {(rrule: string|null) => void} onChange - called with new RRULE or null
 * @param {{ hideWeekdays?: boolean, presetContainer?: HTMLElement }} [opts] - presetContainer: mount the preset row elsewhere (split layout)
 * @returns {HTMLElement & { onStartDateChange?: (d: Date) => void }}
 */
export function buildRecurrenceEditor(startDate, currentRrule, onChange, opts = {}) {
  const root = /** @type {HTMLDivElement & { onStartDateChange?: (d: Date) => void }} */ (
    document.createElement('div')
  );
  root.className = 'flex flex-col gap-sm';

  // ── State ───────────────────────────────────────────────────────────────────
  let cfg = parseRrule(currentRrule);
  const isComplex = !cfg && !!currentRrule;
  let rawMode = isComplex;
  let rawRrule = isComplex ? currentRrule : '';
  let rawTouched = false;
  // The occurrence mini-calendar is collapsed by default — the summary line is
  // enough at a glance. Kept across re-renders so it stays open once expanded.
  let previewCalOpen = false;

  function cfgToPreset(c) {
    if (!c) return 'none';
    if (c.freq === 'daily' && !c.byWeekdays && !c.byMonthDay && c.interval === 1) return 'daily';
    if (
      c.freq === 'weekly' &&
      c.byWeekdays?.length === 5 &&
      c.byWeekdays.every((d) => WEEKDAYS_SET.has(d))
    )
      return 'weekdays';
    if (c.freq === 'weekly') return 'weekly';
    if (c.freq === 'monthly') return 'monthly';
    if (c.freq === 'yearly') return 'yearly';
    return 'custom';
  }
  let preset = rawMode ? 'none' : cfgToPreset(cfg);

  const dow = JS_DOW_TO_CODE[startDate.getDay()];
  const dom = startDate.getDate();
  const daysInMonth = new Date(startDate.getFullYear(), startDate.getMonth() + 1, 0).getDate();
  const isLastWeek = dom + 7 > daysInMonth;
  const weekOrdinal = isLastWeek ? -1 : Math.ceil(dom / 7);
  let monthlyMode = cfg?.bySetPos !== null && cfg?.bySetPos !== undefined ? 'nth' : 'dom';
  let monthlyModeExplicit = false;

  let endMode = cfg?.until ? 'date' : cfg?.count ? 'count' : 'never';
  let endDate = cfg?.until || null;
  let endCount = cfg?.count || 10;

  const defaultWeeklyDays = () => [dow];
  let weeklyDays =
    cfg?.freq === 'weekly' && cfg.byWeekdays ? [...cfg.byWeekdays] : defaultWeeklyDays();
  let weeklyInterval = (cfg?.freq === 'weekly' ? cfg.interval : null) || 1;

  let customInterval = cfg?.interval || 1;
  let customFreq = cfg?.freq || 'day';

  // ── Build current RRULE from state ─────────────────────────────────────────
  function buildRrule() {
    if (rawMode) return rawTouched ? rawRrule || null : isComplex ? currentRrule : null;
    if (preset === 'none') return null;
    const c = /** @type {import('./rruleParser.js').RecurrenceConfig} */ ({
      freq: 'daily',
      interval: 1,
    });
    if (preset === 'daily') {
      c.freq = 'daily';
      c.interval = 1;
    } else if (preset === 'weekdays') {
      c.freq = 'weekly';
      c.interval = 1;
      c.byWeekdays = ['MO', 'TU', 'WE', 'TH', 'FR'];
    } else if (preset === 'weekly') {
      c.freq = 'weekly';
      c.interval = weeklyInterval;
      c.byWeekdays = weeklyDays.length ? [...weeklyDays] : [dow];
    } else if (preset === 'monthly') {
      c.freq = 'monthly';
      c.interval = 1;
      if (monthlyMode === 'nth') {
        c.bySetPos = weekOrdinal;
        c.byWeekdays = [dow];
      } else {
        c.byMonthDay = dom;
      }
    } else if (preset === 'yearly') {
      c.freq = 'yearly';
      c.interval = 1;
    } else if (preset === 'custom') {
      c.freq =
        customFreq === 'day'
          ? 'daily'
          : customFreq === 'week'
            ? 'weekly'
            : customFreq === 'month'
              ? 'monthly'
              : 'yearly';
      c.interval = customInterval;
    }
    if (endMode === 'date' && endDate) c.until = endDate;
    else if (endMode === 'count') c.count = endCount;
    cfg = c;
    return serializeConfig(c);
  }

  function notify() {
    onChange(buildRrule() || null);
    refreshPreview();
  }

  // ── Sections ────────────────────────────────────────────────────────────────
  const presetWrap = document.createElement('div');
  presetWrap.className = 'flex flex-wrap items-center gap-xs';
  const presetSel = document.createElement('select');
  presetSel.className = 'min-w-rec-preset flex-1';
  presetSel.setAttribute('aria-label', 'Repeat');

  // Inline extras: interval shown next to the preset select for weekly/custom
  const inlineExtra = document.createElement('span');

  const presetOptions = [
    ['none', 'None'],
    ['daily', 'Daily'],
    ...(!opts.hideWeekdays ? [['weekdays', 'Weekdays']] : []),
    ['weekly', 'Weekly'],
    ['monthly', 'Monthly'],
    ['yearly', 'Yearly'],
    ['custom', 'Custom…'],
  ];
  for (const [v, l] of presetOptions) {
    const o = document.createElement('option');
    o.value = v;
    o.textContent = l;
    if (v === preset) o.selected = true;
    presetSel.appendChild(o);
  }

  function refreshInlineExtra() {
    inlineExtra.innerHTML = '';
    // Set on every refresh so going from Custom back to Weekly drops the custom layout.
    inlineExtra.className = preset === 'custom' ? CUSTOM_EXTRA_CLASSES : INLINE_EXTRA_CLASSES;
    if (preset === 'weekly') {
      inlineExtra.appendChild(document.createTextNode(' every '));
      const iInput = document.createElement('input');
      iInput.type = 'number';
      iInput.min = '1';
      iInput.max = '99';
      iInput.className = NUMBER_PADDING_CLASSES;
      iInput.value = String(weeklyInterval);
      iInput.addEventListener('input', () => {
        weeklyInterval = Math.max(1, parseInt(iInput.value) || 1);
        notify();
      });
      inlineExtra.appendChild(iInput);
      inlineExtra.appendChild(document.createTextNode(' wk'));
    } else if (preset === 'custom') {
      const iInput = document.createElement('input');
      iInput.type = 'number';
      iInput.min = '1';
      iInput.max = '99';
      iInput.className = `flex-1 ${NUMBER_PADDING_CLASSES}`;
      iInput.value = String(customInterval);
      iInput.addEventListener('input', () => {
        customInterval = Math.max(1, parseInt(iInput.value) || 1);
        notify();
      });
      const fSel = document.createElement('select');
      fSel.className = 'flex-[3]';
      for (const [v, l] of [
        ['day', 'day'],
        ['week', 'week'],
        ['month', 'month'],
        ['year', 'year'],
      ]) {
        const o = document.createElement('option');
        o.value = v;
        o.textContent = l;
        if (v === customFreq) o.selected = true;
        fSel.appendChild(o);
      }
      fSel.addEventListener('change', () => {
        customFreq = fSel.value;
        notify();
      });
      inlineExtra.append(iInput, fSel);
    }
  }

  presetSel.addEventListener('change', () => {
    preset = presetSel.value;
    rawMode = false;
    if (preset === 'weekly' && !weeklyDays.length) weeklyDays = defaultWeeklyDays();
    refreshInlineExtra();
    notify();
    renderSub();
  });
  presetWrap.append(presetSel, inlineExtra);

  // opts.presetContainer: if provided, the preset row goes there (split layout).
  // root then contains only the sub-UI (chips, end conditions, preview, advanced).
  if (opts.presetContainer) {
    opts.presetContainer.appendChild(presetWrap);
  } else {
    root.appendChild(presetWrap);
  }

  const subWrap = document.createElement('div');
  const endWrap = document.createElement('div');
  endWrap.className = SECTION_CLASSES;
  const previewWrap = document.createElement('div');
  previewWrap.className = 'flex flex-col gap-xs';
  const advWrap = document.createElement('div');
  advWrap.className = SECTION_CLASSES;
  root.append(subWrap, endWrap, previewWrap, advWrap);

  refreshInlineExtra();

  // ── Sub-UI ──────────────────────────────────────────────────────────────────
  function renderSub() {
    subWrap.innerHTML = '';
    endWrap.innerHTML = '';
    advWrap.innerHTML = '';
    if (preset === 'none' && !rawMode) {
      previewWrap.innerHTML = '';
      // Remove borders so empty sections don't steal space
      endWrap.className = '';
      advWrap.className = '';
      return;
    }
    endWrap.className = SECTION_CLASSES;
    advWrap.className = SECTION_CLASSES;
    if (preset === 'weekly') renderWeekly();
    else if (preset === 'monthly') renderMonthly();
    else if (preset === 'custom') renderCustom();
    renderEndConditions();
    renderAdvanced();
  }

  function renderWeekly() {
    const chipsRow = document.createElement('div');
    chipsRow.className = 'flex flex-wrap gap-field-y';
    const dayOrder =
      state.config.weekStart !== 'sunday'
        ? ['MO', 'TU', 'WE', 'TH', 'FR', 'SA', 'SU']
        : ['SU', 'MO', 'TU', 'WE', 'TH', 'FR', 'SA'];
    const shortLabel = { MO: 'Mo', TU: 'Tu', WE: 'We', TH: 'Th', FR: 'Fr', SA: 'Sa', SU: 'Su' };
    for (const code of dayOrder) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = chipClasses(weeklyDays.includes(code));
      btn.textContent = shortLabel[code];
      btn.addEventListener('click', () => {
        if (weeklyDays.includes(code)) {
          if (weeklyDays.length > 1) weeklyDays = weeklyDays.filter((d) => d !== code);
        } else {
          weeklyDays = [...weeklyDays, code];
        }
        btn.className = chipClasses(weeklyDays.includes(code));
        notify();
      });
      chipsRow.appendChild(btn);
    }
    subWrap.appendChild(chipsRow);
  }

  function renderMonthly() {
    const ordLabels = { 1: 'First', 2: 'Second', 3: 'Third', 4: 'Fourth', '-1': 'Last' };
    const posLabel = ordLabels[String(weekOrdinal)] || ordinal(weekOrdinal);

    for (const [val, text] of [
      ['dom', ` Day ${dom} of every month`],
      ['nth', ` ${posLabel} ${DAY_LONG[dow]} of every month`],
    ]) {
      const row = document.createElement('label');
      row.className = RADIO_ROW_CLASSES;
      const r = document.createElement('input');
      r.type = 'radio';
      r.className = RADIO_CLASSES;
      r.name = 'monthly-mode';
      r.value = val;
      r.checked = monthlyMode === val;
      r.addEventListener('change', () => {
        monthlyMode = val;
        monthlyModeExplicit = true;
        notify();
      });
      row.append(r, document.createTextNode(text));
      subWrap.appendChild(row);
    }
  }

  function renderCustom() {
    // Interval is shown inline with the preset select via refreshInlineExtra()
  }

  function renderEndConditions() {
    // Re-run on every end-mode change and date pick, not only from renderSub().
    endWrap.innerHTML = '';
    const label = document.createElement('div');
    label.className = LABEL_CLASSES;
    label.textContent = 'Ends';
    endWrap.appendChild(label);
    for (const [v, l] of [
      ['never', 'Never'],
      ['date', 'On date'],
      ['count', 'After'],
    ]) {
      const rowEl = document.createElement('label');
      rowEl.className = RADIO_ROW_CLASSES;
      const r = document.createElement('input');
      r.type = 'radio';
      r.className = RADIO_CLASSES;
      r.name = 'end-mode';
      r.value = v;
      r.checked = endMode === v;
      r.addEventListener('change', () => {
        endMode = v;
        notify();
        renderEndConditions();
      });
      rowEl.append(r, document.createTextNode(' ' + l));
      if (v === 'date' && endMode === 'date') {
        const dBtn = document.createElement('button');
        dBtn.type = 'button';
        dBtn.className = 'date-picker-btn ml-xs';
        dBtn.textContent = endDate
          ? endDate.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })
          : 'Pick date';
        dBtn.addEventListener('click', () => {
          showDatePicker(endDate || new Date(), (sel) => {
            endDate = sel;
            notify();
            renderEndConditions();
          });
        });
        rowEl.append(document.createTextNode(' '), dBtn);
      }
      if (v === 'count' && endMode === 'count') {
        const cInput = document.createElement('input');
        cInput.type = 'number';
        cInput.min = '1';
        cInput.max = '999';
        cInput.className = `w-interval-field ${NUMBER_PADDING_CLASSES}`;
        cInput.value = String(endCount);
        cInput.addEventListener('input', () => {
          endCount = Math.max(1, parseInt(cInput.value) || 1);
          notify();
        });
        rowEl.append(document.createTextNode(' '), cInput, document.createTextNode(' occurrences'));
      }
      endWrap.appendChild(rowEl);
    }
  }

  function renderAdvanced() {
    const toggle = document.createElement('button');
    toggle.type = 'button';
    toggle.className = 'py-2xs text-left text-sm text-text-muted';
    const body = document.createElement('div');
    body.className = 'flex flex-col gap-xs pt-xs hidden';
    let open = rawMode;
    toggle.textContent = (open ? '▼' : '▶') + ' Advanced';
    toggle.addEventListener('click', () => {
      open = !open;
      toggle.textContent = (open ? '▼' : '▶') + ' Advanced';
      body.classList.toggle('hidden', !open);
    });
    const rawLabel = document.createElement('div');
    rawLabel.className = LABEL_CLASSES;
    rawLabel.textContent = 'Custom RRULE';
    const rawInput = document.createElement('input');
    rawInput.type = 'text';
    rawInput.className = 'w-full font-mono text-sm';
    rawInput.placeholder = 'e.g. FREQ=WEEKLY;BYDAY=MO,WE';
    rawInput.value = rawMode ? currentRrule || '' : buildRrule() || '';
    if (rawMode && isComplex) {
      const notice = document.createElement('div');
      notice.className = 'text-sm text-danger';
      notice.textContent = 'Complex recurrence rule — edit with care';
      body.appendChild(notice);
    }
    rawInput.addEventListener('input', () => {
      rawMode = true;
      rawRrule = rawInput.value.trim();
      rawTouched = true;
      presetSel.value = 'none';
      preset = 'none';
      notify();
    });
    body.append(rawLabel, rawInput);
    body.classList.toggle('hidden', !open);
    advWrap.append(toggle, body);
  }

  // ── Preview ─────────────────────────────────────────────────────────────────
  function refreshPreview() {
    previewWrap.innerHTML = '';
    const rruleStr = buildRrule();
    if (!rruleStr) return;
    const summary = document.createElement('div');
    summary.className =
      'rounded-sm border-l-3 border-accent bg-accent-light px-sm py-xs text-sm text-accent';
    summary.textContent = humanReadable(cfg) || rruleStr;
    previewWrap.appendChild(summary);

    const toggle = document.createElement('button');
    toggle.type = 'button';
    toggle.className = 'add-field-btn hidden';
    const calWrap = document.createElement('div');

    function syncToggle() {
      toggle.textContent = previewCalOpen ? '− Upcoming dates' : '+ Upcoming dates';
      calWrap.classList.toggle('hidden', !previewCalOpen);
    }
    toggle.addEventListener('click', () => {
      previewCalOpen = !previewCalOpen;
      syncToggle();
    });
    syncToggle();
    previewWrap.append(toggle, calWrap);

    getOccurrences(rruleStr, startDate).then((dates) => {
      // previewWrap may have been rebuilt by a later refresh while we awaited
      if (!dates.length || !previewWrap.contains(calWrap)) return;
      toggle.classList.remove('hidden');
      calWrap.replaceChildren(buildMiniCal(dates));
    });
  }

  // ── Start date change hook ──────────────────────────────────────────────────
  root.onStartDateChange = (_newDate) => {
    if (!monthlyModeExplicit && preset === 'monthly') {
      notify();
      renderSub();
    }
    refreshPreview();
  };

  renderSub();
  refreshPreview();
  return root;
}

// Re-export parser utilities for consumers that need them directly
export { parseRrule, serializeConfig, humanReadable } from './rruleParser.js';
