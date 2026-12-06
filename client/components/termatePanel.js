import { state } from '../app/state.js';
import { isNativeAndroid } from '../app/nativeAndroid.js';
import { icon } from './icons.js';

// "Ask Claude": Termate (Claude Code in a browser terminal, on its own origin) in a side panel.
// Nodecal only frames it and speaks Termate's postMessage API; terminal bytes and Termate's login
// never pass through Nodecal. The frame stays alive when the panel closes, so the session does too.

const PROTOCOL = 1;
const PROFILE = 'claude';
const SESSION_KEY = 'nodecal-termate-session';

/** @type {HTMLElement | null} */
let panel = null;
/** @type {HTMLIFrameElement | null} */
let frame = null;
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
export function termateEnabled() {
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
  post({ type: 'context', context: pending });
  pending = null;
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
  panel.setAttribute('aria-label', 'Claude');
  panel.innerHTML = `
    <div class="termate-head">
      <span class="termate-title">Claude</span>
      <button type="button" class="btn btn-ghost text-sm" id="termate-new">New session</button>
      <button type="button" class="sheet-close" id="termate-close" aria-label="Close Claude">${icon('close')}</button>
    </div>`;
  frame = document.createElement('iframe');
  frame.className = 'termate-frame';
  frame.title = 'Claude Code terminal';
  // Claude Code's /copy reaches the clipboard through the terminal (OSC 52).
  frame.allow = 'clipboard-read; clipboard-write';
  frame.src = `${url}/embed`;
  panel.appendChild(frame);

  panel.querySelector('#termate-close')?.addEventListener('click', hidePanel);
  panel.querySelector('#termate-new')?.addEventListener('click', function newSession() {
    localStorage.removeItem(SESSION_KEY);
    if (ready) openSession(true);
  });
  window.addEventListener('message', receive);
  (document.getElementById('app') || document.body).appendChild(panel);
}

function hidePanel() {
  panel?.classList.add('hidden');
}

/**
 * Open the panel and hand Termate the context. It shows up in the terminal as a banner; the
 * user decides whether to insert it into the prompt.
 * @param {import('../app/termateContext.js').TermateContext} context
 */
export function askClaude(context) {
  mount();
  panel?.classList.remove('hidden');
  pending = context;
  if (ready && attached) flush();
  else if (ready) openSession(false);
  frame?.focus();
}
