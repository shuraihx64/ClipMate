package com.clipmate.downloader

import com.arthenica.ffmpegkit.FFmpegKit
import com.arthenica.ffmpegkit.FFmpegKitConfig
import com.arthenica.ffmpegkit.ReturnCode
import java.io.File
import java.util.concurrent.CountDownLatch
import java.util.concurrent.TimeUnit

internal data class RemuxOptions(
  val chaptersFile: File? = null,
  val subtitleFile: File? = null,
  val thumbnailFile: File? = null,
  val title: String? = null,
  val artist: String? = null,
  val comment: String? = null,
  /**
   * Output video-stream index the attached picture will occupy: `1` when the
   * source already has a video stream, `0` for audio-only files.
   */
  val thumbnailIndex: Int = 1,
) {
  val hasExtras: Boolean
    get() = chaptersFile != null ||
      subtitleFile != null ||
      thumbnailFile != null ||
      !title.isNullOrBlank() ||
      !artist.isNullOrBlank() ||
      !comment.isNullOrBlank()

  fun withoutThumbnail(): RemuxOptions = copy(thumbnailFile = null)

  fun withoutSubtitles(): RemuxOptions = copy(subtitleFile = null)

  fun withoutChapters(): RemuxOptions = copy(chaptersFile = null)

  fun withoutTags(): RemuxOptions = copy(title = null, artist = null, comment = null)
}

/**
 * FFmpeg remuxing/post-processing.
 *
 * `-c copy` is deliberate. Re-encoding on a phone is slow and would silently
 * lower quality, so when the streams cannot live in the requested container the
 * caller falls back to MKV instead.
 */
internal object Remuxer {
  private const val TIMEOUT_MINUTES = 10L

  /** `null` when the current ABI does not ship FFmpeg. */
  fun version(): String? {
    return try {
      val v = FFmpegKitConfig.getFFmpegVersion()?.takeIf { it.isNotBlank() }
      // Some builds report no version string even though FFmpeg is bundled.
      v ?: "bundled"
    } catch (t: Throwable) {
      // UnsatisfiedLinkError on an ABI the AAR does not cover (x86_64).
      null
    }
  }

  /** @throws EngineException MERGE_FAILED with the tail of FFmpeg's output. */
  fun merge(video: File, audio: File, output: File, options: RemuxOptions = RemuxOptions()) {
    val args = mutableListOf(
      "-y",
      "-hide_banner",
      "-loglevel", "error",
      "-i", video.absolutePath,
      "-i", audio.absolutePath,
    )
    var nextInput = 2
    var chaptersInput: Int? = null
    var subtitleInput: Int? = null
    var thumbnailInput: Int? = null

    options.chaptersFile?.takeIf { it.exists() }?.let {
      // The demuxer has no reliable extension; be explicit instead of relying
      // on probe detection inside the bundled FFmpeg build.
      args += listOf("-f", "ffmetadata", "-i", it.absolutePath)
      chaptersInput = nextInput++
    }
    options.subtitleFile?.takeIf { it.exists() }?.let {
      args += listOf("-i", it.absolutePath)
      subtitleInput = nextInput++
    }
    options.thumbnailFile?.takeIf { it.exists() }?.let {
      args += listOf("-i", it.absolutePath)
      thumbnailInput = nextInput++
    }

    args += listOf("-map", "0:v:0", "-map", "1:a:0")
    subtitleInput?.let { args += listOf("-map", "$it:0?") }
    thumbnailInput?.let { args += listOf("-map", "$it:0") }
    // Chapters come from the ffmetadata input. Global metadata is left alone so
    // the chapter pass cannot wipe the tags copied from the media streams.
    chaptersInput?.let { args += listOf("-map_chapters", "$it") }

    args += listOf("-c:v", "copy", "-c:a", "copy")
    subtitleInput?.let {
      val ext = output.extension.lowercase()
      args += listOf("-c:s", if (ext == "mp4" || ext == "m4v" || ext == "mov") "mov_text" else "copy")
    }
    thumbnailInput?.let { addAttachedPicture(args, options) }
    addMetadata(args, options)

    args += output.absolutePath
    execute(args.toTypedArray(), "combining the streams")
  }

