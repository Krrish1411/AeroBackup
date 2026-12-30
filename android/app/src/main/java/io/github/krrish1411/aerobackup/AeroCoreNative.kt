package io.github.krrish1411.aerobackup

import android.util.Log

/**
 * JNI declarations binding to `libaerobackup_core.so` (`core/aerobackup-core/src/jni_bridge.rs`).
 * Method names and parameter lists MUST stay in exact lockstep with Rust `#[no_mangle]` exports.
 */
object AeroCoreNative {
    private const val TAG = "AeroCoreNative"

    @Volatile
    var isLoaded: Boolean = false
        private set

    @Volatile
    var loadError: String? = null
        private set

    init {
        try {
            System.loadLibrary("c++_shared")
        } catch (_: UnsatisfiedLinkError) {
            // Static STL fallback when built without vendored C++ libs.
        }
        isLoaded = try {
            System.loadLibrary("aerobackup_core")
            loadError = null
            true
        } catch (err: UnsatisfiedLinkError) {
            loadError = "${err.message ?: "UnsatisfiedLinkError"} (ABIs: ${android.os.Build.SUPPORTED_ABIS.joinToString()})"
            Log.w(TAG, "libaerobackup_core.so failed to load: $loadError")
            false
        }
    }

    @JvmStatic
    external fun nativeEngineVersion(): String

    @JvmStatic
    external fun nativeGetJobProgress(jobId: String): String

    @JvmStatic
    external fun nativeCreateArchive(
        jobId: String,
        entriesJson: String,
        outputPath: String,
        optionsJson: String
    ): String

    @JvmStatic
    external fun nativeInspectArchive(archivePath: String, passphrase: String): String

    @JvmStatic
    external fun nativeVerifyArchive(
        jobId: String,
        archivePath: String,
        passphrase: String
    ): String

    @JvmStatic
    external fun nativeExtractEntries(
        jobId: String,
        archivePath: String,
        selectedJson: String,
        destDir: String,
        passphrase: String
    ): String

    @JvmStatic
    external fun nativeScanStorage(jobId: String, rootsJson: String): String

    @JvmStatic
    external fun nativeFindDuplicates(
        jobId: String,
        rootsJson: String,
        minBytes: Long
    ): String

    @JvmStatic
    external fun nativeCancelJob(jobId: String): String
}
