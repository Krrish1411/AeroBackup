# Known Gotchas & Prevention Rules

1. **Capacitor 8 Double Keyboard Blank Slab:** NEVER add a manual `ViewCompat.setOnApplyWindowInsetsListener` to `android.R.id.content` in `MainActivity.java`. Capacitor 8's built-in `SystemBars` plugin applies `imeInsets.bottom` automatically; a second listener doubles it (~350px blank slab crushing modals).
2. **Android Custom Extension File Picker Bug:** `<input type="file" accept=".aerobackup">` greys out `.aerobackup` files in Android WebView because Android's MIME resolver doesn't know `.aerobackup`. Always use `accept="*/*"` on Android and validate `ABK1` magic bytes + extension in code.
3. **WebView Memory OOM Crash:** NEVER pass file bytes or base64 strings across the Capacitor JS bridge. Pass ONLY file paths/URIs and lightweight JSON progress snapshots (`<= 1 KB`).
4. **OEM Background Kill on Screen Off:** Android kills WebView work when screen locks. Always run archive creation, verification, extraction, and large scans inside `AeroBackupService` (`ForegroundService` with `foregroundServiceType="dataSync"`).
5. **R8 Stripping Capacitor Plugins, JNI & Shizuku:** Keep `@CapacitorPlugin`, `@PluginMethod`, all `*Plugin` classes, `AeroCoreNative` JNI methods, and `rikka.shizuku.**` in `proguard-rules.pro`, plus drawables in `res/raw/keep.xml`.
6. **libjxl Cross-Compile Time in CI:** Gate `jxl-lossless` behind a Cargo feature flag so host `cargo test` in `ci.yml` stays fast, and cache `libjxl` Android NDK artifacts in `android-release.yml`.
7. **SVG Chart Squishing on 360px Phones:** NEVER use `preserveAspectRatio="none"` on `<svg>` containing `<text>` or `<circle>`. Measure container width with `useContainerWidth` (`ResizeObserver`, min 260px) and compute exact pixel `viewBox`.
8. **Static Import Defeating `React.lazy()`:** One accidental static import of a lazy route/modal pulls it straight into the main boot chunk. Always verify with `grep` and inspect `dist/assets/`.
9. **UsbLink LAN Exposure Risk:** `UsbLinkPlugin.kt` must bind strictly to `InetAddress.getByName("127.0.0.1")` with a per-session 6-digit PIN—never `0.0.0.0`.
