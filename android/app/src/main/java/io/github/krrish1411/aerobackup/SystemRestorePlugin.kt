package io.github.krrish1411.aerobackup

import android.app.Activity
import android.content.Intent
import android.os.Environment
import android.provider.DocumentsContract
import androidx.activity.result.ActivityResult
import com.getcapacitor.JSArray
import com.getcapacitor.JSObject
import com.getcapacitor.Plugin
import com.getcapacitor.PluginCall
import com.getcapacitor.PluginMethod
import com.getcapacitor.annotation.ActivityCallback
import com.getcapacitor.annotation.CapacitorPlugin
import org.json.JSONObject
import java.io.File
import java.util.concurrent.Executors

/**
 * Handles custom Internal Storage folder picking (`ACTION_OPEN_DOCUMENT_TREE`)
 * and orchestrates OS-level Contacts, Call Log, Calendar, and in-place media restores.
 */
@CapacitorPlugin(name = "SystemRestore")
class SystemRestorePlugin : Plugin() {
    private val ioExecutor = Executors.newSingleThreadExecutor()

    override fun handleOnDestroy() {
        ioExecutor.shutdownNow()
        super.handleOnDestroy()
    }

    @PluginMethod
    fun pickCustomFolder(call: PluginCall) {
        val intent = Intent(Intent.ACTION_OPEN_DOCUMENT_TREE).apply {
            addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
        }
        startActivityForResult(call, intent, "onFolderPicked")
    }

    @ActivityCallback
    private fun onFolderPicked(call: PluginCall, result: ActivityResult) {
        val uri = result.data?.data
        if (result.resultCode != Activity.RESULT_OK || uri == null) {
            call.resolve(JSObject().put("cancelled", true))
            return
        }
        val docId = try {
            DocumentsContract.getTreeDocumentId(uri)
        } catch (_: Exception) {
            call.reject("Please select a folder inside Internal Storage.")
            return
        }
        if (!docId.startsWith("primary:")) {
            call.reject("Please select a folder inside Internal Storage.")
            return
        }
        val rel = docId.removePrefix("primary:").trimStart('/')
        val root = Environment.getExternalStorageDirectory()
        val folder = if (rel.isBlank()) root else File(root, rel)
        val selfBackupDir = File(root, "AeroBackup").canonicalPath
        val canonicalFolder = try {
            folder.canonicalPath
        } catch (_: Exception) {
            call.reject("Please select a valid folder inside Internal Storage.")
            return
        }
        if (!folder.exists() || !folder.isDirectory) {
            call.reject("Selected folder is not accessible.")
            return
        }
        if (canonicalFolder == selfBackupDir || canonicalFolder.startsWith(selfBackupDir + File.separator)) {
            call.reject("AeroBackup folder cannot be added to prevent recursive backups.")
            return
        }
        call.resolve(JSObject().apply {
            put("cancelled", false)
            put("path", canonicalFolder)
            put("displayName", if (rel.isBlank()) "Internal Storage" else folder.name)
        })
    }

