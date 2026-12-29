package io.github.krrish1411.aerobackup

import com.getcapacitor.JSArray
import com.getcapacitor.JSObject
import com.getcapacitor.Plugin
import com.getcapacitor.PluginCall
import com.getcapacitor.PluginMethod
import com.getcapacitor.annotation.CapacitorPlugin
import org.json.JSONObject
import java.io.File
import java.util.concurrent.Executors

/**
 * Capacitor plugin bridging React UI to `AeroCoreNative` (Rust engine).
 * Strictly passes file paths and compact JSON events (<= 1 KB), never raw file bytes.
 */
@CapacitorPlugin(name = "AeroCore")
class AeroCorePlugin : Plugin() {

    private val ioExecutor = Executors.newCachedThreadPool()

    override fun handleOnDestroy() {
        ioExecutor.shutdownNow()
        super.handleOnDestroy()
    }

    private fun archiveDir(): File {
        val dir = File(DEFAULT_ARCHIVE_DIR)
        if (!dir.exists()) {
            dir.mkdirs()
        }
        return dir
    }

    private fun resolveNativeOrReject(call: PluginCall, rawJson: String) {
        try {
            val obj = JSONObject(rawJson)
            if (obj.optBoolean("ok", false)) {
                call.resolve(JSObject(rawJson))
            } else {
                val code = obj.optInt("code", -1)
                val message = obj.optString("error", "Native engine error")
                call.reject(message, code.toString())
            }
        } catch (err: Exception) {
            call.reject("Invalid JSON response from native engine: ${err.message}")
        }
    }

    private fun emitProgress(
        jobId: String,
        stage: String,
        currentItem: String,
        percent: Int,
        done: Boolean,
        error: String? = null
    ) {
        val payload = JSObject().apply {
            put("jobId", jobId)
            put("stage", stage)
            put("currentItem", currentItem)
            put("percent", percent.coerceIn(0, 100))
            put("done", done)
            if (!error.isNullOrBlank()) put("error", error)
        }
        notifyListeners("jobProgress", payload)
    }

    private fun emitFinalProgress(jobId: String, item: String, rawJson: String) {
        try {
            val obj = JSONObject(rawJson)
            if (obj.optBoolean("ok", false)) {
                emitProgress(jobId, "complete", item, 100, true)
            } else if (obj.optInt("code", -1) == -9) {
                emitProgress(jobId, "cancelled", item, 0, true)
            } else {
                emitProgress(jobId, "error", item, 0, true, obj.optString("error", "Native engine error"))
            }
        } catch (_: Exception) {
            emitProgress(jobId, "error", item, 0, true, "Invalid native response")
        }
    }

    private fun ensureLoaded(call: PluginCall): Boolean {
        if (!AeroCoreNative.isLoaded) {
            val detail = AeroCoreNative.loadError ?: "unknown native load error"
            call.reject("Native engine unavailable: $detail")
            return false
        }
        return true
    }

    @PluginMethod
    fun getEngineInfo(call: PluginCall) {
        if (!ensureLoaded(call)) return
        ioExecutor.execute {
            resolveNativeOrReject(call, AeroCoreNative.nativeEngineVersion())
        }
    }

