package io.github.krrish1411.aerobackup;

import android.os.Bundle;
import android.view.View;
import android.view.ViewTreeObserver;
import androidx.core.view.ViewCompat;
import androidx.core.view.WindowInsetsCompat;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    private int lastImeCssHeight = -1;
    private ViewTreeObserver.OnGlobalLayoutListener imeLayoutListener;

    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(AeroCorePlugin.class);
        registerPlugin(AndroidDataPlugin.class);
        registerPlugin(ShizukuBridgePlugin.class);
        registerPlugin(UsbLinkPlugin.class);
        registerPlugin(SystemRestorePlugin.class);
        registerPlugin(DeviceUtilitiesPlugin.class);
        registerPlugin(BiometricVaultPlugin.class);
        // Capacitor 8 SystemBars attaches its inset listener to decorView.
        // Never overwrite decorView's OnApplyWindowInsetsListener or call setPadding.
        super.onCreate(savedInstanceState);

        final View decorView = getWindow().getDecorView();
        imeLayoutListener = () -> {
            WindowInsetsCompat rootInsets = ViewCompat.getRootWindowInsets(decorView);
            if (rootInsets == null) return;
            int imePx = rootInsets.getInsets(WindowInsetsCompat.Type.ime()).bottom;
            float density = getResources().getDisplayMetrics().density;
            int cssHeight = density > 0f ? Math.round(imePx / density) : 0;
            if (cssHeight != lastImeCssHeight) {
                lastImeCssHeight = cssHeight;
                if (bridge != null && bridge.getWebView() != null) {
                    final String js =
                        "window.dispatchEvent(new CustomEvent('aeroKeyboardHeight',{detail:{height:"
                            + cssHeight
                            + "}}));";
                    bridge.getWebView().post(() -> bridge.getWebView().evaluateJavascript(js, null));
                }
            }
        };
        decorView.getViewTreeObserver().addOnGlobalLayoutListener(imeLayoutListener);
    }

    @Override
    public void onDestroy() {
        if (imeLayoutListener != null) {
            getWindow().getDecorView().getViewTreeObserver().removeOnGlobalLayoutListener(imeLayoutListener);
            imeLayoutListener = null;
        }
        super.onDestroy();
    }
}
