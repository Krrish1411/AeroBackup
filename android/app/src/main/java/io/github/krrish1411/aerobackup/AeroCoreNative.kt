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

    init {
        isLoaded = try {
            System.loadLibrary("aerobackup_core")
            true
        } catch (err: UnsatisfiedLinkError) {
            Log.w(TAG, "libaerobackup_core.so unavailable in this environment: ${err.message}")
            false
        }
    }

    // Note: live mid-job JNI progress callbacks are scheduled as a Phase 18 follow-up
    // once Backup Wizard consumes granular byte-level ticks; final completion/cancel/error
    // events are emitted by AeroCorePlugin.emitFinalProgress.

    @JvmStatic
    external fun nativeEngineVersion(): String

    @JvmStatic
    external fun nativeCreateArchive(
        jobId: String,
        entriesJson: String,
        outputPath: String,
        optionsJson: String
    ): String

    @JvmStatic
    external fun nativeInspectArchive(archivePath: String): String

    @JvmStatic
    external fun nativeVerifyArchive(jobId: String, archivePath: String): String

    @JvmStatic
    external fun nativeExtractEntries(
        jobId: String,
        archivePath: String,
        selectedJson: String,
        destDir: String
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
