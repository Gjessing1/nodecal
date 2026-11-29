import {
  configureNativeServer,
  getNativeAppInfo,
  isNativeAndroid,
  nativeAppUpdater,
} from '../../app/nativeAndroid.js';
import { describeUpdate, isBusy } from '../../app/app-updater.js';
import { button, field, groupLabel, help } from './fields.js';

/**
 * System: which build this device is running, the Android shell's server URL
 * and update check, and signing out.
 * @param {HTMLElement} pane
 * @param {Record<string, any>} draft
 */
export function renderSystemSection(pane, draft) {
  const about = help('Loading build information…');
  pane.appendChild(field('Version', about));
  fetch('/api/health')
    .then((res) => res.json())
    .then((h) => {
      about.textContent = `Nodecal ${h.version || ''} · build ${h.build || 'unknown'}`.replace(
        '  ',
        ' ',
      );
    })
    .catch(() => {
      about.textContent = 'Offline — build information unavailable.';
    });

  if (isNativeAndroid()) {
    pane.appendChild(groupLabel('Android app'));
    pane.appendChild(buildNativeApp());
  }

  if (draft.authEnabled) {
    pane.appendChild(groupLabel('Account'));
    const logout = button('Log out', 'ghost', async () => {
      await fetch('/api/logout', { method: 'POST' });
      window.location.reload();
    });
    logout.classList.add('text-danger');
    pane.appendChild(field('', logout));
  }
}

function buildNativeApp() {
  const wrap = document.createElement('div');
  wrap.className = 'modal-field';

  const label = document.createElement('label');
  label.textContent = 'Nodecal server URL';

  const input = document.createElement('input');
  input.type = 'url';
  input.inputMode = 'url';
  input.setAttribute('autocomplete', 'url');
  input.placeholder = 'https://calendar.example.com';

  const status = help('Loading Android app information…');
  const updates = renderUpdateControls();

  const apply = button('Apply', 'ghost', async (el) => {
    el.disabled = true;
    status.textContent = 'Saving server URL…';
    try {
      await configureNativeServer(input.value);
      status.textContent = 'Restarting with the new server…';
    } catch (error) {
      status.textContent = error.message;
      el.disabled = false;
    }
  });

  const serverRow = document.createElement('div');
  serverRow.className = 'flex gap-sm';
  input.classList.add('min-w-0', 'flex-1');
  serverRow.append(input, apply);

  wrap.append(label, serverRow, status, updates);
  loadNativeInfo(input, status);
  return wrap;
}

/**
 * "Check for updates" and the in-app install: Update downloads, verifies and installs
 * the newer APK in place, and Android only asks to confirm.
 */
function renderUpdateControls() {
  const updater = nativeAppUpdater();
  const box = document.createElement('div');
  if (!updater) return box;

  const message = help('');
  const progress = document.createElement('progress');
  progress.max = 100;
  progress.className = 'app-update-progress';
  const row = document.createElement('div');
  row.className = 'flex gap-sm';
  const check = button('Check for updates', 'ghost', function checkNow() {
    updater.check(true);
  });
  const install = button('Update', 'primary', function installNow() {
    updater.install();
  });
  const allow = button('Allow installing', 'primary', function allowInstalling() {
    updater.openInstallSettings();
  });
  row.append(check, install, allow);
  box.append(row, progress, message);

  function show(state) {
    message.textContent = describeUpdate(state, 'Nodecal');
    message.hidden = message.textContent === '';
    progress.hidden = state.phase !== 'downloading';
    if (state.phase === 'downloading') progress.value = state.percent;
    check.disabled = isBusy(state);
    install.hidden = state.phase !== 'available' && state.phase !== 'failed';
    allow.hidden = state.phase !== 'needsPermission';
  }
  show(updater.getState());
  const unsubscribe = updater.subscribe(function onUpdate(state) {
    // The settings pane is rebuilt on every open; a detached box stops listening.
    if (!box.isConnected) {
      unsubscribe();
      return;
    }
    show(state);
  });
  // Opening Settings is the moment to look, so the check answers either way.
  updater.check(true);
  return box;
}

async function loadNativeInfo(input, status) {
  try {
    const info = await getNativeAppInfo();
    if (!info) return;
    input.value = info.serverUrl;
    status.textContent = `Installed app ${info.versionName} (${info.versionCode})`;
  } catch (error) {
    status.textContent = error.message;
  }
}
