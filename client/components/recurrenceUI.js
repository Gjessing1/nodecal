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
import { icon } from './icons.js';

// "Every [n] weeks" sits on its own line under the preset select, reading as
// one phrase. The preset row always sits inside a .modal-field, whose
// `width: 100%` on inputs and selects wins over utilities without `!`.
const INTERVAL_ROW_CLASSES = 'flex basis-full items-center gap-sm pt-xs text-md';
const NUMBER_CLASSES = 'w-interval-field! px-field-y py-xs text-center';
const SECTION_CLASSES = 'flex flex-col gap-sm border-t border-border-subtle pt-sm';
const RADIO_ROW_CLASSES = 'flex cursor-pointer items-center gap-sm py-2xs text-md';
const RADIO_CLASSES = 'w-auto shrink-0';
const LABEL_CLASSES = 'text-sm font-medium text-text-muted';
// Seven equal buttons on one row, whatever the sheet's width.
const CHIP_CLASSES = 'h-xl min-w-0 rounded-full border text-sm transition-colors duration-100';

/** @param {boolean} active */
function chipClasses(active) {
  if (active) return `${CHIP_CLASSES} border-accent bg-accent text-on-accent`;
  return `${CHIP_CLASSES} border-border text-text-muted`;
}

const UNIT_NAMES = { day: 'day', week: 'week', month: 'month', year: 'year' };

/**
 * @param {string} unit - day | week | month | year
 * @param {number} n
 */
function unitLabel(unit, n) {
  return n === 1 ? UNIT_NAMES[unit] : `${UNIT_NAMES[unit]}s`;
}

/**
 * A disclosure button with the editor's shared chevron.
 * @param {string} label
 * @param {boolean} open
 * @param {string} [className]
 */
