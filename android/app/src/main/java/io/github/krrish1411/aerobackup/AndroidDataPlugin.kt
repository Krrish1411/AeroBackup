package io.github.krrish1411.aerobackup

import android.Manifest
import android.content.Intent
import android.content.pm.PackageManager
import android.net.Uri
import android.os.Build
import android.os.Environment
import android.os.StatFs
import android.provider.Settings
import androidx.core.content.ContextCompat
import com.getcapacitor.JSArray
import com.getcapacitor.JSObject
import com.getcapacitor.Plugin
import com.getcapacitor.PluginCall
import com.getcapacitor.PluginMethod
import com.getcapacitor.annotation.CapacitorPlugin
import com.getcapacitor.annotation.Permission
import com.getcapacitor.annotation.PermissionCallback
import org.json.JSONArray
import org.json.JSONObject
import java.io.File
import java.util.concurrent.Executors

/**
 * Tier 1 Android permission, storage stats, and metadata staging plugin.
 */
@CapacitorPlugin(
    name = "AndroidData",
    permissions = [
        Permission(strings = [Manifest.permission.READ_SMS], alias = "sms"),
        Permission(
            strings = [Manifest.permission.READ_CALL_LOG, Manifest.permission.WRITE_CALL_LOG],
            alias = "calls"
        ),
        Permission(
            strings = [Manifest.permission.READ_CONTACTS, Manifest.permission.WRITE_CONTACTS],
            alias = "contacts"
        ),
        Permission(strings = [Manifest.permission.POST_NOTIFICATIONS], alias = "notifications")
    ]
)
class AndroidDataPlugin : Plugin() {

    private val ioExecutor = Executors.newSingleThreadExecutor()

    override fun handleOnDestroy() {
        ioExecutor.shutdownNow()
        super.handleOnDestroy()
    }

    private fun granted(permission: String): Boolean =
        ContextCompat.checkSelfPermission(context, permission) == PackageManager.PERMISSION_GRANTED

