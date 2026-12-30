package io.github.krrish1411.aerobackup

import android.content.Intent
import android.net.Uri
import android.os.Handler
import android.os.Looper
import android.provider.CallLog
import android.provider.ContactsContract
import com.getcapacitor.JSObject
import com.getcapacitor.Plugin
import com.getcapacitor.PluginCall
import com.getcapacitor.PluginMethod
import com.getcapacitor.annotation.CapacitorPlugin
import org.json.JSONArray
import java.io.File
import java.util.Locale
import java.util.concurrent.Executors

/**
 * Utility plugin providing clean app restart (for OEM Usage Access refresh),
 * 1-tap system app launchers (for post-restore verification), and single-entry archive preview.
 */
@CapacitorPlugin(name = "DeviceUtilities")
class DeviceUtilitiesPlugin : Plugin() {
    private val ioExecutor = Executors.newSingleThreadExecutor()
    private val textExts = setOf("json", "txt", "vcf", "md", "csv", "log", "xml")

    override fun handleOnDestroy() {
        ioExecutor.shutdownNow()
        super.handleOnDestroy()
    }

    @PluginMethod
    fun restartApp(call: PluginCall) {
        call.resolve(JSObject().put("restarting", true))
        Handler(Looper.getMainLooper()).postDelayed({
            val launch = context.packageManager.getLaunchIntentForPackage(context.packageName)
            if (launch != null) {
                launch.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TASK)
                context.startActivity(launch)
            }
            Runtime.getRuntime().exit(0)
        }, 150L)
    }

    @PluginMethod
    fun openSystemApp(call: PluginCall) {
        val target = (call.getString("target") ?: "").lowercase(Locale.US)
        val launched = try {
            val intent = when (target) {
                "contacts" -> Intent(Intent.ACTION_VIEW, ContactsContract.Contacts.CONTENT_URI)
                "dialer" -> Intent(Intent.ACTION_VIEW, CallLog.Calls.CONTENT_URI)
                "gallery" -> Intent(Intent.ACTION_VIEW).apply { type = "image/*" }
                "calendar" -> Intent(
                    Intent.ACTION_VIEW,
                    Uri.parse("content://com.android.calendar/time/${System.currentTimeMillis()}")
                )
                else -> null
            }
            if (intent != null) {
                intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                context.startActivity(intent)
                true
            } else {
                false
            }
        } catch (_: Exception) {
            if (target == "dialer") {
                try {
                    context.startActivity(Intent(Intent.ACTION_DIAL).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
                    true
                } catch (_: Exception) {
                    false
                }
            } else {
                false
            }
        }
        call.resolve(JSObject().put("launched", launched))
    }

    @PluginMethod
    fun extractPreviewFile(call: PluginCall) {
        val archivePath = call.getString("archivePath") ?: ""
        val entryPath = call.getString("entryPath") ?: ""
        val passphrase = call.getString("passphrase") ?: ""
        if (archivePath.isBlank() || entryPath.isBlank()) {
            call.reject("archivePath and entryPath are required")
            return
        }
        if (!AeroCoreNative.isLoaded) {
            call.reject("Native engine unavailable")
            return
        }
        ioExecutor.execute {
            try {
                val previewDir = File(context.cacheDir, "preview").apply { mkdirs() }
                val jobId = "preview-${System.currentTimeMillis()}"
                val selectedJson = JSONArray().put(entryPath).toString()
                AeroCoreNative.nativeExtractEntries(
                    jobId,
                    archivePath,
                    selectedJson,
                    previewDir.absolutePath,
                    passphrase
                )

                val extracted = File(previewDir, entryPath.replace('\\', '/').trimStart('/'))
                if (!extracted.exists() || !extracted.isFile) {
                    call.reject("Preview file could not be extracted")
                    return@execute
                }
                val sizeBytes = extracted.length()
                val ext = extracted.extension.lowercase(Locale.US)
                val textContent = if (ext in textExts && sizeBytes <= 512L * 1024L) {
                    extracted.readText(Charsets.UTF_8)
                } else {
                    null
                }
                call.resolve(JSObject().apply {
                    put("filePath", extracted.absolutePath)
                    put("sizeBytes", sizeBytes)
                    put("ext", ext)
                    if (textContent != null) put("textContent", textContent)
                })
            } catch (err: Exception) {
                call.reject("Failed to preview file: ${err.message}")
            }
        }
    }

    @PluginMethod
    fun cleanupPreviewCache(call: PluginCall) {
        ioExecutor.execute {
            File(context.cacheDir, "preview").deleteRecursively()
            call.resolve(JSObject().put("cleaned", true))
        }
    }
}
