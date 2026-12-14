package com.clipmate.downloader

import android.content.ContentValues
import android.content.Context
import android.media.MediaMetadataRetriever
import android.net.Uri
import android.provider.MediaStore
import java.io.File

/**
 * Publishes a finished temporary file through MediaStore.
 *
 * Default saves go to the public Downloads collection under
 * `Download/ClipMate/Video` or `Download/ClipMate/Audio` (see `MediaPaths`).
 * Scoped storage on API 29+ needs no permission for files the app owns, and
 * `IS_PENDING` keeps a half-copied file invisible to other apps.
 */
internal object MediaPublisher {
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

  fun publish(
    context: Context,
    jobId: String,
    source: File,
    displayName: String,
    extension: String,
    downloadLocation: String = MediaPaths.VIDEO_FOLDER,
    audioOnly: Boolean = false,
  ): Published {
    val resolver = context.contentResolver
    val mime = MediaPaths.mimeFor(extension, audioOnly)
    val relativePath = MediaPaths.relativePath(downloadLocation, audioOnly)

    // Save under the public Downloads collection when the target lives in
    // Downloads/ (the default). The Audio/Video collections surface items as
    // Music/Movies and often reject a Downloads/ relative path, which is why
    // saves were landing in Movies/Music instead of the Downloads folder.
    val downloadsTarget = MediaPaths.isDownloadsPath(relativePath)
    val collection = when {
      downloadsTarget -> MediaStore.Downloads.EXTERNAL_CONTENT_URI
      audioOnly -> MediaStore.Audio.Media.EXTERNAL_CONTENT_URI
      else -> MediaStore.Video.Media.EXTERNAL_CONTENT_URI
    }

    val values = ContentValues().apply {
      put(MediaStore.MediaColumns.DISPLAY_NAME, displayName)
      put(MediaStore.MediaColumns.MIME_TYPE, mime)
      put(MediaStore.MediaColumns.RELATIVE_PATH, relativePath)
      put(MediaStore.MediaColumns.IS_PENDING, 1)
    }

    // Prefer the requested path, then fall back within the same user-visible
    // location. A Downloads target must never fall back to Movies/Music.
    val candidates = linkedSetOf<String>().apply {
      add(relativePath)
      add("$relativePath/")
      if (downloadsTarget) {
        add(if (audioOnly) MediaPaths.AUDIO_FOLDER else MediaPaths.VIDEO_FOLDER)
        add(if (audioOnly) "${MediaPaths.AUDIO_FOLDER}/" else "${MediaPaths.VIDEO_FOLDER}/")
        add("Download/ClipMate")
        add("Download/ClipMate/")
        add("Downloads/")
        add("Downloads")
        add("Download/")
        add("Download")
      } else {
        // Legacy/custom non-Downloads locations keep the media-collection fallbacks.
        add(if (audioOnly) "Music/ClipMate" else "Movies/ClipMate")
        add(if (audioOnly) "Music/ClipMate/" else "Movies/ClipMate/")
        add(if (audioOnly) "Music/" else "Movies/")
        add(if (audioOnly) "Music" else "Movies")
      }
    }

    var lastFailure: Throwable? = null
    var uri: Uri? = null
    for (candidate in candidates) {
      if (candidate.isBlank()) continue
      val row = ContentValues(values).apply {
        put(MediaStore.MediaColumns.RELATIVE_PATH, candidate)
      }
      uri = try {
        resolver.insert(collection, row)
      } catch (t: Throwable) {
        lastFailure = t
        null
      }
      if (uri != null) break
    }
    val actualUri = uri ?: throw EngineException(
      "PUBLISH_FAILED",
      "MediaStore refused a new ${if (audioOnly) "audio" else "video"} entry (tried $relativePath): " +
        (lastFailure?.message ?: "no entry returned"),
    )
    try {
      val out = resolver.openOutputStream(actualUri)
        ?: throw EngineException("PUBLISH_FAILED", "MediaStore did not open an output stream.")

      out.use { stream ->
        source.inputStream().use { input -> input.copyTo(stream, DEFAULT_BUFFER_SIZE) }
      }

      val clear = ContentValues().apply {
        put(MediaStore.MediaColumns.IS_PENDING, 0)
      }
      resolver.update(actualUri, clear, null, null)
    } catch (t: Throwable) {
      runCatching { resolver.delete(actualUri, null, null) }
      if (t is EngineException) throw t
      throw EngineException("PUBLISH_FAILED", t.message ?: "Could not write the downloaded file.")
    }

    // `length` is UNKNOWN_LENGTH (-1) on some providers; the source file we
    // just copied is the authoritative size in that case.
    val resolved = resolver.openAssetFileDescriptor(actualUri, "r")?.use { it.length } ?: -1L
    val size = if (resolved > 0) resolved else source.length()
    if (size <= 0L) {
      runCatching { resolver.delete(actualUri, null, null) }
      throw EngineException("PUBLISH_FAILED", "The published file has no content.")
    }

    val (resolution, codec) = probe(context, actualUri, audioOnly)

    return Published(
      jobId = jobId,
      fileUri = actualUri.toString(),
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
  private fun probe(context: Context, uri: Uri, audioOnly: Boolean): Pair<String?, String?> {
    val retriever = MediaMetadataRetriever()
    return try {
      retriever.setDataSource(context, uri)
      val width = retriever.extractMetadata(MediaMetadataRetriever.METADATA_KEY_VIDEO_WIDTH)
        ?.toIntOrNull()
      val height = retriever.extractMetadata(MediaMetadataRetriever.METADATA_KEY_VIDEO_HEIGHT)
        ?.toIntOrNull()
      val mime = retriever.extractMetadata(MediaMetadataRetriever.METADATA_KEY_MIMETYPE)

      // Cover art on an audio file reports as a video track; it is not a
      // resolution anyone should see on an audio row.
      val resolution = if (!audioOnly && width != null && height != null) "${width}x$height" else null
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
    "audio/mp4a-latm" -> "aac"
    "audio/mpeg" -> "mp3"
    "audio/opus" -> "opus"
    "audio/vorbis", "audio/x-vorbis" -> "vorbis"
    "audio/flac", "audio/x-flac" -> "flac"
    else -> mime
  }

  /** Removes a published file. `false` when it is already gone. */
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

  fun sanitizeName(raw: String, fallback: String = "ClipMate video"): String {
    val cleaned = raw
      .replace(Regex("[\\\\/:*?\"<>|\\p{Cntrl}]"), " ")
      .replace(Regex("\\s+"), " ")
      .trim()
      .take(80)
      .trimEnd('.', ' ')

    return cleaned.ifBlank { fallback }
  }
}