    @PluginMethod
    fun listLocalArchives(call: PluginCall) {
        ioExecutor.execute {
            try {
                val files = archiveDir()
                    .listFiles { f -> f.isFile && f.name.endsWith(".aerobackup") }
                    ?.sortedByDescending { it.lastModified() }
                    ?: emptyList()
                val arr = JSArray()
                for (file in files) {
                    val item = JSObject().apply {
                        put("fileName", file.name)
                        put("filePath", file.absolutePath)
                        put("totalStoredBytes", file.length())
                        put("createdUnixMs", file.lastModified())
                    }
                    if (AeroCoreNative.isLoaded) {
                        try {
                            val obj = JSONObject(AeroCoreNative.nativeInspectArchive(file.absolutePath))
                            val data = if (obj.optBoolean("ok", false)) obj.optJSONObject("data") else null
                            if (data != null) {
                                item.put("archiveId", data.optString("archive_id", file.name))
                                item.put("totalOriginalBytes", data.optLong("total_original_bytes", file.length()))
                                item.put("entryCount", data.optLong("entry_count", 0L))
                                item.put("dedupSavedBytes", data.optLong("dedup_saved_bytes", 0L))
                                item.put("jxlSavedBytes", data.optLong("jxl_saved_bytes", 0L))
                                item.put("deviceModel", data.optString("device_model", "Android"))
                                item.put("tierUsed", data.optInt("tier_used", 1))
                                val created = data.optLong("created_unix_ms", 0L)
                                if (created > 0L) item.put("createdUnixMs", created)
                            }
                        } catch (_: Exception) {
                            // Keep safe filesystem fallback stats when footer inspect fails.
                        }
                    }
                    arr.put(item)
                }
                call.resolve(JSObject().put("archives", arr))
            } catch (err: Exception) {
                call.reject("Failed to list archives: ${err.message}")
            }
        }
    }

    @PluginMethod
    fun createArchive(call: PluginCall) {
        if (!ensureLoaded(call)) return
        val jobId = call.getString("jobId") ?: "backup-${System.currentTimeMillis()}"
        val entriesJson = call.getString("entriesJson") ?: "[]"
        val fileName = call.getString("outputFileName") ?: "AeroBackup-${System.currentTimeMillis()}.aerobackup"
        val optionsJson = call.getString("optionsJson") ?: "{}"
        val outputPath = File(archiveDir(), fileName).absolutePath

        emitProgress(jobId, "packing", fileName, 1, false)
        AeroBackupService.enqueueJob(context, jobId, "Creating AeroBackup archive") {
            val raw = AeroCoreProgressPoller.withPolling(
                context,
                jobId,
                "Creating AeroBackup archive",
                ::notifyListeners
            ) {
                AeroCoreNative.nativeCreateArchive(jobId, entriesJson, outputPath, optionsJson)
            }
            emitFinalProgress(jobId, fileName, raw)
            resolveNativeOrReject(call, raw)
        }
    }

    @PluginMethod
    fun inspectArchive(call: PluginCall) {
        if (!ensureLoaded(call)) return
        val path = call.getString("archivePath")
        if (path.isNullOrBlank()) {
            call.reject("archivePath is required")
            return
        }
        ioExecutor.execute {
            resolveNativeOrReject(call, AeroCoreNative.nativeInspectArchive(path))
        }
    }

    @PluginMethod
    fun verifyArchive(call: PluginCall) {
        if (!ensureLoaded(call)) return
        val jobId = call.getString("jobId") ?: "verify-${System.currentTimeMillis()}"
        val path = call.getString("archivePath")
        if (path.isNullOrBlank()) {
            call.reject("archivePath is required")
            return
        }
        emitProgress(jobId, "verifying", path, 1, false)
        AeroBackupService.enqueueJob(context, jobId, "Verifying archive integrity") {
            val raw = AeroCoreProgressPoller.withPolling(
                context,
                jobId,
                "Verifying archive integrity",
                ::notifyListeners
            ) {
                AeroCoreNative.nativeVerifyArchive(jobId, path)
            }
            emitFinalProgress(jobId, path, raw)
            resolveNativeOrReject(call, raw)
        }
    }

    @PluginMethod
    fun extractEntries(call: PluginCall) {
        if (!ensureLoaded(call)) return
        val jobId = call.getString("jobId") ?: "extract-${System.currentTimeMillis()}"
        val path = call.getString("archivePath")
        val selectedJson = call.getString("selectedJson") ?: "[]"
        val destDir = call.getString("destDir") ?: DEFAULT_RESTORE_DIR
        if (path.isNullOrBlank()) {
            call.reject("archivePath is required")
            return
        }
        emitProgress(jobId, "extracting", destDir, 1, false)
        AeroBackupService.enqueueJob(context, jobId, "Restoring files from archive") {
            val raw = AeroCoreProgressPoller.withPolling(
                context,
                jobId,
                "Restoring files from archive",
                ::notifyListeners
            ) {
                AeroCoreNative.nativeExtractEntries(jobId, path, selectedJson, destDir)
            }
            emitFinalProgress(jobId, destDir, raw)
            resolveNativeOrReject(call, raw)
        }
    }

