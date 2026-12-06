import { state } from '../app/state.js';
import { activeProfile } from '../app/profiles.js';
import { assistantTheme, fitAssistantToViewport } from './assistantAppearance.js';
import { icon, sparkleIcon } from './icons.js';

// Nodecal only frames Termate. The live frame stays mounted when the panel closes.
const PROTOCOL = 2;
const SESSION_KEY = 'nodecal-termate-session';
const ENGINES = { claude: 'Claude Code', codex: 'Codex', shell: 'Shell' };

/** @type {HTMLElement | null} */
let panel = null;
/** @type {HTMLIFrameElement | null} */
let frame = null;
/** @type {HTMLElement | null} */
let returnFocus = null;
let termateOrigin = '';
let ready = false;
let attached = false;
let opening = false;
let lastTheme = '';
/** @type {import('../app/termateContext.js').TermateContext | null} */
let context = null;

export function assistantEnabled() {
  return Boolean(state.config.termateUrl);
}

/** @param {Record<string, unknown>} message */
function post(message) {
  frame?.contentWindow?.postMessage({ ...message, termate: PROTOCOL }, termateOrigin);
}

function openSession() {
  if (opening) return;
  opening = true;
  post({
    type: 'open',
    profile: 'claude',
    session: localStorage.getItem(SESSION_KEY) || undefined,
  });
}

function syncTheme() {
  if (!ready) return;
  const theme = assistantTheme();
  if (!theme) return;
  const serialized = JSON.stringify(theme);
  if (serialized === lastTheme) return;
  lastTheme = serialized;
  post({ type: 'theme', theme });
}

/** @param {string} text @param {number} max */
function truncate(text, max) {
  if (text.length <= max) return text;
  return text.slice(0, max - 1).replace(/[\uD800-\uDBFF]$/u, '') + '…';
}

/** @param {MessageEvent} event */
function receive(event) {
  if (event.origin !== termateOrigin || event.source !== frame?.contentWindow) return;
  const data = event.data;
  if (!data || data.termate !== PROTOCOL) return;
  const summary = panel?.querySelector('.termate-session');
  if (data.type === 'ready') {
    ready = true;
    attached = false;
    opening = false;
    lastTheme = '';
    syncTheme();
    for (const button of panel?.querySelectorAll('button[data-session-action]') || []) {
      button.removeAttribute('disabled');
    }
    if (!panel?.classList.contains('hidden')) {
      openSession();
      if (context) post({ type: 'context', context });
    }
  } else if (data.type === 'session') {
    localStorage.setItem(SESSION_KEY, data.name);
    opening = false;
    attached = true;
    if (summary) {
      const provider = ENGINES[data.engine] || '';
      const title =
        data.title === data.name || data.title === provider
          ? data.name
          : `${data.title} (${data.name})`;
      summary.textContent = [provider, title].filter(Boolean).join(' · ');
      summary.setAttribute('title', summary.textContent);
    }
  } else if (data.type === 'ended' && data.name === localStorage.getItem(SESSION_KEY)) {
    localStorage.removeItem(SESSION_KEY);
    attached = false;
    if (summary) {
      summary.textContent = 'Session ended';
      summary.removeAttribute('title');
    }
  } else if (data.type === 'error') {
    opening = false;
  }
}

function mount() {
  if (panel) return;
  const url = String(state.config.termateUrl).replace(/\/+$/, '');
  termateOrigin = new URL(url).origin;
  panel = document.createElement('aside');
  panel.className = 'termate-panel hidden';
  panel.setAttribute('aria-label', 'Assistant');
  panel.innerHTML = `
    <div class="termate-head">
      <div class="termate-heading">
        <span class="termate-title">${sparkleIcon('symbol-small')}Assistant</span>
        <span class="termate-session" aria-live="polite"></span>
      </div>
      <button type="button" class="sheet-close" data-session-action="new-session" title="New session" aria-label="New session" disabled>${icon('add')}</button>
      <button type="button" class="sheet-close" data-session-action="sessions" title="Sessions" aria-label="Sessions" disabled>${icon('format_list_bulleted')}</button>
      <button type="button" class="sheet-close" id="termate-close" aria-label="Close Assistant">${icon('close')}</button>
    </div>`;
  frame = document.createElement('iframe');
  frame.className = 'termate-frame';
  frame.title = 'Assistant terminal';
  frame.allow = 'clipboard-read; clipboard-write';
  frame.src = `${url}/embed`;
  panel.appendChild(frame);

  panel.querySelector('#termate-close')?.addEventListener('click', hideAssistant);
  for (const button of panel.querySelectorAll('button[data-session-action]')) {
    button.addEventListener('click', function openPicker() {
      if (ready) post({ type: button.getAttribute('data-session-action') });
    });
  }
  panel.addEventListener('keydown', function onPanelKey(event) {
    // The editor underneath may still have its keyboard trap.
    event.stopPropagation();
    if (event.key === 'Escape') {
      event.preventDefault();
      hideAssistant();
    }
  });
  window.addEventListener('message', receive);
  window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', syncTheme);
  new MutationObserver(syncTheme).observe(document.documentElement, {
    attributes: true,
    attributeFilter: ['data-theme', 'style'],
  });
  (document.getElementById('app') || document.body).appendChild(panel);
  fitAssistantToViewport(panel);
}

export function hideAssistant() {
  if (!panel || panel.classList.contains('hidden')) return false;
  panel.classList.add('hidden');
  if (ready) post({ type: 'hide' });
  context = null;
  const target = returnFocus?.isConnected ? returnFocus : document.getElementById('more-btn');
  target?.focus({ preventScroll: true });
  returnFocus = null;
  return true;
}

/**
 * @param {import('../app/termateContext.js').TermateContext} offered
 * @param {EventTarget | null} [opener]
 */
export function openAssistant(offered, opener) {
  if (!assistantEnabled()) return;
  mount();
  returnFocus = opener instanceof HTMLElement ? opener : null;
  panel?.classList.remove('hidden');
  const profile = activeProfile()?.name;
  const body = profile ? `Calendar profile: ${profile}\n\n${offered.body}` : offered.body;
  context = {
    ...offered,
    title: truncate(offered.title, 200),
    body: truncate(body, 256 * 1024),
  };
  if (ready) {
    syncTheme();
    if (!attached) openSession();
    post({ type: 'context', context });
  }
  /** @type {HTMLElement | null | undefined} */ (panel?.querySelector('#termate-close'))?.focus({
    preventScroll: true,
  });
}