    @PluginMethod
    fun applySystemRestore(call: PluginCall) {
        val stagingPath = call.getString("stagingDir") ?: ""
        if (stagingPath.isBlank()) {
            call.reject("stagingDir is required")
            return
        }
        val archiveArr = call.getArray("archivePaths") ?: JSArray()
        val archivePaths = (0 until archiveArr.length()).mapNotNull {
            archiveArr.optString(it, "").takeIf { p -> p.isNotBlank() }
        }
        val mtimesJson = call.getString("mtimesJson") ?: "{}"
        val conflictPolicy = call.getString("conflictPolicy") ?: "skip"
        val restoreContacts = call.getBoolean("restoreContacts", false) ?: false
        val restoreCalls = call.getBoolean("restoreCalls", false) ?: false
        val restoreCalendar = call.getBoolean("restoreCalendar", false) ?: false
        val restoreSms = call.getBoolean("restoreSms", false) ?: false
        val restoreMediaInPlace = call.getBoolean("restoreMediaInPlace", true) ?: true
        val cleanupStaging = call.getBoolean("cleanupStaging", true) ?: true

        ioExecutor.execute {
            val stagingDir = File(stagingPath)
            val mtimeMap = HashMap<String, Long>()
            try {
                val obj = JSONObject(mtimesJson)
                val keys = obj.keys()
                while (keys.hasNext()) {
                    val k = keys.next()
                    mtimeMap[k] = obj.optLong(k, 0L)
                }
            } catch (_: Exception) {
                // Keep empty map on invalid mtimes JSON.
            }

            var contactsInserted = 0
            var contactsSkipped = 0
            var callLogsInserted = 0
            var calendarInserted = 0
            var smsSupported = true
            var smsRestored = 0
            var smsSkipped = 0
            var smsReason: String? = null
            var mediaRestored = 0
            var mediaSkipped = 0
            var mediaScanned = 0

            if (restoreContacts) {
                val contactsJson = File(stagingDir, "meta/contacts.json")
                if (contactsJson.exists()) {
                    val res = ContactsRestoreEngine.restoreContactsFromJson(context, contactsJson)
                    contactsInserted = res.inserted
                    contactsSkipped = res.skipped
                }
            }
            if (restoreCalls) {
                val callsJson = File(stagingDir, "meta/call_logs.json")
                if (callsJson.exists()) {
                    callLogsInserted = SmsCallCollector.restoreCallLogsFromJson(context, callsJson)
                }
            }
            if (restoreCalendar) {
                val calJson = File(stagingDir, "meta/calendar_events.json")
                if (calJson.exists()) {
                    calendarInserted = CalendarCollector.restoreCalendarEventsFromJson(context, calJson)
                }
            }
            if (restoreSms) {
                val smsJson = File(stagingDir, "meta/sms_threads.json")
                if (smsJson.exists()) {
                    val smsRes = SmsRestoreEngine.restore(smsJson)
                    smsSupported = smsRes.supported
                    smsRestored = smsRes.restored
                    smsSkipped = smsRes.skipped
                    smsReason = smsRes.reason
                }
            }
            if (restoreMediaInPlace) {
                val stats = MediaInPlaceRestorer.restoreExtractedMediaInPlace(
                    context,
                    stagingDir,
                    archivePaths,
                    mtimeMap,
                    conflictPolicy
                )
                mediaRestored = stats.restored
                mediaSkipped = stats.skipped
                mediaScanned = stats.scanned
            }

            if (cleanupStaging) {
                val canonical = try {
                    stagingDir.canonicalPath
                } catch (_: Exception) {
                    ""
                }
                val cacheRoot = context.cacheDir.canonicalPath + File.separator
                val restoreStageRoot = File(AeroCorePlugin.DEFAULT_ARCHIVE_DIR, ".restore_staging").canonicalPath
                if (canonical.startsWith(cacheRoot) ||
                    canonical == restoreStageRoot ||
                    canonical.startsWith(restoreStageRoot + File.separator)
                ) {
                    stagingDir.deleteRecursively()
                }
            }

            call.resolve(JSObject().apply {
                put("contactsInserted", contactsInserted)
                put("contactsSkipped", contactsSkipped)
                put("callLogsInserted", callLogsInserted)
                put("calendarInserted", calendarInserted)
                put("smsSupported", smsSupported)
                put("smsRestored", smsRestored)
                put("smsSkipped", smsSkipped)
                if (!smsReason.isNullOrBlank()) put("smsReason", smsReason)
                put("mediaRestored", mediaRestored)
                put("mediaSkipped", mediaSkipped)
                put("mediaScanned", mediaScanned)
            })
        }
    }

    @PluginMethod
    fun installApkBundles(call: PluginCall) {
        val apkArr = call.getArray("apkPaths") ?: JSArray()
        val rawPaths = (0 until apkArr.length()).mapNotNull {
            apkArr.optString(it, "").takeIf { p -> p.isNotBlank() }
        }
        ioExecutor.execute {
            val bundles = SplitApkInstaller.groupApkFilesByBundle(rawPaths)
            var launched = 0
            for (bundle in bundles) {
                if (SplitApkInstaller.installBundleWithSession(context, bundle)) {
                    launched += 1
                }
            }
            call.resolve(JSObject().apply {
                put("launched", launched)
                put("totalBundles", bundles.size)
            })
        }
    }

    @PluginMethod
    fun cleanupRestoreStaging(call: PluginCall) {
        val stagingPath = call.getString("stagingDir") ?: ""
        if (stagingPath.isBlank()) {
            call.resolve(JSObject().put("cleaned", false))
            return
        }
        ioExecutor.execute {
            val stagingDir = File(stagingPath)
            val canonical = try {
                stagingDir.canonicalPath
            } catch (_: Exception) {
                ""
            }
            val cacheRoot = context.cacheDir.canonicalPath + File.separator
            val restoreStageRoot = File(AeroCorePlugin.DEFAULT_ARCHIVE_DIR, ".restore_staging").canonicalPath
            val safe = canonical.startsWith(cacheRoot) ||
                canonical == restoreStageRoot ||
                canonical.startsWith(restoreStageRoot + File.separator)
            if (safe && stagingDir.exists()) {
                stagingDir.deleteRecursively()
            }
            call.resolve(JSObject().put("cleaned", safe))
        }
    }
}