    private fun buildTierStatus(): JSObject {
        val allFiles = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
            Environment.isExternalStorageManager()
        } else {
            true
        }
        val sms = granted(Manifest.permission.READ_SMS)
        val calls = granted(Manifest.permission.READ_CALL_LOG)
        val contacts = granted(Manifest.permission.READ_CONTACTS)
        val stat = StatFs(Environment.getExternalStorageDirectory().absolutePath)
        return JSObject().apply {
            put("allFilesGranted", allFiles)
            put("smsGranted", sms)
            put("callsGranted", calls)
            put("contactsGranted", contacts)
            put("tier1Granted", allFiles && (sms || calls || contacts))
            put("deviceModel", Build.MODEL ?: "Android")
            put("androidSdk", Build.VERSION.SDK_INT)
            put("totalCapacityBytes", stat.totalBytes)
            put("freeBytes", stat.availableBytes)
            put("usedBytes", stat.totalBytes - stat.availableBytes)
        }
    }

    @PluginMethod
    fun getTierStatus(call: PluginCall) {
        call.resolve(buildTierStatus())
    }

    @PluginMethod
    fun openAllFilesAccessSettings(call: PluginCall) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
            val intent = Intent(Settings.ACTION_MANAGE_APP_ALL_FILES_ACCESS_PERMISSION).apply {
                data = Uri.parse("package:${context.packageName}")
                addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
            }
            context.startActivity(intent)
        }
        call.resolve(buildTierStatus())
    }

    @PluginMethod
    fun requestRuntimePermissions(call: PluginCall) {
        requestAllPermissions(call, "onRuntimePermissionsResult")
    }

    @PermissionCallback
    private fun onRuntimePermissionsResult(call: PluginCall) {
        call.resolve(buildTierStatus())
    }

    @PluginMethod
    fun stageTier1Categories(call: PluginCall) {
        val jobId = call.getString("jobId") ?: "stage-${System.currentTimeMillis()}"
        if (!jobId.matches(SAFE_JOB_ID_REGEX)) {
            call.reject("Invalid jobId")
            return
        }
        val categories = call.getArray("categories") ?: JSArray()
        val requested = HashSet<String>()
        for (i in 0 until categories.length()) {
            requested.add(categories.optString(i, ""))
        }

        ioExecutor.execute {
            try {
                val stageDir = File(context.cacheDir, "staging/$jobId")
                stageDir.mkdirs()
                val entries = JSONArray()

                if (requested.contains("sms")) {
                    val out = File(stageDir, "sms_threads.json")
                    if (SmsCallCollector.exportSmsToJson(context, out) > 0) {
                        entries.put(JSONObject().apply {
                            put("source_path", out.absolutePath)
                            put("archive_path", "meta/sms_threads.json")
                            put("category", "sms")
                        })
                    }
                }
                if (requested.contains("calls")) {
                    val out = File(stageDir, "call_logs.json")
                    if (SmsCallCollector.exportCallLogsToJson(context, out) > 0) {
                        entries.put(JSONObject().apply {
                            put("source_path", out.absolutePath)
                            put("archive_path", "meta/call_logs.json")
                            put("category", "calls")
                        })
                    }
                }
                if (requested.contains("contacts")) {
                    val outJson = File(stageDir, "contacts.json")
                    val outVcf = File(stageDir, "contacts.vcf")
                    if (ContactsApkCollector.exportContacts(context, outJson, outVcf) > 0) {
                        entries.put(JSONObject().apply {
                            put("source_path", outJson.absolutePath)
                            put("archive_path", "meta/contacts.json")
                            put("category", "contacts")
                        })
                        entries.put(JSONObject().apply {
                            put("source_path", outVcf.absolutePath)
                            put("archive_path", "meta/contacts.vcf")
                            put("category", "contacts")
                        })
                    }
                }
                if (requested.contains("apks") || requested.contains("app_blueprint")) {
                    val blueprint = File(stageDir, "app_blueprints.json")
                    val apkEntries = ContactsApkCollector.collectInstalledUserApps(
                        context,
                        blueprint,
                        requested.contains("apks")
                    )
                    for (i in 0 until apkEntries.length()) {
                        entries.put(apkEntries.getJSONObject(i))
                    }
                }
                for (mediaCat in listOf("photos", "videos", "docs", "downloads")) {
                    if (requested.contains(mediaCat)) {
                        StorageCategoryCollector.collectCategoryFiles(mediaCat, entries)
                    }
                }

                call.resolve(JSObject().apply {
                    put("jobId", jobId)
                    put("entriesJson", entries.toString())
                    put("count", entries.length())
                })
            } catch (err: Exception) {
                call.reject("Staging failed: ${err.message}")
            }
        }
    }

    @PluginMethod
    fun cleanupStaging(call: PluginCall) {
        val jobId = call.getString("jobId") ?: ""
        if (jobId.isNotBlank()) {
            if (!jobId.matches(SAFE_JOB_ID_REGEX)) {
                call.reject("Invalid jobId")
                return
            }
            val bases = listOfNotNull(
                File(context.cacheDir, "staging"),
                context.externalCacheDir?.let { File(it, "staging") }
            )
            for (stagingBase in bases) {
                val target = File(stagingBase, jobId)
                if (target.canonicalPath.startsWith(stagingBase.canonicalPath + File.separator)) {
                    target.deleteRecursively()
                }
            }
        }
        call.resolve(JSObject().put("cleaned", true))
    }

    @PluginMethod
    fun promptInstallApk(call: PluginCall) {
        val apkPath = call.getString("apkPath") ?: ""
        val ok = ContactsApkCollector.promptInstallApk(context, File(apkPath))
        call.resolve(JSObject().put("launched", ok))
    }

    companion object {
        private val SAFE_JOB_ID_REGEX = Regex("^[a-zA-Z0-9._-]{1,80}$")
    }
}
