package com.clipmate.downloader

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.Context
import android.content.Intent
import android.content.pm.ServiceInfo
import android.os.IBinder
import java.util.concurrent.atomic.AtomicBoolean

/**
 * Keeps active downloads alive when the app moves to the background and posts
 * progress on the `downloads` notification channel (docs/ANDROID_INTEGRATION.md §7).
 *
 * `minSdk` is 29 (ADR-014), so `NotificationChannel` and `FOREGROUND_SERVICE_TYPE_DATA_SYNC`
 * are unconditionally available.
 */
internal class DownloadForegroundService : Service() {
  companion object {
    const val CHANNEL_ID = "downloads"
    const val CHANNEL_NAME = "Downloads"
    const val NOTIFICATION_ID = 4101

    const val ACTION_START = "com.clipmate.downloader.action.START"
    const val ACTION_CANCEL = "com.clipmate.downloader.action.CANCEL"

    const val EXTRA_JOB_ID = "jobId"
    const val EXTRA_TITLE = "title"

    private val running = AtomicBoolean(false)

    @Volatile
    var cancelHandler: ((String?) -> Unit)? = null

    @Volatile
    var timeoutHandler: (() -> Unit)? = null

    fun start(context: Context, jobId: String, title: String) {
      val intent = Intent(context, DownloadForegroundService::class.java).apply {
        action = ACTION_START
        putExtra(EXTRA_JOB_ID, jobId)
        putExtra(EXTRA_TITLE, title)
      }
      runCatching {
        context.startForegroundService(intent)
      }
    }

    fun update(
      context: Context,
      activeCount: Int,
      jobId: String?,
      title: String,
      progress: Int?,
      status: String,
    ) {
      if (activeCount <= 0) {
        stop(context)
        return
      }
      if (!running.get()) {
        // Service may have been stopped by cancel action; restart for remaining jobs.
        start(context, jobId ?: "", title)
      }
      val manager = context.getSystemService(NotificationManager::class.java) ?: return
      ensureChannel(manager)
      val notification = buildNotification(
        context = context,
        activeCount = activeCount,
        jobId = jobId,
        title = title,
        progress = progress,
        status = status,
      )
      runCatching {
        manager.notify(NOTIFICATION_ID, notification)
      }
    }

    fun stop(context: Context) {
      running.set(false)
      runCatching {
        val manager = context.getSystemService(NotificationManager::class.java)
        manager?.cancel(NOTIFICATION_ID)
      }
      runCatching {
        context.stopService(Intent(context, DownloadForegroundService::class.java))
      }
    }

    fun notifyResult(context: Context, title: String, body: String, success: Boolean) {
      val manager = context.getSystemService(NotificationManager::class.java) ?: return
      val channelId = "download-results-native"
      if (manager.getNotificationChannel(channelId) == null) {
        val channel = NotificationChannel(
          channelId,
          "Download results",
          NotificationManager.IMPORTANCE_DEFAULT,
        ).apply {
          description = "Completed or failed downloads"
        }
        manager.createNotificationChannel(channel)
      }
      val iconName = if (success) "notification_success" else "notification_error"
      val smallIcon = context.resources.getIdentifier(iconName, "drawable", context.packageName)
        .takeIf { it != 0 }
        ?: context.resources.getIdentifier("notification_logo", "drawable", context.packageName).takeIf { it != 0 }
        ?: context.applicationInfo.icon
      val notification = Notification.Builder(context, channelId)
        .setSmallIcon(smallIcon)
        .setContentTitle(title)
        .setContentText(body)
        .setAutoCancel(true)
        .build()
      runCatching {
        // Remove active download/progress notification before showing result.
        manager.cancel(NOTIFICATION_ID)
        manager.notify((System.currentTimeMillis() % Int.MAX_VALUE).toInt(), notification)
      }
    }

    private fun ensureChannel(manager: NotificationManager) {
      if (manager.getNotificationChannel(CHANNEL_ID) != null) return
      val channel = NotificationChannel(
        CHANNEL_ID,
        CHANNEL_NAME,
        NotificationManager.IMPORTANCE_LOW,
      ).apply {
        description = "Active video downloads"
        setShowBadge(false)
      }
      manager.createNotificationChannel(channel)
    }

    private fun buildNotification(
      context: Context,
      activeCount: Int,
      jobId: String?,
      title: String,
      progress: Int?,
      status: String,
    ): Notification {
            val statusText = when {
        activeCount > 1 -> "$activeCount downloads active"
        status == "merging" -> "Processing media..."
        status == "finalizing" -> "Saving to gallery..."
        status == "queued" -> "Queued..."
        progress != null -> "Downloading $progress%"
        else -> "Downloading..."
      }
      val iconName = when (status) {
        "completed", "success" -> "notification_success"
        "failed", "error", "cancelled" -> "notification_error"
        else -> "notification_logo"
      }
      val smallIcon = context.resources.getIdentifier(iconName, "drawable", context.packageName)
        .takeIf { it != 0 }
        ?: context.resources.getIdentifier("notification_logo", "drawable", context.packageName).takeIf { it != 0 }
        ?: context.applicationInfo.icon
      val builder = Notification.Builder(context, CHANNEL_ID)
        .setSmallIcon(smallIcon)
        .setContentTitle(title.ifBlank { "ClipMate" })
        .setContentText(statusText)
        .setOngoing(true)
        .setOnlyAlertOnce(true)
        .setCategory(Notification.CATEGORY_PROGRESS)

      if (progress != null && status == "downloading") {
        builder.setProgress(100, progress.coerceIn(0, 100), false)
      } else {
        builder.setProgress(0, 0, true)
      }

      context.packageManager.getLaunchIntentForPackage(context.packageName)?.let { launchIntent ->
        val openPending = PendingIntent.getActivity(
          context,
          0,
          launchIntent,
          PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
        )
        builder.setContentIntent(openPending)
      }

      val cancelIntent = Intent(context, DownloadForegroundService::class.java).apply {
        action = ACTION_CANCEL
        if (jobId != null) putExtra(EXTRA_JOB_ID, jobId)
      }
      val cancelPending = PendingIntent.getService(
        context,
        1,
        cancelIntent,
        PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
      )
      builder.addAction(
        Notification.Action.Builder(null, "Cancel", cancelPending).build(),
      )

      return builder.build()
    }
  }

