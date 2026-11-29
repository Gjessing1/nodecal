import { showSnackbar } from '../components/snackbar.js';
import { describeUpdate } from './app-updater.js';
import { nativeAppUpdater } from './nativeAndroid.js';

let following = false;

/**
 * At startup, offer a newer Android shell as a snackbar whose Update installs it in
 * place. Settings → System shows the same update with its progress. Quiet in a
 * browser, when the shell is current, and when the check fails.
 */
export function offerNativeAppUpdate() {
  const updater = nativeAppUpdater();
  if (!updater) return;
  updater
    .check(false)
    .then(function announce() {
      const state = updater.getState();
      if (state.phase !== 'available') return;
      offerUpdate(updater, `Nodecal Android ${state.release.versionName} is available`);
    })
    .catch(function stayQuiet() {
      /* A failed check waits for the next start. */
    });
}

function offerUpdate(updater, message) {
  showSnackbar(message, {
    actionLabel: 'Update',
    duration: 15000,
    onAction: function install() {
      followUpdate(updater);
      updater.install();
    },
  });
}

// The snackbar is the only place this update shows outside Settings, so the steps that
// need the user (permission, a failure) come back as snackbars too.
function followUpdate(updater) {
  if (following) return;
  following = true;
  updater.subscribe(function follow(state) {
    if (state.phase === 'needsPermission') {
      showSnackbar(describeUpdate(state, 'Nodecal'), {
        actionLabel: 'Allow',
        duration: 15000,
        onAction: function allow() {
          updater.openInstallSettings();
        },
      });
    } else if (state.phase === 'available') {
      offerUpdate(updater, `Nodecal Android ${state.release.versionName} is ready to install`);
    } else if (state.phase === 'failed') {
      showSnackbar(describeUpdate(state, 'Nodecal'), { duration: 10000 });
    } else if (state.phase === 'downloading' && state.percent === 0) {
      showSnackbar(describeUpdate(state, 'Nodecal'));
    }
  });
}
