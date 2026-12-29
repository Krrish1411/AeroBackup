package io.github.krrish1411.aerobackup

import android.content.Context
import com.getcapacitor.JSObject
import org.json.JSONObject
import java.util.concurrent.Executors
import java.util.concurrent.TimeUnit

/**
 * Polls `AeroCoreNative.nativeGetJobProgress` every 400 ms on a background thread
 * and forwards compact progress events to WebView + the foreground service notification.
 */
object AeroCoreProgressPoller {
    private const val POLL_INTERVAL_MS = 400L

    fun <T> withPolling(
        context: Context,
        jobId: String,
        title: String,
        emit: (String, JSObject) -> Unit,
        block: () -> T
    ): T {
        val scheduler = Executors.newSingleThreadScheduledExecutor()
        val task = scheduler.scheduleAtFixedRate({
            try {
                if (!AeroCoreNative.isLoaded) return@scheduleAtFixedRate
                val raw = AeroCoreNative.nativeGetJobProgress(jobId)
                val root = JSONObject(raw)
                if (!root.optBoolean("ok", false)) return@scheduleAtFixedRate
                val data = root.optJSONObject("data") ?: return@scheduleAtFixedRate
                val percent = data.optInt("percent", 0).coerceIn(0, 99)
                val payload = JSObject().apply {
                    put("jobId", jobId)
                    put("stage", data.optString("stage", "packing"))
                    put("currentItem", data.optString("current_item", ""))
                    put("processedBytes", data.optLong("processed_bytes", 0L))
                    put("totalBytes", data.optLong("total_bytes", 0L))
                    put("storedBytes", data.optLong("stored_bytes", 0L))
                    put("speedBytesPerSec", data.optLong("speed_bytes_per_sec", 0L))
                    put("percent", percent)
                    put("done", false)
                }
                emit("jobProgress", payload)
                AeroBackupService.updateNotificationProgress(context, jobId, title, percent)
            } catch (_: Exception) {
                // Ignore transient JSON / polling hiccups; final event is emitted by caller.
            }
        }, POLL_INTERVAL_MS, POLL_INTERVAL_MS, TimeUnit.MILLISECONDS)

        return try {
            block()
        } finally {
            task.cancel(false)
            scheduler.shutdownNow()
        }
    }
}
