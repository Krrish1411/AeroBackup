package io.github.krrish1411.aerobackup

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.Context
import android.content.Intent
import android.content.pm.ServiceInfo
import android.os.Build
import android.os.IBinder
import androidx.core.app.NotificationCompat
import java.util.concurrent.Executors

/**
 * Foreground `dataSync` service keeping backup, verify, extract, and scanner jobs
 * alive when the Android screen turns off or OEM battery managers throttle WebView.
 */
class AeroBackupService : Service() {

    private val executor = Executors.newSingleThreadExecutor()
    private val cancelExecutor = Executors.newSingleThreadExecutor()

    override fun onCreate() {
        super.onCreate()
        ensureChannel()
    }

    override fun onBind(intent: Intent?): IBinder? = null

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        when (intent?.action) {
            ACTION_CANCEL -> {
                val jobId = intent.getStringExtra(EXTRA_JOB_ID) ?: activeJobs.keys.firstOrNull()
                if (!jobId.isNullOrEmpty() && AeroCoreNative.isLoaded) {
                    cancelExecutor.execute {
                        AeroCoreNative.nativeCancelJob(jobId)
                    }
                }
                return START_NOT_STICKY
            }
            ACTION_START -> {
                val jobId = intent.getStringExtra(EXTRA_JOB_ID) ?: "job-${System.currentTimeMillis()}"
                val title = intent.getStringExtra(EXTRA_TITLE) ?: "AeroBackup working…"
                activeJobs[jobId] = title
                val notification = buildNotification(title, 0, jobId)
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                    startForeground(
                        NOTIFICATION_ID,
                        notification,
                        ServiceInfo.FOREGROUND_SERVICE_TYPE_DATA_SYNC
                    )
                } else {
                    startForeground(NOTIFICATION_ID, notification)
                }

                val task = pendingTasks.remove(jobId)
                if (task != null) {
                    executor.execute {
                        try {
                            task()
                        } finally {
                            activeJobs.remove(jobId)
                            if (activeJobs.isEmpty()) {
                                stopForeground(STOP_FOREGROUND_REMOVE)
                                stopSelf()
                            }
                        }
                    }
                } else {
                    activeJobs.remove(jobId)
                    if (activeJobs.isEmpty()) {
                        stopForeground(STOP_FOREGROUND_REMOVE)
                        stopSelf(startId)
                    }
                }
            }
        }
        return START_NOT_STICKY
    }

    override fun onDestroy() {
        cancelExecutor.shutdownNow()
        executor.shutdownNow()
        super.onDestroy()
    }

    private fun ensureChannel() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            val manager = getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
            if (manager.getNotificationChannel(CHANNEL_ID) == null) {
                val channel = NotificationChannel(
                    CHANNEL_ID,
                    "AeroBackup Jobs",
                    NotificationManager.IMPORTANCE_LOW
                ).apply {
                    description = "Silent ongoing progress for backup, verify, and restore jobs"
                    setSound(null, null)
                    enableVibration(false)
                }
                manager.createNotificationChannel(channel)
            }
        }
    }

    private fun buildNotification(title: String, percent: Int, jobId: String): Notification {
        val cancelIntent = Intent(this, AeroBackupService::class.java).apply {
            action = ACTION_CANCEL
            putExtra(EXTRA_JOB_ID, jobId)
        }
        val cancelPending = PendingIntent.getService(
            this,
            jobId.hashCode(),
            cancelIntent,
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )

        return NotificationCompat.Builder(this, CHANNEL_ID)
            .setContentTitle(title)
            .setContentText(if (percent > 0) "$percent% complete" else "Preparing…")
            .setSmallIcon(R.mipmap.ic_launcher)
            .setOngoing(true)
            .setSilent(true)
            .setProgress(100, percent.coerceIn(0, 100), percent == 0)
            .addAction(0, "Cancel", cancelPending)
            .build()
    }

    companion object {
        const val CHANNEL_ID = "aerobackup_jobs"
        const val NOTIFICATION_ID = 4107
        const val ACTION_START = "io.github.krrish1411.aerobackup.ACTION_START_JOB"
        const val ACTION_CANCEL = "io.github.krrish1411.aerobackup.ACTION_CANCEL_JOB"
        const val EXTRA_JOB_ID = "extra_job_id"
        const val EXTRA_TITLE = "extra_title"

        private val activeJobs = java.util.concurrent.ConcurrentHashMap<String, String>()

        private val pendingTasks = java.util.concurrent.ConcurrentHashMap<String, () -> Unit>()

        fun enqueueJob(context: Context, jobId: String, title: String, work: () -> Unit) {
            pendingTasks[jobId] = work
            val intent = Intent(context, AeroBackupService::class.java).apply {
                action = ACTION_START
                putExtra(EXTRA_JOB_ID, jobId)
                putExtra(EXTRA_TITLE, title)
            }
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                context.startForegroundService(intent)
            } else {
                context.startService(intent)
            }
        }

        fun updateNotificationProgress(context: Context, jobId: String, title: String, percent: Int) {
            if (!activeJobs.containsKey(jobId)) return
            val manager = context.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
            val cancelIntent = Intent(context, AeroBackupService::class.java).apply {
                action = ACTION_CANCEL
                putExtra(EXTRA_JOB_ID, jobId)
            }
            val cancelPending = PendingIntent.getService(
                context,
                jobId.hashCode(),
                cancelIntent,
                PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
            )
            val clamped = percent.coerceIn(0, 100)
            val notification = NotificationCompat.Builder(context, CHANNEL_ID)
                .setContentTitle(title)
                .setContentText("$clamped% complete")
                .setSmallIcon(R.mipmap.ic_launcher)
                .setOngoing(true)
                .setSilent(true)
                .setProgress(100, clamped, false)
                .addAction(0, "Cancel", cancelPending)
                .build()
            manager.notify(NOTIFICATION_ID, notification)
        }
    }
}
