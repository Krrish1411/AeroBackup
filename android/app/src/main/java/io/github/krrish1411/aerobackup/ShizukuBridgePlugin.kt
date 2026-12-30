package io.github.krrish1411.aerobackup

import android.content.pm.ApplicationInfo
import android.content.pm.PackageManager
import android.os.Build
import com.getcapacitor.JSArray
import com.getcapacitor.JSObject
import com.getcapacitor.Plugin
import com.getcapacitor.PluginCall
import com.getcapacitor.PluginMethod
import com.getcapacitor.annotation.CapacitorPlugin
import org.json.JSONArray
import org.json.JSONObject
import rikka.shizuku.Shizuku
import java.io.File
import java.util.concurrent.Executors

/**
 * Tier 2 privileged bridge powered by Shizuku (`dev.rikka.shizuku:api:13.1.5`).
 * Unlocks `Android/data`, `Android/obb`, and silent batch APK installation without root.
 */
@CapacitorPlugin(name = "ShizukuBridge")
class ShizukuBridgePlugin : Plugin() {

    private val ioExecutor = Executors.newSingleThreadExecutor()

    override fun handleOnDestroy() {
        ioExecutor.shutdownNow()
        super.handleOnDestroy()
    }

    private fun isInstalled(): Boolean = try {
        context.packageManager.getPackageInfo("moe.shizuku.privileged.api", 0)
        true
    } catch (_: PackageManager.NameNotFoundException) {
        false
    }

    private fun isBinderAlive(): Boolean = try {
        Shizuku.pingBinder()
    } catch (_: Throwable) {
        false
    }

    private fun isGranted(): Boolean = try {
        isBinderAlive() &&
            !Shizuku.isPreV11() &&
            Shizuku.checkSelfPermission() == PackageManager.PERMISSION_GRANTED
    } catch (_: Throwable) {
        false
    }

    private fun runShizukuShell(command: Array<String>): Pair<Int, String> {
        return try {
            val method = Shizuku::class.java.getDeclaredMethod(
                "newProcess",
                Array<String>::class.java,
                Array<String>::class.java,
                String::class.java
            )
            method.isAccessible = true
            val process = method.invoke(null, command, null, null) as Process
            val errBuf = StringBuilder()
            val errThread = Thread {
                try {
                    errBuf.append(process.errorStream.bufferedReader().readText())
                } catch (_: Throwable) {
                }
            }.apply {
                isDaemon = true
                start()
            }
            val output = process.inputStream.bufferedReader().readText()
            errThread.join(5000)
            val code = process.waitFor()
            Pair(code, (output + errBuf.toString()).trim())
        } catch (err: Throwable) {
            Pair(-1, err.message ?: "Shizuku execution failed")
        }
    }

    @PluginMethod
    fun getStatus(call: PluginCall) {
        val installed = isInstalled()
        val running = isBinderAlive()
        val granted = isGranted()
        call.resolve(JSObject().apply {
            put("installed", installed)
            put("running", running)
            put("granted", granted)
            put("activeTier", if (granted) 2 else 1)
        })
    }

    @PluginMethod
    fun requestPermission(call: PluginCall) {
        if (!isBinderAlive()) {
            call.resolve(JSObject().put("granted", false).put("reason", "shizuku_not_running"))
            return
        }
        if (isGranted()) {
            call.resolve(JSObject().put("granted", true))
            return
        }
        try {
            val listener = object : Shizuku.OnRequestPermissionResultListener {
                override fun onRequestPermissionResult(requestCode: Int, grantResult: Int) {
                    if (requestCode == REQ_SHIZUKU_CODE) {
                        Shizuku.removeRequestPermissionResultListener(this)
                        call.resolve(
                            JSObject().put(
                                "granted",
                                grantResult == PackageManager.PERMISSION_GRANTED
                            )
                        )
                    }
                }
            }
            Shizuku.addRequestPermissionResultListener(listener)
            Shizuku.requestPermission(REQ_SHIZUKU_CODE)
        } catch (err: Throwable) {
            call.resolve(JSObject().put("granted", false).put("reason", err.message ?: "failed"))
        }
    }

    @PluginMethod
    fun stageAppDataFolders(call: PluginCall) {
        if (!isGranted()) {
            call.reject("Shizuku permission is not granted")
            return
        }
        val jobId = call.getString("jobId") ?: "shizuku-${System.currentTimeMillis()}"
        if (!jobId.matches(SAFE_JOB_ID_REGEX)) {
            call.reject("Invalid jobId")
            return
        }
        val packagesArr = call.getArray("packages") ?: JSArray()
        val packages = ArrayList<String>()
        for (i in 0 until packagesArr.length()) {
            val pkg = packagesArr.optString(i, "")
            if (pkg.matches(SAFE_PKG_REGEX)) packages.add(pkg)
        }
        if (packages.isEmpty()) {
            val pm = context.packageManager
            val apps = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
                pm.getInstalledApplications(PackageManager.ApplicationInfoFlags.of(0))
            } else {
                @Suppress("DEPRECATION")
                pm.getInstalledApplications(0)
            }
            for (app in apps) {
                if ((app.flags and ApplicationInfo.FLAG_SYSTEM) == 0 && app.packageName.matches(SAFE_PKG_REGEX)) {
                    packages.add(app.packageName)
                }
            }
        }

