package com.clipmate.downloader

/**
 * Pure naming rules for MediaStore publication.
 *
 * MediaProvider only allows certain top-level directories per collection. An
 * audio insert whose `RELATIVE_PATH` starts with `Movies/...` (the video
 * setting) throws `IllegalArgumentException`, which used to fail every
 * audio-only download after its bytes had already transferred. Keeping the
 * rules here makes them unit-testable without an Android runtime.
 */
internal object MediaPaths {
  const val DEFAULT_FOLDER = "Download/ClipMate"
  const val VIDEO_FOLDER = "Download/ClipMate/Video"
  const val AUDIO_FOLDER = "Download/ClipMate/Audio"

  /**
   * Top-level directories the `audio` collection accepts. Anything else is
   * remapped under `Music/` so a video folder in Settings cannot block an
   * audio save.
   */
  private val AUDIO_TOP_LEVEL = setOf(
    "Music",
    "Podcasts",
    "Audiobooks",
    "Ringtones",
    "Alarms",
    "Notifications",
    "Recordings",
    "Download",
    "Downloads",
  )

  fun mimeFor(extension: String, audioOnly: Boolean): String =
    if (audioOnly) audioMimeFor(extension) else videoMimeFor(extension)

  fun videoMimeFor(extension: String): String = when (extension.lowercase()) {
    "mkv" -> "video/x-matroska"
    "webm" -> "video/webm"
    "3gp" -> "video/3gpp"
    "mov" -> "video/quicktime"
    "m4a" -> "audio/mp4"
    "mp3" -> "audio/mpeg"
    "opus" -> "audio/ogg"
    "ogg" -> "audio/ogg"
    "aac" -> "audio/aac"
    "wav" -> "audio/wav"
    else -> "video/mp4"
  }

  fun audioMimeFor(extension: String): String = when (extension.lowercase()) {
    "m4a", "mp4", "m4b" -> "audio/mp4"
    "mp3" -> "audio/mpeg"
    "opus", "ogg", "oga" -> "audio/ogg"
    "aac" -> "audio/aac"
    "wav" -> "audio/wav"
    "flac" -> "audio/flac"
    "webm" -> "audio/webm"
    "mkv" -> "audio/x-matroska"
    else -> "audio/mpeg"
  }

  fun relativePath(requested: String, audioOnly: Boolean): String =
    if (audioOnly) audioRelativePath(requested) else videoRelativePath(requested)

  /** True when the path targets the public Downloads collection. */
  fun isDownloadsPath(path: String): Boolean {
    val top = normalize(path).substringBefore('/').lowercase()
    return top == "download" || top == "downloads"
  }

  /** Default/custom base folder -> video subfolder for videos. */
  fun videoRelativePath(requested: String): String {
    val cleaned = normalize(requested)
    if (cleaned.isEmpty() || isDefaultBase(cleaned)) return VIDEO_FOLDER

    // If user already picked a specific Video/Audio subfolder, keep the video one.
    if (cleaned.endsWith("/Audio", ignoreCase = true)) {
      return cleaned.dropLast("/Audio".length) + "/Video"
    }
    if (cleaned.endsWith("/Video", ignoreCase = true)) return cleaned

    // Old default was Movies/ClipMate.
    if (cleaned.equals("Movies/ClipMate", ignoreCase = true)) return VIDEO_FOLDER

    // Custom base folder: keep files under .../ClipMate/Video.
    if (cleaned.substringAfterLast('/').equals("ClipMate", ignoreCase = true)) {
      return "$cleaned/Video"
    }

    return cleaned
  }

  /** Default/custom base folder -> audio subfolder for audio. */
  fun audioRelativePath(requested: String): String {
    val cleaned = normalize(requested)
    if (cleaned.isEmpty() || isDefaultBase(cleaned)) return AUDIO_FOLDER

    if (cleaned.endsWith("/Video", ignoreCase = true)) {
      return cleaned.dropLast("/Video".length) + "/Audio"
    }
    if (cleaned.endsWith("/Audio", ignoreCase = true)) return cleaned

    // Old default was Movies/ClipMate.
    if (cleaned.equals("Movies/ClipMate", ignoreCase = true)) return AUDIO_FOLDER

    // Custom base folder: keep files under .../ClipMate/Audio.
    if (cleaned.substringAfterLast('/').equals("ClipMate", ignoreCase = true)) {
      return "$cleaned/Audio"
    }

    val top = cleaned.substringBefore('/')
    val rest = cleaned.substringAfter('/', "").trim('/')
    val canonical = AUDIO_TOP_LEVEL.firstOrNull { it.equals(top, ignoreCase = true) }
      ?: return if (rest.isEmpty()) AUDIO_FOLDER else "Music/$rest"

    return if (rest.isEmpty()) "$canonical/ClipMate/Audio" else "$canonical/$rest"
  }

  private fun isDefaultBase(path: String): Boolean {
    val p = path.trim('/').lowercase()
    return p == "downloads/clipmate" || p == "download/clipmate"
  }

  private fun normalize(requested: String): String =
    requested.trim().trim('/').replace('\\', '/')
}
