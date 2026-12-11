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
import java.util.Locale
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
      downloadedBytes: Double? = null,
      totalBytes: Double? = null,
      speedBytesPerSecond: Double? = null,
      etaSeconds: Double? = null,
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
        downloadedBytes = downloadedBytes,
        totalBytes = totalBytes,
        speedBytesPerSecond = speedBytesPerSecond,
        etaSeconds = etaSeconds,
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

    /**
     * Same human formatting as `src/lib/utils/format.ts`, so the notification and
     * the card never disagree about what "1.5 MB" means.
     */
    private val BYTE_UNITS = arrayOf("B", "KB", "MB", "GB", "TB")

    private fun formatBytes(bytes: Double?): String? {
      if (bytes == null || !bytes.isFinite() || bytes < 0) return null
      if (bytes < 1024) return "${Math.round(bytes)} B"

      var value = bytes
      var unitIndex = 0
      while (value >= 1024 && unitIndex < BYTE_UNITS.lastIndex) {
        value /= 1024
        unitIndex += 1
      }

      val decimals = when {
        value >= 100 -> 0
        value >= 10 -> 1
        else -> 2
      }
      return String.format(Locale.US, "%.${decimals}f %s", value, BYTE_UNITS[unitIndex])
    }

    private fun formatSpeed(bytesPerSecond: Double?): String? =
      formatBytes(bytesPerSecond)?.let { "$it/s" }

    private fun formatEta(seconds: Double?): String? {
      if (seconds == null || !seconds.isFinite() || seconds < 0) return null
      val total = Math.round(seconds)
      if (total < 60) return "${total}s left"
      val minutes = total / 60
      val rest = total % 60
      if (minutes < 60) return "${minutes}m ${rest}s left"
      return "${minutes / 60}h ${minutes % 60}m left"
    }

    private fun buildNotification(
      context: Context,
      activeCount: Int,
      jobId: String?,
      title: String,
      progress: Int?,
      status: String,
      downloadedBytes: Double? = null,
      totalBytes: Double? = null,
      speedBytesPerSecond: Double? = null,
      etaSeconds: Double? = null,
    ): Notification {
      // Mirror the download card: "12.3 MB of 45.6 MB (27%)" plus "2.3 MB/s · 1m 12s left".
      // A multi-job notification keeps the aggregate message instead of one job's numbers.
      val transferred = if (downloadedBytes != null && downloadedBytes > 0) {
        formatBytes(downloadedBytes)
      } else {
        null
      }
      val total = formatBytes(totalBytes)
      val byteLine = when {
        transferred == null -> null
        total == null -> "$transferred downloaded"
        progress != null -> "$transferred of $total ($progress%)"
        else -> "$transferred of $total"
      }
      val detailLine = if (activeCount <= 1 && status == "downloading") {
        listOfNotNull(formatSpeed(speedBytesPerSecond), formatEta(etaSeconds)).joinToString(" · ")
      } else {
        ""
      }
      val statusText = when {
        activeCount > 1 -> "$activeCount downloads active"
        status == "merging" -> "Processing media..."
        status == "finalizing" -> "Saving to gallery..."
        status == "queued" -> "Queued..."
        byteLine != null -> byteLine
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

      if (detailLine.isNotEmpty()) {
        // Long lines get ellipsised when collapsed, so the expanded view repeats
        // both lines in full, exactly like the card's meta row.
        builder.setSubText(detailLine)
        builder.setStyle(Notification.BigTextStyle().bigText("$statusText\n$detailLine"))
      }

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