    @PluginMethod
    fun scanStorage(call: PluginCall) {
        if (!ensureLoaded(call)) return
        val jobId = call.getString("jobId") ?: "scan-${System.currentTimeMillis()}"
        val rootsJson = call.getString("rootsJson") ?: """["/storage/emulated/0"]"""
        AeroBackupService.enqueueJob(context, jobId, "Analyzing device storage") {
            resolveNativeOrReject(call, AeroCoreNative.nativeScanStorage(jobId, rootsJson))
        }
    }

    @PluginMethod
    fun findDuplicates(call: PluginCall) {
        if (!ensureLoaded(call)) return
        val jobId = call.getString("jobId") ?: "dups-${System.currentTimeMillis()}"
        val rootsJson = call.getString("rootsJson") ?: """["/storage/emulated/0"]"""
        val minBytes = call.getLong("minBytes", 4096L) ?: 4096L
        AeroBackupService.enqueueJob(context, jobId, "Finding exact duplicates") {
            resolveNativeOrReject(call, AeroCoreNative.nativeFindDuplicates(jobId, rootsJson, minBytes))
        }
    }

    @PluginMethod
    fun deleteVerifiedFiles(call: PluginCall) {
        val paths = call.getArray("paths")
        if (paths == null) {
            call.reject("paths array is required")
            return
        }
        ioExecutor.execute {
            var purgedCount = 0
            var reclaimedBytes = 0L
            val failed = JSArray()
            val safeRoot = File("/storage/emulated/0").canonicalPath + File.separator
            for (i in 0 until paths.length()) {
                val p = paths.optString(i, "")
                if (p.isBlank()) continue
                val f = File(p)
                val canonical = try {
                    f.canonicalPath
                } catch (_: Exception) {
                    ""
                }
                if (!canonical.startsWith(safeRoot) || canonical.endsWith(".aerobackup", ignoreCase = true)) {
                    failed.put(p)
                    continue
                }
                val len = if (f.exists()) f.length() else 0L
                if (f.exists() && f.delete()) {
                    purgedCount += 1
                    reclaimedBytes += len
                } else {
                    failed.put(p)
                }
            }
            call.resolve(JSObject().apply {
                put("purgedCount", purgedCount)
                put("reclaimedBytes", reclaimedBytes)
                put("failedPaths", failed)
            })
        }
    }

    @PluginMethod
    fun deleteArchive(call: PluginCall) {
        val archivePath = call.getString("archivePath") ?: ""
        if (archivePath.isBlank()) {
            call.reject("archivePath is required")
            return
        }
        ioExecutor.execute {
            try {
                val target = File(archivePath)
                val safeRoot = archiveDir().canonicalPath + File.separator
                val canonical = target.canonicalPath
                if (!canonical.startsWith(safeRoot) || !canonical.endsWith(".aerobackup", ignoreCase = true)) {
                    call.reject("Invalid archive path")
                    return@execute
                }
                if (!target.exists() || !target.isFile) {
                    call.reject("Archive not found")
                    return@execute
                }
                if (target.delete()) {
                    call.resolve(JSObject().put("deleted", true))
                } else {
                    call.reject("Failed to delete archive")
                }
            } catch (err: Exception) {
                call.reject("Failed to delete archive: ${err.message}")
            }
        }
    }

    @PluginMethod
    fun cancelJob(call: PluginCall) {
        if (!ensureLoaded(call)) return
        val jobId = call.getString("jobId")
        if (jobId.isNullOrBlank()) {
            call.reject("jobId is required")
            return
        }
        ioExecutor.execute {
            resolveNativeOrReject(call, AeroCoreNative.nativeCancelJob(jobId))
        }
    }

    companion object {
        const val DEFAULT_ARCHIVE_DIR = "/storage/emulated/0/AeroBackup"
        const val DEFAULT_RESTORE_DIR = "/storage/emulated/0/AeroBackup/Restored"
    }
}
