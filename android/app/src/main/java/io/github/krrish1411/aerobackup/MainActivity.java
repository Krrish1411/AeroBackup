package io.github.krrish1411.aerobackup;

import android.os.Bundle;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(AeroCorePlugin.class);
        registerPlugin(AndroidDataPlugin.class);
        registerPlugin(ShizukuBridgePlugin.class);
        registerPlugin(UsbLinkPlugin.class);
        registerPlugin(SystemRestorePlugin.class);
        // Capacitor 8 SystemBars handles edge-to-edge IME insets natively via CSS.
        // Do NOT attach a manual ViewCompat inset listener to android.R.id.content.
        super.onCreate(savedInstanceState);
    }
}
