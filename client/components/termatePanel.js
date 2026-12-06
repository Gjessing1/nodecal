import { state } from '../app/state.js';
import { isNativeAndroid } from '../app/nativeAndroid.js';
import { icon, sparkleIcon } from './icons.js';

// The Assistant: Termate (Claude Code in a browser terminal, on its own origin) in a side panel.
// Nodecal only frames it and speaks Termate's postMessage API; terminal bytes and Termate's login
// never pass through Nodecal. The frame stays alive when the panel closes, so the session does too.

const PROTOCOL = 1;
const PROFILE = 'claude';
const SESSION_KEY = 'nodecal-termate-session';
const MAX_CONTEXT_TITLE = 200;
const MAX_CONTEXT_BODY = 256 * 1024;

/** @type {HTMLElement | null} */
let panel = null;
/** @type {HTMLIFrameElement | null} */
let frame = null;
/** @type {HTMLElement | null} */
let returnFocus = null;
let termateOrigin = '';
let ready = false;
let attached = false;
// An open is in flight; a second one would launch a second session.
let opening = false;
/** @type {import('../app/termateContext.js').TermateContext | null} */
let pending = null;

/**
 * Hidden in the Android app: its WebView's cookie rules inside a frame are untested.
 */
export function assistantEnabled() {
  return Boolean(state.config.termateUrl) && !isNativeAndroid();
}

/** @param {Record<string, unknown>} message */
function post(message) {
  frame?.contentWindow?.postMessage({ ...message, termate: PROTOCOL }, termateOrigin);
}

/** @param {boolean} fresh - start a new session instead of reattaching to the last one */
function openSession(fresh) {
  if (opening) return;
  opening = true;
  attached = false;
  const session = fresh ? undefined : localStorage.getItem(SESSION_KEY) || undefined;
  post({ type: 'open', profile: PROFILE, session });
}

function flush() {
  if (!pending) return;
  // Match the embed protocol's limits even for a month of events or an imported long title.
  const context = {
    kind: pending.kind,
    title: truncate(pending.title, MAX_CONTEXT_TITLE),
    body: truncate(pending.body, MAX_CONTEXT_BODY),
  };
  post({ type: 'context', context });
  pending = null;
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
  if (data.type === 'ready') {
    // Also after Termate's login form, or a reload of the frame: reattach and resend.
    ready = true;
    opening = false;
    openSession(false);
  } else if (data.type === 'session') {
    localStorage.setItem(SESSION_KEY, data.name);
    opening = false;
    attached = true;
    flush();
  } else if (data.type === 'ended') {
    localStorage.removeItem(SESSION_KEY);
    attached = false;
  } else if (data.type === 'error') {
    opening = false;
    console.warn('Termate:', data.message);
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
      <span class="termate-title">${sparkleIcon('symbol-small')}Assistant</span>
      <button type="button" class="btn btn-ghost text-sm" id="termate-new">New session</button>
      <button type="button" class="sheet-close" id="termate-close" aria-label="Close Assistant">${icon('close')}</button>
    </div>`;
  frame = document.createElement('iframe');
  frame.className = 'termate-frame';
  frame.title = 'Assistant (Claude Code terminal)';
  // Claude Code's /copy reaches the clipboard through the terminal (OSC 52).
  frame.allow = 'clipboard-read; clipboard-write';
  frame.src = `${url}/embed`;
  panel.appendChild(frame);

  panel.querySelector('#termate-close')?.addEventListener('click', hideAssistant);
  panel.querySelector('#termate-new')?.addEventListener('click', function newSession() {
    if (!ready || opening) return;
    localStorage.removeItem(SESSION_KEY);
    openSession(true);
  });
  panel.addEventListener('keydown', function onPanelKey(event) {
    // The editor underneath may still have its keyboard trap.
    event.stopPropagation();
    if (event.key === 'Escape') {
      event.preventDefault();
      hideAssistant();
    }
  });
  window.addEventListener('message', receive);
  (document.getElementById('app') || document.body).appendChild(panel);
}

export function hideAssistant() {
  if (!panel || panel.classList.contains('hidden')) return false;
  panel.classList.add('hidden');
  const target = returnFocus?.isConnected ? returnFocus : document.getElementById('assistant-btn');
  target?.focus({ preventScroll: true });
  returnFocus = null;
  return true;
}

/**
 * Open the panel and hand Termate the context. It shows up in the terminal as a banner; the
 * user decides whether to insert it into the prompt.
 * @param {import('../app/termateContext.js').TermateContext} context
 * @param {EventTarget | null} [opener]
 */
export function openAssistant(context, opener) {
  if (!assistantEnabled()) return;
  mount();
  returnFocus = opener instanceof HTMLElement ? opener : null;
  panel?.classList.remove('hidden');
  pending = context;
  if (ready && attached) flush();
  else if (ready) openSession(false);
  const closeButton = /** @type {HTMLButtonElement | null} */ (
    panel?.querySelector('#termate-close')
  );
  closeButton?.focus({ preventScroll: true });
}