  /** Remux/copy a single file, optionally embedding chapters/metadata/assets. */
  fun remux(input: File, output: File, options: RemuxOptions = RemuxOptions()) {
    val args = mutableListOf(
      "-y",
      "-hide_banner",
      "-loglevel", "error",
      "-i", input.absolutePath,
    )
    var nextInput = 1
    var chaptersInput: Int? = null
    var subtitleInput: Int? = null
    var thumbnailInput: Int? = null

    options.chaptersFile?.takeIf { it.exists() }?.let {
      args += listOf("-f", "ffmetadata", "-i", it.absolutePath)
      chaptersInput = nextInput++
    }
    options.subtitleFile?.takeIf { it.exists() }?.let {
      args += listOf("-i", it.absolutePath)
      subtitleInput = nextInput++
    }
    options.thumbnailFile?.takeIf { it.exists() }?.let {
      args += listOf("-i", it.absolutePath)
      thumbnailInput = nextInput++
    }

    val ext = output.extension.lowercase()
    val audioOnlyOutput = ext in setOf("mp3", "m4a", "aac", "wav", "flac", "ogg", "opus")

    // For audio outputs, map only audio from source when attaching our own
    // thumbnail to avoid duplicate/competing cover-art video streams.
    if (audioOnlyOutput && thumbnailInput != null) {
      args += listOf("-map", "0:a?")
    } else {
      args += listOf("-map", "0")
    }
    subtitleInput?.let { args += listOf("-map", "$it:0?") }
    thumbnailInput?.let { args += listOf("-map", "$it:0") }
    chaptersInput?.let { args += listOf("-map_chapters", "$it") }

    args += listOf("-c", "copy")
    subtitleInput?.let {
      args += listOf("-c:s", if (ext == "mp4" || ext == "m4v" || ext == "mov") "mov_text" else "copy")
    }
    thumbnailInput?.let { addAttachedPicture(args, options, audioOnlyOutput) }
    addMetadata(args, options)
    if (ext == "mp3") {
      args += listOf("-id3v2_version", "3")
    }

    args += output.absolutePath
    execute(args.toTypedArray(), "processing the file")
  }

  /**
   * Attached artwork is re-encoded to MJPEG instead of copied: yt-dlp often
   * saves the thumbnail as WebP and both the MP4 and Matroska muxers reject
   * WebP cover art with `-c copy`. That failure used to abort the whole
   * chapter/metadata pass. The media streams are still copied untouched.
   */
  private fun addAttachedPicture(
    args: MutableList<String>,
    options: RemuxOptions,
    audioOnlyOutput: Boolean = false,
  ) {
    val index = options.thumbnailIndex.coerceAtLeast(0)
    args += listOf(
      "-c:v:$index", "mjpeg",
      "-disposition:v:$index", "attached_pic",
    )
    if (audioOnlyOutput) {
      // Helps some players/taggers recognize the embedded cover art.
      args += listOf("-metadata:s:v", "title=Album cover", "-metadata:s:v", "comment=Cover (front)")
    }
  }

  private fun addMetadata(args: MutableList<String>, options: RemuxOptions) {
    options.title?.takeIf { it.isNotBlank() }?.let {
      args += listOf("-metadata", "title=$it")
    }
    options.artist?.takeIf { it.isNotBlank() }?.let {
      args += listOf("-metadata", "artist=$it")
    }
    options.comment?.takeIf { it.isNotBlank() }?.let {
      args += listOf("-metadata", "comment=$it")
    }
  }

  private fun execute(arguments: Array<String>, action: String) {
    val done = CountDownLatch(1)
    var failure: String? = null

    try {
      FFmpegKit.executeWithArgumentsAsync(arguments) { session ->
        if (!ReturnCode.isSuccess(session.returnCode)) {
          failure = session.failStackTrace?.take(600)
            ?: session.output?.takeLast(600)
            ?: "FFmpeg exited with ${session.returnCode}"
        }
        done.countDown()
      }
    } catch (t: Throwable) {
      throw EngineException("MERGE_UNAVAILABLE", "FFmpeg is not available on this device.")
    }

    val finished = done.await(TIMEOUT_MINUTES, TimeUnit.MINUTES)
    if (!finished) {
      throw EngineException("MERGE_FAILED", "FFmpeg timed out while $action.")
    }

    failure?.let { throw EngineException("MERGE_FAILED", it) }
  }
}
