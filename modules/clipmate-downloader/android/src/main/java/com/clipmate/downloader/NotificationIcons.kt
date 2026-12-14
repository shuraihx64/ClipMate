package com.clipmate.downloader

/**
 * Notification small icons. The drawables live in
 * `android/app/src/main/res/drawable/notification_*.xml` and are monochrome so the
 * system can tint them: tick for success, cross for failure, exclamation for a
 * caution (a cancelled download), and the ClipMate mark for anything else.
 */
internal object NotificationIcons {
  const val SUCCESS = "notification_success"
  const val ERROR = "notification_error"
  const val WARNING = "notification_warning"
  const val LOGO = "notification_logo"

  /** Icon for a posted result notification. Accepts both kind and status spellings. */
  fun forResult(kind: String): String = when (kind) {
    "success", "completed" -> SUCCESS
    "warning", "cancelled", "interrupted", "paused" -> WARNING
    "error", "failed" -> ERROR
    else -> LOGO
  }

  /** Icon for the ongoing progress notification. */
  fun forStatus(status: String): String = when (status) {
    "completed", "success" -> SUCCESS
    "failed", "error" -> ERROR
    "cancelled", "paused", "interrupted" -> WARNING
    else -> LOGO
  }
}
