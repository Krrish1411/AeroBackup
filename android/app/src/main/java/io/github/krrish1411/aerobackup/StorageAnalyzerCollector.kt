package io.github.krrish1411.aerobackup

import android.app.AppOpsManager
import android.app.usage.StorageStatsManager
import android.content.ActivityNotFoundException
import android.content.Context
import android.content.Intent
import android.content.pm.ApplicationInfo
import android.content.pm.PackageManager
import android.graphics.Bitmap
import android.graphics.Canvas
import android.net.Uri
import android.os.Build
import android.os.Environment
import android.os.Process
import android.os.StatFs
import android.os.storage.StorageManager
import android.provider.Settings
import com.getcapacitor.JSArray
import com.getcapacitor.JSObject
import java.io.File
import java.io.FileOutputStream

/**
 * Deep device storage collector combining exact `StatFs` partition math
 * with `StorageStatsManager` per-app APK / Data / Cache breakdown (Play Protect safe).
 */
object StorageAnalyzerCollector {
    private val FLASH_TIERS_BYTES = listOf(16L, 32L, 64L, 128L, 256L, 512L, 1024L, 2048L)
        .map { it * 1_000_000_000L }

    fun hasUsageStatsPermission(context: Context): Boolean {
        return try {
            val appOps = context.getSystemService(Context.APP_OPS_SERVICE) as AppOpsManager
            val mode = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                appOps.unsafeCheckOpNoThrow(
                    AppOpsManager.OPSTR_GET_USAGE_STATS,
                    Process.myUid(),
                    context.packageName
                )
            } else {
                @Suppress("DEPRECATION")
                appOps.checkOpNoThrow(
                    AppOpsManager.OPSTR_GET_USAGE_STATS,
                    Process.myUid(),
                    context.packageName
                )
            }
            mode == AppOpsManager.MODE_ALLOWED
        } catch (_: Exception) {
            false
        }
    }

    fun openUsageAccessSettings(context: Context) {
        val targeted = Intent(Settings.ACTION_USAGE_ACCESS_SETTINGS).apply {
            data = Uri.parse("package:${context.packageName}")
            addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        }
        try {
            context.startActivity(targeted)
        } catch (_: ActivityNotFoundException) {
            val fallback = Intent(Settings.ACTION_USAGE_ACCESS_SETTINGS).apply {
                addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
            }
            context.startActivity(fallback)
        }
    }

    fun openAppInfoSettings(context: Context, packageName: String): Boolean {
        return try {
            val intent = Intent(
                Settings.ACTION_APPLICATION_DETAILS_SETTINGS,
                Uri.parse("package:$packageName")
            ).apply {
                addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
            }
            context.startActivity(intent)
            true
        } catch (_: Exception) {
            false
        }
    }

    private fun inferPhysicalFlashTierBytes(usableTotalBytes: Long): Long {
        for (tier in FLASH_TIERS_BYTES) {
            if (tier >= usableTotalBytes) return tier
        }
        return usableTotalBytes
    }

    private data class AppEntry(
        val packageName: String,
        val appName: String,
        val isSystem: Boolean,
        val apkBytes: Long,
        val dataBytes: Long,
        val cacheBytes: Long,
        val totalBytes: Long,
        val iconPath: String
    )

    private fun cacheAppIcon(context: Context, pm: PackageManager, app: ApplicationInfo): String {
        return try {
            val iconDir = File(context.cacheDir, "app_icons").apply { mkdirs() }
            val target = File(iconDir, "${app.packageName}.webp")
            if (target.exists() && target.length() > 0L) return target.absolutePath
            val drawable = pm.getApplicationIcon(app)
            val bitmap = Bitmap.createBitmap(64, 64, Bitmap.Config.ARGB_8888)
            val canvas = Canvas(bitmap)
            drawable.setBounds(0, 0, 64, 64)
            drawable.draw(canvas)
            FileOutputStream(target).use { out ->
                val format = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
                    Bitmap.CompressFormat.WEBP_LOSSY
                } else {
                    @Suppress("DEPRECATION")
                    Bitmap.CompressFormat.WEBP
                }
                bitmap.compress(format, 78, out)
            }
            bitmap.recycle()
            target.absolutePath
        } catch (_: Exception) {
            ""
        }
    }

    private fun fallbackApkBytes(app: ApplicationInfo): Long {
        var bytes = try {
            app.publicSourceDir?.let { File(it).length() } ?: 0L
        } catch (_: Exception) {
            0L
        }
        val splits = app.splitPublicSourceDirs
        if (splits != null) {
            for (split in splits) {
                try {
                    bytes += File(split).length()
                } catch (_: Exception) {
                    // Ignore unreadable split path.
                }
            }
        }
        return bytes.coerceAtLeast(0L)
    }

    fun collectDeviceStorageBreakdown(context: Context): JSObject {
        val stat = StatFs(Environment.getDataDirectory().absolutePath)
        val usableTotalBytes = stat.totalBytes.coerceAtLeast(0L)
        val freeBytes = stat.availableBytes.coerceAtLeast(0L)
        val actualUsedBytes = (usableTotalBytes - freeBytes).coerceAtLeast(0L)
        val physicalTotalBytes = inferPhysicalFlashTierBytes(usableTotalBytes)
        val systemPartitionBytes = (physicalTotalBytes - usableTotalBytes).coerceAtLeast(0L)
        val usageStatsGranted = hasUsageStatsPermission(context)

        val pm = context.packageManager
        val installedApps = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            pm.getInstalledApplications(PackageManager.ApplicationInfoFlags.of(PackageManager.GET_META_DATA.toLong()))
        } else {
            @Suppress("DEPRECATION")
            pm.getInstalledApplications(PackageManager.GET_META_DATA)
        }

        val storageStats = if (usageStatsGranted && Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            context.getSystemService(Context.STORAGE_STATS_SERVICE) as? StorageStatsManager
        } else {
            null
        }
        val userHandle = Process.myUserHandle()

        var userAppsTotalBytes = 0L
        var userAppsApkBytes = 0L
        var userAppsDataBytes = 0L
        var userAppsCacheBytes = 0L
        var userAppCount = 0
        var systemAppsTotalBytes = 0L
        var systemAppsCacheBytes = 0L
        var systemAppCount = 0
        val appEntries = ArrayList<AppEntry>()

        for (app in installedApps) {
            val isSystem = ((app.flags and ApplicationInfo.FLAG_SYSTEM) != 0) &&
                ((app.flags and ApplicationInfo.FLAG_UPDATED_SYSTEM_APP) == 0)
            var apkBytes: Long
            var dataBytes = 0L
            var cacheBytes = 0L

            if (storageStats != null && Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                try {
                    val s = storageStats.queryStatsForPackage(
                        StorageManager.UUID_DEFAULT,
                        app.packageName,
                        userHandle
                    )
                    apkBytes = s.appBytes.coerceAtLeast(0L)
                    cacheBytes = s.cacheBytes.coerceAtLeast(0L)
                    dataBytes = (s.dataBytes - s.cacheBytes).coerceAtLeast(0L)
                } catch (_: Exception) {
                    apkBytes = fallbackApkBytes(app)
                }
            } else {
                apkBytes = fallbackApkBytes(app)
            }

            val totalBytes = apkBytes + dataBytes + cacheBytes
            if (totalBytes <= 0L) continue

            val appName = try {
                pm.getApplicationLabel(app).toString().ifBlank { app.packageName }
            } catch (_: Exception) {
                app.packageName
            }

            if (isSystem) {
                systemAppsTotalBytes += totalBytes
                systemAppsCacheBytes += cacheBytes
                systemAppCount += 1
            } else {
                userAppsTotalBytes += totalBytes
                userAppsApkBytes += apkBytes
                userAppsDataBytes += dataBytes
                userAppsCacheBytes += cacheBytes
                userAppCount += 1
            }

            appEntries.add(
                AppEntry(
                    packageName = app.packageName,
                    appName = appName,
                    isSystem = isSystem,
                    apkBytes = apkBytes,
                    dataBytes = dataBytes,
                    cacheBytes = cacheBytes,
                    totalBytes = totalBytes,
                    iconPath = cacheAppIcon(context, pm, app)
                )
            )
        }

        appEntries.sortByDescending { it.totalBytes }
        val appsJson = JSArray()
        for (entry in appEntries) {
            appsJson.put(JSObject().apply {
                put("packageName", entry.packageName)
                put("appName", entry.appName)
                put("isSystem", entry.isSystem)
                put("apkBytes", entry.apkBytes)
                put("dataBytes", entry.dataBytes)
                put("cacheBytes", entry.cacheBytes)
                put("totalBytes", entry.totalBytes)
                put("iconPath", entry.iconPath)
            })
        }

        return JSObject().apply {
            put("usableTotalBytes", usableTotalBytes)
            put("physicalTotalBytes", physicalTotalBytes)
            put("systemPartitionBytes", systemPartitionBytes)
            put("actualUsedBytes", actualUsedBytes)
            put("freeBytes", freeBytes)
            put("usageStatsGranted", usageStatsGranted)
            put("userAppsTotalBytes", userAppsTotalBytes)
            put("userAppsApkBytes", userAppsApkBytes)
            put("userAppsDataBytes", userAppsDataBytes)
            put("userAppsCacheBytes", userAppsCacheBytes)
            put("userAppCount", userAppCount)
            put("systemAppsTotalBytes", systemAppsTotalBytes)
            put("systemAppsCacheBytes", systemAppsCacheBytes)
            put("systemAppCount", systemAppCount)
            put("totalAppCacheBytes", userAppsCacheBytes + systemAppsCacheBytes)
            put("apps", appsJson)
        }
    }
}
