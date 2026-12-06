package io.gjessing.nodecal;

import android.content.pm.ApplicationInfo;
import android.content.res.Configuration;
import android.os.Bundle;
import android.text.InputType;
import android.util.Log;
import android.content.Intent;
import android.webkit.CookieManager;
import android.view.ViewGroup;
import android.widget.EditText;
import android.widget.LinearLayout;
import android.widget.TextView;
import androidx.appcompat.app.AlertDialog;
import androidx.webkit.WebSettingsCompat;
import androidx.webkit.WebViewFeature;
import com.getcapacitor.BridgeActivity;
import com.getcapacitor.CapConfig;

public class MainActivity extends BridgeActivity {
    private static final String TAG = "Nodecal";
    // Constructed with the field, not in onCreate: BridgeActivity.load() calls
    // onNewIntent() from inside super.onCreate(), which is earlier than any
    // assignment made after it.
    private final NodecalDeepLink deepLink = new NodecalDeepLink(this);
    private boolean connectionDialogVisible;
    private boolean setupDialogVisible;
    // The night mode the web app was last told about. UI_MODE_NIGHT_UNDEFINED
    // until onCreate reads the real one, so the first change always reports.
    private int reportedNightMode = Configuration.UI_MODE_NIGHT_UNDEFINED;

    @Override
    public void onCreate(Bundle savedInstanceState) {
        String serverUrl = NodecalPreferences.getServerUrl(this);
        boolean debug = (getApplicationInfo().flags & ApplicationInfo.FLAG_DEBUGGABLE) != 0;
        CapConfig.Builder configBuilder = new CapConfig.Builder(this)
            .setAppendedUserAgentString("NodecalAndroid/1")
            .setLoggingEnabled(debug)
            .setWebContentsDebuggingEnabled(debug)
            .setResolveServiceWorkerRequests(false)
            .setInitialFocus(true);
        if (serverUrl != null) configBuilder.setServerUrl(serverUrl);
        config = configBuilder.create();
        registerPlugin(NodecalNativePlugin.class);
        super.onCreate(savedInstanceState);
        NodecalSystemBars.enableEdgeToEdge(this);
        enableWebAuthentication();
        allowFramedLogins();
        getOnBackPressedDispatcher().addCallback(this, new NodecalBackNavigation(this));
        if (bridge != null && serverUrl != null) {
            bridge.setWebViewClient(new NodecalWebViewClient(bridge, this));
        } else if (bridge != null) {
            bridge.getWebView().post(() -> showServerSetup(false));
        }
        reportedNightMode = getResources().getConfiguration().uiMode & Configuration.UI_MODE_NIGHT_MASK;
        deepLink.accept(getIntent());
    }

    /**
     * The manifest lists uiMode in configChanges, so a day/night switch keeps
     * this activity — and its WebView, and everything the user had open — alive.
     * Nothing then re-evaluates the WebView's prefers-color-scheme, so the web
     * app is told directly instead.
     */
    @Override
    public void onConfigurationChanged(Configuration newConfig) {
        super.onConfigurationChanged(newConfig);
        int nightMode = newConfig.uiMode & Configuration.UI_MODE_NIGHT_MASK;
        if (nightMode == reportedNightMode) return;
        reportedNightMode = nightMode;
        NodecalNativePlugin.notifySystemTheme(bridge, nightMode == Configuration.UI_MODE_NIGHT_YES);
    }