  override fun onBind(intent: Intent?): IBinder? = null

  override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
    when (intent?.action) {
      ACTION_CANCEL -> {
        val jobId = intent.getStringExtra(EXTRA_JOB_ID)
        cancelHandler?.invoke(jobId)
        // Remove foreground notification immediately; remaining active jobs will recreate it.
        running.set(false)
        runCatching {
          val manager = getSystemService(NotificationManager::class.java)
          manager?.cancel(NOTIFICATION_ID)
        }
        stopForeground(STOP_FOREGROUND_REMOVE)
        stopSelf()
        return START_NOT_STICKY
      }
      ACTION_START, null -> {
        val jobId = intent?.getStringExtra(EXTRA_JOB_ID)
        val title = intent?.getStringExtra(EXTRA_TITLE) ?: "ClipMate"
        val manager = getSystemService(NotificationManager::class.java)
        if (manager != null) {
          ensureChannel(manager)
        }
        val notification = buildNotification(
          context = this,
          activeCount = 1,
          jobId = jobId,
          title = title,
          progress = null,
          status = "queued",
        )
        running.set(true)
        startForeground(
          NOTIFICATION_ID,
          notification,
          ServiceInfo.FOREGROUND_SERVICE_TYPE_DATA_SYNC,
        )
      }
    }
    return START_NOT_STICKY
  }

  override fun onTimeout(startId: Int, fgsType: Int) {
    // API 35+ dataSync FGS time limit reached; cancel active work cleanly.
    timeoutHandler?.invoke()
    running.set(false)
    stopForeground(STOP_FOREGROUND_REMOVE)
    stopSelf(startId)
  }

  override fun onDestroy() {
    running.set(false)
    stopForeground(STOP_FOREGROUND_REMOVE)
    super.onDestroy()
  }
}
