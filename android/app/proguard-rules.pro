# AeroBackup R8 / ProGuard keep rules

# Capacitor framework & annotations
-keep class com.getcapacitor.** { *; }
-keep @com.getcapacitor.annotation.CapacitorPlugin class * { *; }
-keepclassmembers class * {
    @com.getcapacitor.PluginMethod public *;
}

# AeroBackup custom Capacitor plugins
-keep class io.github.krrish1411.aerobackup.**Plugin { *; }

# Rust JNI native entry points (MUST keep exact names & signatures)
-keep class io.github.krrish1411.aerobackup.AeroCoreNative {
    native <methods>;
    public static *;
}

# Shizuku AIDL / provider stubs
-keep class rikka.shizuku.** { *; }
-keep class moe.shizuku.** { *; }
-dontwarn rikka.shizuku.**
-dontwarn moe.shizuku.**

# AndroidX Biometric hardware prompt
-keep class androidx.biometric.** { *; }
-dontwarn androidx.biometric.**
