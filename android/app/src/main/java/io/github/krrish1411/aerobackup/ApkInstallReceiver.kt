package io.github.krrish1411.aerobackup

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.pm.PackageInstaller
import android.os.Build

/**
 * Receives `PackageInstaller.Session` commit callbacks and launches Android's
 * system install confirmation dialog when `STATUS_PENDING_USER_ACTION` is emitted.
 */
class ApkInstallReceiver : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent) {
        val status = intent.getIntExtra(
            PackageInstaller.EXTRA_STATUS,
            PackageInstaller.STATUS_FAILURE
        )
        val sessionId = intent.getIntExtra(PackageInstaller.EXTRA_SESSION_ID, -1)
        if (status == PackageInstaller.STATUS_PENDING_USER_ACTION) {
            val confirmIntent = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
                intent.getParcelableExtra(Intent.EXTRA_INTENT, Intent::class.java)
            } else {
                @Suppress("DEPRECATION")
                intent.getParcelableExtra(Intent.EXTRA_INTENT)
            }
            if (confirmIntent != null) {
                confirmIntent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                try {
                    context.startActivity(confirmIntent)
                } catch (_: Exception) {
                    SplitApkInstaller.notifySessionComplete(sessionId, PackageInstaller.STATUS_FAILURE)
                }
            } else {
                SplitApkInstaller.notifySessionComplete(sessionId, PackageInstaller.STATUS_FAILURE)
            }
        } else {
            SplitApkInstaller.notifySessionComplete(sessionId, status)
        }
    }
}
