package com.clipmate.downloader

import android.content.Context
import android.content.Intent
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

/**
 * Native side of `src/features/downloader/native`. Every method either returns
 * the exact JSON-shaped object the TypeScript Zod schemas expect, or throws an
 * [EngineException] carrying a shared error code.
 */
class ClipMateDownloaderModule : Module() {
  private lateinit var engine: PythonEngine

  override fun definition() = ModuleDefinition {
    Name("ClipMateDownloader")

    Events("onProgress", "onFinished", "onSharedUrl")

    OnCreate {
      engine = PythonEngine(requireContext()) { name, body -> sendEvent(name, body) }
    }

    OnNewIntent { intent ->
      extractSharedText(intent)?.let { shared ->
        sendEvent("onSharedUrl", mapOf("url" to shared))
      }
    }

    AsyncFunction("consumeSharedUrl") {
      val activity = appContext.currentActivity ?: return@AsyncFunction null
      val intent = activity.intent ?: return@AsyncFunction null
      val shared = extractSharedText(intent) ?: return@AsyncFunction null
      intent.removeExtra(Intent.EXTRA_TEXT)
      shared
    }

    AsyncFunction("probe") {
      engine.probe()
    }

    AsyncFunction("extract") { url: String ->
      engine.extract(url)
    }

    AsyncFunction("start") { request: Map<String, Any?> ->
      engine.start(parseRequest(request))
    }

    AsyncFunction("cancel") { jobId: String ->
      engine.cancel(jobId)
    }

    AsyncFunction("pause") { jobId: String ->
      engine.pause(jobId)
    }

    AsyncFunction("getJob") { jobId: String ->
      engine.getJob(jobId)
    }

    AsyncFunction("deleteVideo") { fileUri: String ->
      mapOf("deleted" to engine.deleteVideo(fileUri))
    }

    AsyncFunction("notifyResult") { title: String, body: String, success: Boolean ->
      DownloadForegroundService.notifyResult(requireContext(), title, body, success)
      null
    }

    OnDestroy {
      if (::engine.isInitialized) engine.shutdown()
    }
  }

  private fun requireContext(): Context {
    return requireNotNull(appContext.reactContext) {
      "React context is unavailable; the downloader module cannot start."
    }
  }

  private fun parseRequest(raw: Map<String, Any?>): Request {
    fun text(key: String): String? = (raw[key] as? String)?.trim()

    val jobId = text("jobId").orEmpty()
    val url = text("url").orEmpty()
    val videoFormatId = text("videoFormatId")?.takeIf { it.isNotEmpty() }
    val audioFormatId = text("audioFormatId")?.takeIf { it.isNotEmpty() }
    val container = text("container") ?: "mp4"
    val downloadLocation = text("downloadLocation")?.takeIf { it.isNotEmpty() } ?: "Movies/ClipMate"
    val title = text("title").orEmpty().ifBlank { "ClipMate video" }
    val uploader = text("uploader")?.takeIf { it.isNotEmpty() }
    val thumbnailUrl = text("thumbnailUrl")?.takeIf { it.isNotEmpty() }
    val webpageUrl = text("webpageUrl")?.takeIf { it.isNotEmpty() }
    val maxConcurrent = (raw["maxConcurrent"] as? Number)?.toInt() ?: 1
    val resumeBytes = (raw["resumeBytes"] as? Number)?.toDouble()?.coerceAtLeast(0.0) ?: 0.0
    val wifiOnly = (raw["wifiOnly"] as? Boolean) ?: false
    val downloadSubtitles = (raw["downloadSubtitles"] as? Boolean) ?: false
    val includeChapters = (raw["includeChapters"] as? Boolean) ?: true
    val embedMetadata = (raw["embedMetadata"] as? Boolean) ?: true
    val embedThumbnail = (raw["embedThumbnail"] as? Boolean) ?: false
    val chapters = (raw["chapters"] as? List<*>)?.mapNotNull { item ->
      val map = item as? Map<*, *> ?: return@mapNotNull null
      val start = (map["startTime"] as? Number)?.toDouble() ?: return@mapNotNull null
      val end = (map["endTime"] as? Number)?.toDouble() ?: return@mapNotNull null
      val chapterTitle = (map["title"] as? String)?.trim()?.takeIf { it.isNotEmpty() } ?: "Chapter"
      if (end <= start) return@mapNotNull null
      Chapter(startTime = start, endTime = end, title = chapterTitle.take(120))
    } ?: emptyList()

    return Request(
      jobId = jobId,
      url = url,
      videoFormatId = videoFormatId,
      audioFormatId = audioFormatId,
      container = container,
      downloadLocation = downloadLocation,
      title = title,
      uploader = uploader,
      thumbnailUrl = thumbnailUrl,
      webpageUrl = webpageUrl,
      maxConcurrent = maxConcurrent,
      resumeBytes = resumeBytes,
      wifiOnly = wifiOnly,
      downloadSubtitles = downloadSubtitles,
      includeChapters = includeChapters,
      embedMetadata = embedMetadata,
      embedThumbnail = embedThumbnail,
      chapters = chapters,
    )
  }

  private fun extractSharedText(intent: Intent): String? {
    if (intent.action != Intent.ACTION_SEND) return null
    val raw = intent.getStringExtra(Intent.EXTRA_TEXT)?.trim()?.takeIf { it.isNotEmpty() }
      ?: return null
    val urlMatch = Regex("""https?://\S+""").find(raw)
    return urlMatch?.value ?: raw
  }
}