        ioExecutor.execute {
            val baseCache = context.externalCacheDir ?: context.cacheDir
            val stageRoot = File(baseCache, "staging/$jobId/app_data")
            stageRoot.mkdirs()
            val entries = JSONArray()
            var skipped = 0

            for (pkg in packages) {
                for (sub in listOf("data", "obb")) {
                    val src = "/storage/emulated/0/Android/$sub/$pkg"
                    val dest = File(stageRoot, "$sub/$pkg")
                    dest.parentFile?.mkdirs()
                    val (code, _) = runShizukuShell(
                        arrayOf("sh", "-c", """[ -d "$1" ] && cp -r "$1" "$2"""", "_", src, dest.absolutePath)
                    )
                    if (code == 0 && dest.exists()) {
                        var foundFiles = 0
                        dest.walkTopDown().filter { it.isFile }.forEach { f ->
                            val rel = f.relativeTo(stageRoot).path
                            entries.put(JSONObject().apply {
                                put("source_path", f.absolutePath)
                                put("archive_path", "android_ext/$rel")
                                put("category", "app_data")
                            })
                            foundFiles += 1
                        }
                        if (foundFiles == 0) {
                            dest.deleteRecursively()
                        }
                    } else {
                        dest.deleteRecursively()
                        skipped += 1
                    }
                }
            }

            call.resolve(JSObject().apply {
                put("jobId", jobId)
                put("entriesJson", entries.toString())
                put("count", entries.length())
                put("skipped", skipped)
            })
        }
    }

    @PluginMethod
    fun restoreAppDataFolders(call: PluginCall) {
        if (!isGranted()) {
            call.reject("Shizuku permission is not granted")
            return
        }
        val extractedDir = call.getString("extractedDir") ?: ""
        if (extractedDir.isBlank()) {
            call.reject("extractedDir is required")
            return
        }
        ioExecutor.execute {
            val extRoot = File(extractedDir, "android_ext")
            var restored = 0
            for (sub in listOf("data", "obb")) {
                val subDir = File(extRoot, sub)
                if (!subDir.exists()) continue
                val pkgDirs = subDir.listFiles { f -> f.isDirectory && f.name.matches(SAFE_PKG_REGEX) }
                    ?: continue
                for (pkgDir in pkgDirs) {
                    val pkg = pkgDir.name
                    val dest = "/storage/emulated/0/Android/$sub/$pkg"
                    val (code, _) = runShizukuShell(
                        arrayOf("sh", "-c", """mkdir -p "$2" && cp -r "$1/." "$2"""", "_", pkgDir.absolutePath, dest)
                    )
                    if (code == 0) {
                        val uid = try {
                            context.packageManager.getApplicationInfo(pkg, 0).uid
                        } catch (_: Exception) {
                            -1
                        }
                        if (uid > 0) {
                            runShizukuShell(arrayOf("chown", "-R", "$uid:$uid", dest))
                        }
                        runShizukuShell(arrayOf("restorecon", "-RF", dest))
                        restored += 1
                    }
                }
            }
            call.resolve(JSObject().put("restoredBuckets", restored))
        }
    }

    @PluginMethod
    fun stageSmsHistory(call: PluginCall) {
        if (!isGranted()) {
            call.reject("Shizuku permission is not granted")
            return
        }
        val jobId = call.getString("jobId") ?: "shizuku-sms-${System.currentTimeMillis()}"
        if (!jobId.matches(SAFE_JOB_ID_REGEX)) {
            call.reject("Invalid jobId")
            return
        }
        ioExecutor.execute {
            val baseCache = context.externalCacheDir ?: context.cacheDir
            val stageDir = File(baseCache, "staging/$jobId").apply { mkdirs() }
            val outFile = File(stageDir, "sms_threads.json")
            val (code, output) = runShizukuShell(
                arrayOf(
                    "content",
                    "query",
                    "--uri",
                    "content://sms",
                    "--projection",
                    "_id:address:date:type:read:thread_id:body"
                )
            )
            val entries = JSONArray()
            val count = if (code == 0) {
                ShizukuSmsCollector.parseContentQueryToJson(output, outFile)
            } else {
                0
            }
            if (count > 0) {
                entries.put(JSONObject().apply {
                    put("source_path", outFile.absolutePath)
                    put("archive_path", "meta/sms_threads.json")
                    put("category", "sms")
                })
            }
            call.resolve(JSObject().apply {
                put("jobId", jobId)
                put("entriesJson", entries.toString())
                put("count", count)
            })
        }
    }

    @PluginMethod
    fun batchInstallApksSilent(call: PluginCall) {
        if (!isGranted()) {
            call.reject("Shizuku permission is not granted")
            return
        }
        val apkArr = call.getArray("apkPaths") ?: JSArray()
        val rawPaths = (0 until apkArr.length()).mapNotNull {
            apkArr.optString(it, "").takeIf { p -> p.isNotBlank() }
        }
        ioExecutor.execute {
            val bundles = SplitApkInstaller.groupApkFilesByBundle(rawPaths)
            var installed = 0
            val failed = JSArray()
            val total = bundles.size
            for ((i, bundle) in bundles.withIndex()) {
                val ok = ShizukuSplitInstaller.installBundleSilent(bundle, ::runShizukuShell)
                if (ok) installed += 1 else failed.put(bundle.first().parent ?: bundle.first().name)
                notifyListeners("shizukuProgress", JSObject().apply {
                    put("current", i + 1)
                    put("total", total)
                    put("apkPath", bundle.first().absolutePath)
                })
            }
            call.resolve(JSObject().apply {
                put("installed", installed)
                put("totalBundles", total)
                put("failed", failed)
            })
        }
    }

    companion object {
        private const val REQ_SHIZUKU_CODE = 4210
        private val SAFE_PKG_REGEX = Regex("^[a-zA-Z0-9._-]+$")
        private val SAFE_JOB_ID_REGEX = Regex("^[a-zA-Z0-9._-]{1,80}$")
    }
}
