package io.github.krrish1411.aerobackup;

import android.os.Bundle;
import androidx.core.view.ViewCompat;
import androidx.core.view.WindowInsetsCompat;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    private int lastImeCssHeight = -1;

    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(AeroCorePlugin.class);
        registerPlugin(AndroidDataPlugin.class);
        registerPlugin(ShizukuBridgePlugin.class);
        registerPlugin(UsbLinkPlugin.class);
        registerPlugin(SystemRestorePlugin.class);
        registerPlugin(DeviceUtilitiesPlugin.class);
        // Capacitor 8 SystemBars handles edge-to-edge insets natively via CSS.
        // Do NOT call setPadding on android.R.id.content; only read IME height.
        super.onCreate(savedInstanceState);

        ViewCompat.setOnApplyWindowInsetsListener(getWindow().getDecorView(), (view, insets) -> {
            int imePx = insets.getInsets(WindowInsetsCompat.Type.ime()).bottom;
            float density = getResources().getDisplayMetrics().density;
            int cssHeight = density > 0f ? Math.round(imePx / density) : 0;
            if (cssHeight != lastImeCssHeight) {
                lastImeCssHeight = cssHeight;
                if (bridge != null && bridge.getWebView() != null) {
                    final String js = "window.dispatchEvent(new CustomEvent('aeroKeyboardHeight',{detail:{height:"
                        + cssHeight + "}}));";
                    bridge.getWebView().post(() -> bridge.getWebView().evaluateJavascript(js, null));
                }
            }
            return insets;
        });
    }
}
