package com.grabber.downloader

import com.arthenica.ffmpegkit.FFmpegKit
import com.arthenica.ffmpegkit.FFmpegKitConfig
import com.arthenica.ffmpegkit.ReturnCode
import java.io.File
import java.util.concurrent.CountDownLatch
import java.util.concurrent.TimeUnit

/**
 * The only FFmpeg use in the app: remuxing a video-only and an audio-only
 * stream into one file.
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
      FFmpegKitConfig.getFFmpegVersion()?.takeIf { it.isNotBlank() }
    } catch (t: Throwable) {
      // UnsatisfiedLinkError on an ABI the AAR does not cover (x86_64).
      null
    }
  }

  /** @throws EngineException MERGE_FAILED with the tail of FFmpeg's output. */
  fun merge(video: File, audio: File, output: File) {
    val arguments = arrayOf(
      "-y",
      "-hide_banner",
      "-loglevel", "error",
      "-i", video.absolutePath,
      "-i", audio.absolutePath,
      "-map", "0:v:0",
      "-map", "1:a:0",
      "-c", "copy",
      output.absolutePath,
    )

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
      throw EngineException("MERGE_FAILED", "FFmpeg timed out while combining the streams.")
    }

    failure?.let { throw EngineException("MERGE_FAILED", it) }

    if (!output.exists() || output.length() <= 0L) {
      throw EngineException("MERGE_FAILED", "FFmpeg produced no output file.")
    }
  }
}
