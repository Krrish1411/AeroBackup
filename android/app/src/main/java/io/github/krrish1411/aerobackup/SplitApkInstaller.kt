package io.github.krrish1411.aerobackup

import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.content.pm.PackageInstaller
import android.os.Build
import java.io.File
import java.io.FileInputStream
import java.util.concurrent.ConcurrentHashMap
import java.util.concurrent.CountDownLatch
import java.util.concurrent.TimeUnit
import java.util.concurrent.atomic.AtomicInteger

/**
 * Tier 1 Split-APK installer using Android `PackageInstaller.Session`.
 * Groups `base.apk` + `split_*.apk` per parent package folder and awaits each
 * OS install confirmation sequentially via `CountDownLatch`.
 */
object SplitApkInstaller {
    private const val IO_BUF = 64 * 1024
    private const val INSTALL_TIMEOUT_SECS = 90L
    private val reqCounter = AtomicInteger(5100)
    private val pendingLatches = ConcurrentHashMap<Int, CountDownLatch>()
    private val sessionResults = ConcurrentHashMap<Int, Boolean>()

    fun notifySessionComplete(sessionId: Int, status: Int) {
        if (sessionId == -1) return
        sessionResults[sessionId] = status == PackageInstaller.STATUS_SUCCESS
        pendingLatches.remove(sessionId)?.countDown()
    }

    fun groupApkFilesByBundle(apkPaths: List<String>): List<List<File>> {
        val grouped = LinkedHashMap<String, MutableList<File>>()
        for (raw in apkPaths) {
            if (raw.isBlank()) continue
            val file = File(raw)
            if (!file.exists() || !file.isFile || !file.name.endsWith(".apk", ignoreCase = true)) {
                continue
            }
            val key = file.parentFile?.absolutePath ?: file.absolutePath
            grouped.getOrPut(key) { ArrayList() }.add(file)
        }
        return grouped.values.map { list ->
            list.sortedWith(compareBy({ !it.name.equals("base.apk", ignoreCase = true) }, { it.name }))
        }
    }

    fun installBundleWithSession(context: Context, apkFiles: List<File>): Boolean {
        if (apkFiles.isEmpty()) return false
        val installer = context.packageManager.packageInstaller
        val totalBytes = apkFiles.sumOf { it.length() }
        val params = PackageInstaller.SessionParams(PackageInstaller.SessionParams.MODE_FULL_INSTALL).apply {
            if (totalBytes > 0L) setSize(totalBytes)
        }

        var sessionId = -1
        return try {
            sessionId = installer.createSession(params)
            val session = installer.openSession(sessionId)
            try {
                val buf = ByteArray(IO_BUF)
                for (file in apkFiles) {
                    session.openWrite(file.name, 0, file.length()).use { out ->
                        FileInputStream(file).use { input ->
                            while (true) {
                                val read = input.read(buf)
                                if (read <= 0) break
                                out.write(buf, 0, read)
                            }
                        }
                        session.fsync(out)
                    }
                }
                val latch = CountDownLatch(1)
                pendingLatches[sessionId] = latch
                val callbackIntent = Intent(context, ApkInstallReceiver::class.java).apply {
                    putExtra(PackageInstaller.EXTRA_SESSION_ID, sessionId)
                }
                val flags = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
                    PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_MUTABLE
                } else {
                    PendingIntent.FLAG_UPDATE_CURRENT
                }
                val pending = PendingIntent.getBroadcast(
                    context,
                    reqCounter.incrementAndGet(),
                    callbackIntent,
                    flags
                )
                session.commit(pending.intentSender)
                session.close()
                latch.await(INSTALL_TIMEOUT_SECS, TimeUnit.SECONDS)
                val ok = sessionResults.remove(sessionId) ?: false
                pendingLatches.remove(sessionId)
                ok
            } finally {
                try {
                    session.close()
                } catch (_: Exception) {
                    // Already closed before awaiting confirmation.
                }
            }
        } catch (_: Exception) {
            if (sessionId != -1) {
                try {
                    installer.abandonSession(sessionId)
                } catch (_: Exception) {
                    // Ignore abandon errors.
                }
            }
            false
        }
    }
}
