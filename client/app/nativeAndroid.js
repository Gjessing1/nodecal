import { AppUpdater, parseRelease } from './app-updater.js';

/** @returns {any | null} */
function nativePlugin() {
  return globalThis.Capacitor?.Plugins?.NodecalNative ?? null;
}

export function isNativeAndroid() {
  return nativePlugin() !== null;
}

export async function getNativeAppInfo() {
  const plugin = nativePlugin();
  if (!plugin) return null;
  return plugin.getInfo();
}

export async function configureNativeServer(serverUrl) {
  const plugin = nativePlugin();
  if (!plugin) throw new Error('Android bridge is unavailable');
  return plugin.configureServer({ serverUrl });
}

export async function openNativeExternal(url) {
  const plugin = nativePlugin();
  if (!plugin) {
    window.open(url, '_blank', 'noopener');
    return;
  }
  await plugin.openExternal({ url });
}

export async function setNativeSystemBarStyle(darkBackground) {
  const systemBars = globalThis.Capacitor?.Plugins?.SystemBars;
  if (!systemBars) return;

  try {
    // Capacitor names styles after the icon color, not the background color.
    await systemBars.setStyle({ style: darkBackground ? 'DARK' : 'LIGHT' });
  } catch {
    // Theme changes should never interrupt the web UI on an older native shell.
  }
}

/**
 * Android WebView answers `prefers-color-scheme` with whatever the app theme was
 * when the process started. The activity handles `uiMode` config changes itself
 * (so a day/night switch does not tear down the WebView), which means the media
 * query keeps its stale answer until the app is force-closed. Native reports the
 * live setting instead.
 *
 * @returns {Promise<boolean | null>} true when the system is dark, null when
 *   this shell is too old to answer and the media query should be trusted.
 */
export async function getNativeSystemTheme() {
  const plugin = nativePlugin();
  if (typeof plugin?.getSystemTheme !== 'function') return null;
  try {
    const result = await plugin.getSystemTheme();
    return typeof result?.dark === 'boolean' ? result.dark : null;
  } catch {
    return null;
  }
}

/**
 * Subscribe to the system switching between day and night while the app runs.
 * Silently does nothing on a shell that never emits the event.
 * @param {(dark: boolean) => void} onChange
 */
export function onNativeSystemTheme(onChange) {
  const plugin = nativePlugin();
  if (typeof plugin?.addListener !== 'function') return;
  plugin.addListener('systemThemeChanged', (event) => {
    if (typeof event?.dark === 'boolean') onChange(event.dark);
  });
}

// ── Reminders ─────────────────────────────────────────────
//
// Android WebView implements neither the Notification nor the Push API, so the
// PWA's reminder paths are dead in the app. The native shell arms local alarms
// against the schedule the server publishes at /api/reminders/upcoming instead.

/**
 * How a reminder is delivered on this device. Everything below `scheduled` is
 * absent on an APK older than 0.1.8, which is how the settings UI decides
 * whether to offer the options at all.
 * @typedef {object} NativeReminderStatus
 * @property {boolean} enabled
 * @property {boolean} permissionGranted
 * @property {number} scheduled
 * @property {boolean} [fullScreenAllowed] - Android 14+ grants this separately.
 * @property {boolean} [exactAlarmsAllowed]
 * @property {'fullscreen'|'banner'|'silent'} [eventStyle]
 * @property {'fullscreen'|'banner'|'silent'} [taskStyle]
 * @property {number} [snoozeMinutes]
 * @property {boolean} [showBadge]
 * @property {boolean} [clearOnOpen]
 * @property {boolean} [keepUntilDismissed]
 * @property {boolean} [alarmMode]
 */

/** @returns {Promise<NativeReminderStatus | null>} */
export async function getNativeReminderStatus() {
  const plugin = nativePlugin();
  if (typeof plugin?.getReminderStatus !== 'function') return null;
  return plugin.getReminderStatus();
}

/**
 * Change one or more delivery options. Native applies them immediately — there
 * is no Save step — and answers with the full status back.
 * @param {Partial<NativeReminderStatus>} patch
 * @returns {Promise<NativeReminderStatus>}
 */
export async function setNativeReminderSettings(patch) {
  const plugin = nativePlugin();
  if (typeof plugin?.setReminderSettings !== 'function') {
    throw new Error('This app version has no reminder options — update the APK');
  }
  return plugin.setReminderSettings(patch);
}

/** Android's own notification screen, which owns sound and vibration. */
export async function openNativeNotificationSettings() {
  const plugin = nativePlugin();
  if (typeof plugin?.openNotificationSettings !== 'function') {
    throw new Error('This app version cannot open notification settings — update the APK');
  }
  await plugin.openNotificationSettings();
}

/** Android 14+ only: the grant screen for full-screen alerts. */
export async function requestNativeFullScreenPermission() {
  const plugin = nativePlugin();
  if (typeof plugin?.requestFullScreenPermission !== 'function') {
    throw new Error('This app version cannot show full-screen alerts — update the APK');
  }
  await plugin.requestFullScreenPermission();
}

/** @param {boolean} enabled */
export async function setNativeRemindersEnabled(enabled) {
  const plugin = nativePlugin();
  if (typeof plugin?.setRemindersEnabled !== 'function') {
    throw new Error('This app version cannot schedule reminders — update the APK');
  }
  return plugin.setRemindersEnabled({ enabled });
}

export async function sendNativeTestNotification() {
  const plugin = nativePlugin();
  if (typeof plugin?.testReminderNotification !== 'function') {
    throw new Error('This app version cannot show notifications — update the APK');
  }
  await plugin.testReminderNotification();
}

/** @type {AppUpdater | null | undefined} */
let updater;

/**
 * The in-app update for the native shell, or null off Android. One per page. An APK
 * that predates the installer has no installUpdate, so Update hands the APK to the
 * system browser as before.
 * @returns {AppUpdater | null}
 */
export function nativeAppUpdater() {
  if (updater !== undefined) return updater;
  const plugin = nativePlugin();
  if (!plugin) {
    updater = null;
    return updater;
  }
  updater = new AppUpdater({
    shell: plugin,
    installedVersionCode: async function installedVersionCode() {
      const info = await plugin.getInfo();
      return info.versionCode;
    },
    fetchRelease: fetchPublishedRelease,
    legacyDownload: function legacyDownload(release) {
      return plugin.openExternal({ url: release.apkUrl });
    },
  });
  return updater;
}

async function fetchPublishedRelease() {
  const response = await fetch('/api/app/version', { cache: 'no-store' });
  if (response.status === 404) return null;
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  return parseRelease(await response.json(), window.location.origin);
}
