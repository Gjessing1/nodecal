package io.gjessing.nodecal;

import android.app.Activity;
import android.content.pm.PackageInfo;
import android.graphics.Color;
import android.os.Build;
import android.view.Window;
import android.view.WindowManager;
import androidx.core.view.WindowCompat;
import androidx.webkit.WebViewCompat;

final class NodecalSystemBars {
    private NodecalSystemBars() {}

    @SuppressWarnings("deprecation")
    static void enableEdgeToEdge(Activity activity) {
        // Android 15 already enforces edge-to-edge. On earlier Android versions
        // Capacitor can pass the safe area to the page only with WebView 140+.
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O ||
            Build.VERSION.SDK_INT >= Build.VERSION_CODES.VANILLA_ICE_CREAM ||
            !supportsWebViewInsets(activity)) return;

        Window window = activity.getWindow();
        WindowCompat.setDecorFitsSystemWindows(window, false);
        window.setStatusBarColor(Color.TRANSPARENT);
        window.setNavigationBarColor(Color.TRANSPARENT);
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
            WindowManager.LayoutParams attributes = window.getAttributes();
            attributes.layoutInDisplayCutoutMode = WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_SHORT_EDGES;
            window.setAttributes(attributes);
            window.setNavigationBarDividerColor(Color.TRANSPARENT);
        }
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            window.setNavigationBarContrastEnforced(false);
        }
    }

    private static boolean supportsWebViewInsets(Activity activity) {
        PackageInfo webView = WebViewCompat.getCurrentWebViewPackage(activity);
        if (webView == null || webView.versionName == null) return false;
        try {
            return Integer.parseInt(webView.versionName.split("\\.", 2)[0]) >= 140;
        } catch (NumberFormatException ignored) {
            return false;
        }
    }
}
