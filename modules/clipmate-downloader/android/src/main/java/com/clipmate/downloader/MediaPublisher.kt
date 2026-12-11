package com.clipmate.downloader

import android.content.ContentValues
import android.content.Context
import android.media.MediaMetadataRetriever
import android.net.Uri
import android.provider.MediaStore
import java.io.File

/**
 * Publishes a finished temporary file into the user's gallery
 * (Movies/ClipMate) through MediaStore.
 *
 * Scoped storage on API 29+ needs no permission for files the app owns, and
 * `IS_PENDING` keeps a half-copied file invisible to other apps.
 */
internal object MediaPublisher {
  private const val RELATIVE_PATH = "Movies/ClipMate"

  data class Published(
    val jobId: String,
    val fileUri: String,
    val displayName: String,
    val fileSize: Long,
    val fileExtension: String,
    val resolution: String?,
    val codec: String?,
  ) {
    fun toMap(): Map<String, Any?> = mapOf(
      "jobId" to jobId,
      "fileUri" to fileUri,
      "displayName" to displayName,
      "fileSize" to fileSize.toDouble(),
      "fileExtension" to fileExtension,
      "resolution" to resolution,
      "codec" to codec,
    )
  }

  fun extensionOf(path: File): String =
    path.extension.lowercase().ifBlank { "mp4" }

  fun mimeFor(extension: String): String = when (extension.lowercase()) {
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

  fun publish(
    context: Context,
    jobId: String,
    source: File,
    displayName: String,
    extension: String,
    downloadLocation: String = "Movies/ClipMate",
  ): Published {
    val resolver = context.contentResolver
    val mime = mimeFor(extension)
    val isAudio = mime.startsWith("audio/")
    val collection = if (isAudio) {
      MediaStore.Audio.Media.EXTERNAL_CONTENT_URI
    } else {
      MediaStore.Video.Media.EXTERNAL_CONTENT_URI
    }
    val relativePath = downloadLocation.ifBlank { if (isAudio) "Music/ClipMate" else "Movies/ClipMate" }

    val values = ContentValues().apply {
      put(MediaStore.MediaColumns.DISPLAY_NAME, displayName)
      put(MediaStore.MediaColumns.MIME_TYPE, mime)
      put(MediaStore.MediaColumns.RELATIVE_PATH, relativePath)
      put(MediaStore.MediaColumns.IS_PENDING, 1)
    }

    val uri: Uri = try {
      resolver.insert(collection, values)
    } catch (t: Throwable) {
      null
    } ?: throw EngineException("PUBLISH_FAILED", "MediaStore refused a new video entry.")

    try {
      val out = resolver.openOutputStream(uri)
        ?: throw EngineException("PUBLISH_FAILED", "MediaStore did not open an output stream.")

      out.use { stream ->
        source.inputStream().use { input -> input.copyTo(stream, DEFAULT_BUFFER_SIZE) }
      }

      val clear = ContentValues().apply {
        put(MediaStore.Video.Media.IS_PENDING, 0)
      }
      resolver.update(uri, clear, null, null)
    } catch (t: Throwable) {
      runCatching { resolver.delete(uri, null, null) }
      if (t is EngineException) throw t
      throw EngineException("PUBLISH_FAILED", t.message ?: "Could not write the video.")
    }

    // `length` is UNKNOWN_LENGTH (-1) on some providers; the source file we
    // just copied is the authoritative size in that case.
    val resolved = resolver.openAssetFileDescriptor(uri, "r")?.use { it.length } ?: -1L
    val size = if (resolved > 0) resolved else source.length()
    if (size <= 0L) {
      runCatching { resolver.delete(uri, null, null) }
      throw EngineException("PUBLISH_FAILED", "The published video has no content.")
    }

    val (resolution, codec) = probe(context, uri)

    return Published(
      jobId = jobId,
      fileUri = uri.toString(),
      displayName = displayName,
      fileSize = size,
      fileExtension = extension,
      resolution = resolution,
      codec = codec,
    )
  }

  /**
   * Width, height and codec read from the published file itself, so the row
   * records what was actually saved rather than what extraction predicted.
   */
  private fun probe(context: Context, uri: Uri): Pair<String?, String?> {
    val retriever = MediaMetadataRetriever()
    return try {
      retriever.setDataSource(context, uri)
      val width = retriever.extractMetadata(MediaMetadataRetriever.METADATA_KEY_VIDEO_WIDTH)
        ?.toIntOrNull()
      val height = retriever.extractMetadata(MediaMetadataRetriever.METADATA_KEY_VIDEO_HEIGHT)
        ?.toIntOrNull()
      val mime = retriever.extractMetadata(MediaMetadataRetriever.METADATA_KEY_MIMETYPE)

      val resolution = if (width != null && height != null) "${width}x$height" else null
      resolution to codecName(mime)
    } catch (t: Throwable) {
      null to null
    } finally {
      runCatching { retriever.release() }
    }
  }

  private fun codecName(mime: String?): String? = when (mime) {
    null -> null
    "video/avc" -> "h264"
    "video/hevc" -> "hevc"
    "video/x-vnd.on2.vp9" -> "vp9"
    "video/av01" -> "av1"
    "video/mp4v-es" -> "mpeg4"
    else -> mime
  }

  /** Removes a published video. `false` when it is already gone. */
  fun delete(context: Context, fileUri: String): Boolean {
    val uri = Uri.parse(fileUri)
    if (uri.scheme == "file") {
      val file = File(uri.path ?: return false)
      return file.exists() && file.delete()
    }
    return try {
      context.contentResolver.delete(uri, null, null) > 0
    } catch (t: Throwable) {
      false
    }
  }

  fun sanitizeName(raw: String): String {
    val cleaned = raw
      .replace(Regex("[\\\\/:*?\"<>|\\p{Cntrl}]"), " ")
      .replace(Regex("\\s+"), " ")
      .trim()
      .take(80)
      .trimEnd('.', ' ')

    return cleaned.ifBlank { "ClipMate video" }
  }
}