    /** singleTask: a notification tapped while the app is alive lands here. */
    @Override
    public void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);
        deepLink.accept(intent);
    }

    /** The WebView finished a page load. */
    void onPageReady() {
        deepLink.onPageReady();
    }

    @Override
    public void onStart() {
        super.onStart();
        LauncherIconManager.onAppVisible(this);
        // Cheapest moment to re-arm: the calendar the user is looking at is the
        // one the alarms should match.
        ReminderScheduler.refreshAsync(this);
        // The user is looking at the calendar, so reminders that already fired
        // have been seen. Without this they sit in the shade keeping the
        // launcher's badge lit long after they stopped meaning anything; only
        // the one that was tapped ever cleared itself. Armed alarms, snoozes
        // included, are untouched.
        ReminderShade.cancelAllIfEnabled(this);
    }

    @Override
    public void onStop() {
        super.onStop();
        // A configuration change is not the user leaving, and the activity is about
        // to come straight back, so it is not a safe moment to switch aliases.
        if (!isChangingConfigurations()) LauncherIconManager.onAppHidden(this);
        // Reminder actions authenticate with the WebView's cookies from a
        // background process, which reads them off disk — so make sure they are
        // on disk before the app stops.
        CookieManager.getInstance().flush();
    }

    /**
     * The Assistant frames Termate from its own origin, and its login cookie counts as
     * third-party there. WebView blocks those by default, which would leave the frame
     * stuck on Termate's login form.
     */
    private void allowFramedLogins() {
        if (bridge == null) return;
        CookieManager.getInstance().setAcceptThirdPartyCookies(bridge.getWebView(), true);
    }

    /**
     * Android WebView keeps WebAuthn disabled until the host explicitly enables it.
     *
     * Browser mode, not app mode. App mode hands the ceremony to Credential Manager as
     * the app itself, so the passkey provider signs for the app's
     * `android:apk-key-hash:` origin and vets the caller through Digital Asset Links on
     * the relying-party domain. Pocket ID accepts only its own HTTPS origin, so that
     * assertion can never verify there — and without asset links Bitwarden refuses it
     * outright ("Passkeys not supported for this app"). Browser mode has WebView build
     * the client data for the page it is showing, the origin a relying party checks in
     * any browser, and pass that origin to Credential Manager, which is what
     * CREDENTIAL_MANAGER_SET_ORIGIN in the manifest permits.
     *
     * A provider accepts a set origin only from a caller it trusts: Bitwarden offers
     * "Trust" on the first request and remembers the package and signing certificate.
     * NodecalNavigation confines the WebView to the Nodecal server and its SSO chain, so the only
     * origins the app ever speaks for are the ones it is built to load.
     */
    private void enableWebAuthentication() {
        if (bridge == null) return;
        if (!WebViewFeature.isFeatureSupported(WebViewFeature.WEB_AUTHENTICATION)) {
            Log.w(TAG, "Android System WebView does not support WebAuthn");
            return;
        }
        WebSettingsCompat.setWebAuthenticationSupport(
            bridge.getWebView().getSettings(),
            WebSettingsCompat.WEB_AUTHENTICATION_SUPPORT_FOR_BROWSER
        );
        Log.i(
            TAG,
            "WebAuthn support level: " +
            WebSettingsCompat.getWebAuthenticationSupport(bridge.getWebView().getSettings())
        );
    }

    void showConnectionError() {
        if (connectionDialogVisible || isFinishing()) return;
        connectionDialogVisible = true;
        runOnUiThread(() -> new AlertDialog.Builder(this)
            .setTitle(R.string.server_unavailable_title)
            .setMessage(getString(R.string.server_unavailable_message, NodecalPreferences.getServerUrl(this)))
            .setPositiveButton(R.string.retry, (dialog, which) -> {
                connectionDialogVisible = false;
                bridge.getWebView().reload();
            })
            .setNegativeButton(R.string.change_server, (dialog, which) -> {
                connectionDialogVisible = false;
                showServerSetup(true);
            })
            .setOnCancelListener(dialog -> connectionDialogVisible = false)
            .show());
    }

    private void showServerSetup(boolean cancelable) {
        if (setupDialogVisible || isFinishing()) return;
        setupDialogVisible = true;

        int padding = dp(8);
        LinearLayout fields = new LinearLayout(this);
        fields.setOrientation(LinearLayout.VERTICAL);
        fields.setPadding(padding, 0, padding, 0);

        EditText input = new EditText(this);
        input.setHint("https://calendar.example.com");
        input.setSingleLine(true);
        input.setInputType(InputType.TYPE_CLASS_TEXT | InputType.TYPE_TEXT_VARIATION_URI);
        String current = NodecalPreferences.getServerUrl(this);
        input.setText(current == null ? "https://" : current);
        input.setSelection(input.length());
        fields.addView(input, new LinearLayout.LayoutParams(
            ViewGroup.LayoutParams.MATCH_PARENT,
            ViewGroup.LayoutParams.WRAP_CONTENT
        ));

        TextView error = new TextView(this);
        error.setTextColor(0xffb91c1c);
        fields.addView(error, new LinearLayout.LayoutParams(
            ViewGroup.LayoutParams.MATCH_PARENT,
            ViewGroup.LayoutParams.WRAP_CONTENT
        ));

        AlertDialog dialog = new AlertDialog.Builder(this)
            .setTitle(R.string.server_setup_title)
            .setMessage(R.string.server_setup_help)
            .setView(fields)
            .setPositiveButton(R.string.connect, null)
            .setCancelable(cancelable)
            .create();
        dialog.setOnCancelListener(value -> setupDialogVisible = false);
        dialog.setOnDismissListener(value -> setupDialogVisible = false);
        dialog.setOnShowListener(value -> dialog.getButton(AlertDialog.BUTTON_POSITIVE).setOnClickListener(button -> {
            String normalized = NodecalPreferences.normalizeServerUrl(input.getText().toString());
            if (normalized == null) {
                error.setText(R.string.server_url_error);
                return;
            }
            NodecalPreferences.setServerUrl(this, normalized);
            dialog.dismiss();
            recreate();
        }));
        dialog.show();
    }

    private int dp(int value) {
        return Math.round(value * getResources().getDisplayMetrics().density);
    }
}
