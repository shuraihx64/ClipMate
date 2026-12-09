package com.grabber.downloader

import android.content.Context
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

/**
 * Native side of `src/features/downloader/native`. Every method either returns
 * the exact JSON-shaped object the TypeScript Zod schemas expect, or throws an
 * [EngineException] carrying a shared error code.
 */
class GrabberDownloaderModule : Module() {
  private lateinit var engine: PythonEngine

  override fun definition() = ModuleDefinition {
    Name("GrabberDownloader")

    Events("onProgress", "onFinished")

    OnCreate {
      engine = PythonEngine(requireContext()) { name, body -> sendEvent(name, body) }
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

    AsyncFunction("getJob") { jobId: String ->
      engine.getJob(jobId)
    }

    AsyncFunction("deleteVideo") { fileUri: String ->
      mapOf("deleted" to engine.deleteVideo(fileUri))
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
    val videoFormatId = text("videoFormatId").orEmpty()
    val audioFormatId = text("audioFormatId")?.takeIf { it.isNotEmpty() }
    val container = text("container") ?: "mp4"
    val title = text("title").orEmpty().ifBlank { "Grabber video" }
    val maxConcurrent = (raw["maxConcurrent"] as? Number)?.toInt() ?: 1

    return Request(
      jobId = jobId,
      url = url,
      videoFormatId = videoFormatId,
      audioFormatId = audioFormatId,
      container = container,
      title = title,
      maxConcurrent = maxConcurrent,
    )
  }
}