function disclosureButton(label, open, className = 'rec-toggle') {
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = className;
  btn.setAttribute('aria-expanded', String(open));
  btn.innerHTML = `<span></span>${icon('expand_more', 'rec-toggle-chevron')}`;
  btn.firstElementChild.textContent = label;
  return btn;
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

  /**
   * "Every [n] <unit>" with the unit following the number.
   * @param {number} value
   * @param {(n: number) => void} onInterval
   */
  function intervalInput(value, onInterval) {
    const iInput = document.createElement('input');
    iInput.type = 'number';
    iInput.min = '1';
    iInput.max = '99';
    iInput.className = NUMBER_CLASSES;
    iInput.value = String(value);
    iInput.setAttribute('aria-label', 'Interval');
    iInput.addEventListener('input', () => {
      onInterval(Math.max(1, parseInt(iInput.value) || 1));
      notify();
    });
    return iInput;
  }

  function refreshInlineExtra() {
    inlineExtra.innerHTML = '';
    inlineExtra.className = preset === 'weekly' || preset === 'custom' ? INTERVAL_ROW_CLASSES : '';
    if (preset === 'weekly') {
      const unit = document.createElement('span');
      unit.textContent = unitLabel('week', weeklyInterval);
      const iInput = intervalInput(weeklyInterval, function setWeeklyInterval(n) {
        weeklyInterval = n;
        unit.textContent = unitLabel('week', n);
      });
      inlineExtra.append(document.createTextNode('Every'), iInput, unit);
    } else if (preset === 'custom') {
      const fSel = document.createElement('select');
      fSel.className = 'flex-1';
      fSel.setAttribute('aria-label', 'Unit');
      function labelUnits() {
        for (const o of fSel.options) o.textContent = unitLabel(o.value, customInterval);
      }
      for (const v of ['day', 'week', 'month', 'year']) {
        const o = document.createElement('option');
        o.value = v;
        if (v === customFreq) o.selected = true;
        fSel.appendChild(o);
      }
      labelUnits();
      fSel.addEventListener('change', () => {
        customFreq = fSel.value;
        notify();
      });
      const iInput = intervalInput(customInterval, function setCustomInterval(n) {
        customInterval = n;
        labelUnits();
      });
      inlineExtra.append(document.createTextNode('Every'), iInput, fSel);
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

  // Empty sections take no room, so the column's gap does not stack up.
  const subWrap = document.createElement('div');
  subWrap.className = 'empty:hidden';
  const endWrap = document.createElement('div');
  endWrap.className = SECTION_CLASSES;
  const previewWrap = document.createElement('div');
  previewWrap.className = 'flex flex-col gap-xs empty:hidden';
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
      endWrap.className = 'hidden';
      advWrap.className = 'hidden';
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
    chipsRow.className = 'grid grid-cols-7 gap-xs';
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
    label.id = 'rec-ends-label';
    label.textContent = 'Ends';
    const segments = document.createElement('div');
    segments.className = 'segmented';
    segments.setAttribute('role', 'group');
    segments.setAttribute('aria-labelledby', label.id);
    for (const [v, l] of [
      ['never', 'Never'],
      ['date', 'On date'],
      ['count', 'After'],
    ]) {
      const seg = document.createElement('button');
      seg.type = 'button';
      seg.className = 'segmented-btn';
      seg.setAttribute('aria-pressed', String(endMode === v));
      seg.textContent = l;
      seg.addEventListener('click', () => {
        if (endMode === v) return;
        endMode = v;
        notify();
        renderEndConditions();
      });
      segments.appendChild(seg);
    }
    endWrap.append(label, segments);

    // Only the chosen ending's own value, below the control.
    if (endMode === 'date') {
      const dBtn = document.createElement('button');
      dBtn.type = 'button';
      dBtn.className = 'date-picker-btn has-icon';
      dBtn.setAttribute('aria-haspopup', 'dialog');
      dBtn.innerHTML = `${icon('calendar_today', 'date-picker-icon')}<span class="date-picker-label"></span>`;
      dBtn.lastElementChild.textContent = endDate
        ? endDate.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })
        : 'Pick end date';
      dBtn.addEventListener('click', () => {
        showDatePicker(endDate || new Date(), (sel) => {
          endDate = sel;
          notify();
          renderEndConditions();
        });
      });
      endWrap.appendChild(dBtn);
    } else if (endMode === 'count') {
      const row = document.createElement('div');
      row.className = 'flex items-center gap-sm text-md';
      const cInput = document.createElement('input');
      cInput.type = 'number';
      cInput.min = '1';
      cInput.max = '999';
      cInput.className = NUMBER_CLASSES;
      cInput.value = String(endCount);
      cInput.setAttribute('aria-label', 'Number of occurrences');
      const unit = document.createElement('span');
      unit.textContent = endCount === 1 ? 'occurrence' : 'occurrences';
      cInput.addEventListener('input', () => {
        endCount = Math.max(1, parseInt(cInput.value) || 1);
        unit.textContent = endCount === 1 ? 'occurrence' : 'occurrences';
        notify();
      });
      row.append(cInput, unit);
      endWrap.appendChild(row);
    }
  }

  function renderAdvanced() {
    const body = document.createElement('div');
    body.className = 'flex flex-col gap-xs hidden';
    let open = rawMode;
    const toggle = disclosureButton('Advanced', open);
    toggle.addEventListener('click', () => {
      open = !open;
      toggle.setAttribute('aria-expanded', String(open));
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
    // One neutral surface: the rule in words, and the next dates folded in it.
    const surface = document.createElement('div');
    surface.className = 'rec-summary';
    const summary = document.createElement('div');
    summary.className = 'rec-summary-text';
    summary.textContent = humanReadable(cfg) || rruleStr;
    surface.appendChild(summary);
    previewWrap.appendChild(surface);

    const toggle = disclosureButton('Upcoming dates', previewCalOpen);
    toggle.classList.add('hidden');
    const calWrap = document.createElement('div');

    function syncToggle() {
      toggle.setAttribute('aria-expanded', String(previewCalOpen));
      calWrap.classList.toggle('hidden', !previewCalOpen);
    }
    toggle.addEventListener('click', () => {
      previewCalOpen = !previewCalOpen;
      syncToggle();
    });
    syncToggle();
    surface.append(toggle, calWrap);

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
