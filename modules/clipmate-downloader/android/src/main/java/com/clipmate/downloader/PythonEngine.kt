package com.clipmate.downloader

import android.content.Context
import android.net.ConnectivityManager
import android.net.NetworkCapabilities
import android.util.Log
import com.chaquo.python.PyObject
import com.chaquo.python.Python
import com.chaquo.python.android.AndroidPlatform
import org.json.JSONObject
import java.io.File
import java.util.concurrent.ConcurrentHashMap
import java.util.concurrent.Executors
import java.util.concurrent.Semaphore

internal data class Chapter(
  val startTime: Double,
  val endTime: Double,
  val title: String,
)

/** A validated start request from TypeScript. */
internal data class Request(
  val jobId: String,
  val url: String,
  val videoFormatId: String?,
  val audioFormatId: String?,
  val container: String,
  val downloadLocation: String = "Movies/ClipMate",
  val title: String,
  val uploader: String? = null,
  val thumbnailUrl: String? = null,
  val webpageUrl: String? = null,
  val maxConcurrent: Int,
  val wifiOnly: Boolean = false,
  val downloadSubtitles: Boolean = false,
  val includeChapters: Boolean = true,
  val embedMetadata: Boolean = true,
  val embedThumbnail: Boolean = false,
  val chapters: List<Chapter> = emptyList(),
)

/**
 * Owns the Python (yt-dlp) runtime and the lifecycle of every native job.
 *
 * One instance per module. `start()` returns as soon as the job is queued;
 * everything else happens on the worker pool. The in-memory [JobState] map is
 * what `getJob()` answers from, so a cold-start reconciliation can tell a
 * still-running job from one whose process died.
 */
internal class PythonEngine(
  private val context: Context,
  private val emit: (String, Map<String, Any?>) -> Unit,
) {
  private companion object {
    const val TAG = "ClipMateDownloader"
    const val MAX_REMEMBERED_JOBS = 32

    val RETRYABLE_CODES = setOf(
      "EXTRACT_FAILED",
      "MERGE_FAILED",
      "NETWORK_UNAVAILABLE",
      "RATE_LIMITED",
      "INTERRUPTED",
      "PUBLISH_FAILED",
      "UNKNOWN",
    )
  }

  private class JobState(
    val id: String,
    val title: String,
    val control: EngineControl,
  ) {
    @Volatile var status: String = "queued"
    @Volatile var downloadedBytes: Double = 0.0
    @Volatile var totalBytes: Double? = null
    @Volatile var finishedAt: Long = 0L
    @Volatile var lastNotifiedAt: Long = 0L
    @Volatile var pauseRequested: Boolean = false
  }

  init {
    DownloadForegroundService.cancelHandler = { targetJobId ->
      if (targetJobId != null) {
        cancel(targetJobId)
      } else {
        cancelAllActive()
      }
    }
    DownloadForegroundService.timeoutHandler = {
      cancelAllActive()
    }
  }

  private val executor = Executors.newFixedThreadPool(3) { runnable ->
    Thread(runnable, "clipmate-worker").apply { isDaemon = true }
  }

  private val jobs = ConcurrentHashMap<String, JobState>()
  private class AdjustableSemaphore(permits: Int) : Semaphore(permits, true) {
    fun shrink(permits: Int) {
      reducePermits(permits)
    }
  }

  private val gate = AdjustableSemaphore(1)
  private var configuredConcurrency = 1

  @Volatile private var python: Python? = null
  @Volatile private var pythonFailure: String? = null

  // region Probe / extract

  fun probe(): Map<String, Any?> {
    val info = callBridge("version")
    return mapOf(
      "pythonVersion" to info.optString("pythonVersion", "unknown"),
      "ytdlpVersion" to info.optString("ytdlpVersion", "unknown"),
      "ffmpegVersion" to Remuxer.version(),
    )
  }

  fun extract(url: String): Map<String, Any?> {
    val raw = try {
      bridge().callAttr("extract", url).toString()
    } catch (t: Throwable) {
      throw if (t is EngineException) t else EngineException(
        "EXTRACT_FAILED",
        t.message ?: "Extraction failed.",
      )
    }
    return Json.toMap(parseEnvelope(raw))
  }

  // endregion

  // region Jobs

  fun start(request: Request): Map<String, Any?> {
    validate(request)
    pruneIfNeeded()

    lateinit var state: JobState
    val control = EngineControl { json -> onPythonProgress(state, json) }
    state = JobState(request.jobId, request.title, control)

    val existing = jobs[request.jobId]
    if (existing != null) {
      if (existing.status in setOf("completed", "failed", "cancelled", "paused")) {
        jobs.remove(request.jobId, existing)
      } else {
        throw EngineException("DUPLICATE_JOB", "Job ${request.jobId} is already running.")
      }
    }
    if (jobs.putIfAbsent(request.jobId, state) != null) {
      throw EngineException("DUPLICATE_JOB", "Job ${request.jobId} is already running.")
    }

    configureConcurrency(request.maxConcurrent)
    state.status = "queued"
    DownloadForegroundService.start(context, request.jobId, request.title)

    executor.execute {
      runJob(state, request)
    }

    return mapOf("jobId" to request.jobId)
  }

  fun cancel(jobId: String) {
    jobs[jobId]?.control?.cancel()
  }

  fun pause(jobId: String) {
    val state = jobs[jobId] ?: return
    state.pauseRequested = true
    state.control.cancel()
  }

  fun getJob(jobId: String): Map<String, Any?>? {
    val state = jobs[jobId] ?: return null
    return mapOf("jobId" to state.id, "status" to state.status)
  }

  fun deleteVideo(fileUri: String): Boolean = MediaPublisher.delete(context, fileUri)

  private fun runJob(state: JobState, request: Request) {
    val tempDir = File(context.cacheDir, "downloads/${state.id}")
    val control = state.control

    gate.acquireUninterruptibly()
    try {
      if (control.isCancelled()) {
        finishCancelled(state)
        return
      }

      transition(state, "downloading", emitProgress = true)

      if (request.wifiOnly && !isOnUnmeteredWifi()) {
        throw EngineException(
          "NETWORK_UNAVAILABLE",
          "Wi-Fi is required by your settings.",
        )
      }

      val payload = JSONObject().apply {
        put("url", request.url)
        put("tempDir", tempDir.absolutePath)
        put("videoFormatId", request.videoFormatId)
        if (request.audioFormatId == null) {
          put("audioFormatId", JSONObject.NULL)
        } else {
          put("audioFormatId", request.audioFormatId)
        }
        put("downloadSubtitles", request.downloadSubtitles)
        put("includeChapters", request.includeChapters)
        put("embedMetadata", request.embedMetadata)
        put("embedThumbnail", request.embedThumbnail)
        put("chapters", org.json.JSONArray().apply {
          request.chapters.forEach { chapter ->
            put(JSONObject().apply {
              put("startTime", chapter.startTime)
              put("endTime", chapter.endTime)
              put("title", chapter.title)
            })
          }
        })
      }

      val data = try {
        bridge().callAttr("download", payload.toString(), control).toString().let(::parseEnvelope)
      } catch (t: Throwable) {
        throw if (t is EngineException) t else EngineException(
          "EXTRACT_FAILED",
          t.message ?: "The download failed.",
        )
      }

      val videoPath = data.optString("videoPath", "")
      if (videoPath.isBlank()) {
        throw EngineException("EXTRACT_FAILED", "The extractor produced no video stream.")
      }
      val audioPath = if (data.isNull("audioPath")) {
        null
      } else {
        data.optString("audioPath").ifBlank { null }
      }
      val subtitlePath = data.optString("subtitlePath", "").ifBlank { null }
      val thumbnailPath = data.optString("thumbnailPath", "").ifBlank { null }

      if (control.isCancelled()) {
        finishCancelled(state)
        return
      }

      val chaptersFile = if (request.includeChapters) writeChaptersFile(tempDir, request.chapters) else null
      val subtitleFile = if (request.downloadSubtitles) subtitlePath?.let(::File) else null
      val thumbnailFile = if (request.embedThumbnail) thumbnailPath?.let(::File) else null
      val remuxOptions = RemuxOptions(
        chaptersFile = chaptersFile,
        subtitleFile = subtitleFile,
        thumbnailFile = thumbnailFile,
        title = if (request.embedMetadata) request.title else null,
        artist = if (request.embedMetadata) request.uploader else null,
        comment = if (request.embedMetadata) request.webpageUrl ?: request.url else null,
      )
      val needsPostProcess = chaptersFile != null || subtitleFile != null || thumbnailFile != null || request.embedMetadata

      val output: File = if (audioPath != null) {
        transition(state, "merging", emitProgress = true)
        mergeWithFallback(request.container, File(videoPath), File(audioPath), tempDir, remuxOptions)
      } else {
        val source = File(videoPath)
        if (needsPostProcess) {
          transition(state, "merging", emitProgress = true)
          try {
            val remuxed = File(tempDir, "processed.${MediaPublisher.extensionOf(source)}")
            Remuxer.remux(source, remuxed, remuxOptions)
            validateOutput(remuxed)
            remuxed
          } catch (_: Throwable) {
            // Post-processing is best-effort; keep the downloaded file.
            source
          }
        } else {
          source
        }
      }

      if (control.isCancelled()) {
        finishCancelled(state)
        return
      }

      transition(state, "finalizing", emitProgress = true)

      val extension = MediaPublisher.extensionOf(output)
      val displayName = "${MediaPublisher.sanitizeName(request.title)}.$extension"
      val published = MediaPublisher.publish(
        context = context,
        jobId = state.id,
        source = output,
        displayName = displayName,
        extension = extension,
        downloadLocation = request.downloadLocation,
      )

      state.status = "completed"
      state.finishedAt = System.currentTimeMillis()
      emitFinished(state, outcome = "completed", file = published.toMap(), error = null)
    } catch (t: Throwable) {
      val error = if (t is EngineException) {
        t
      } else {
        EngineException("UNKNOWN", t.message ?: "Native failure.")
      }

      if (control.isCancelled()) {
        finishCancelled(state)
      } else {
        Log.w(TAG, "Job ${state.id} failed: ${error.code}")
        state.status = "failed"
        state.finishedAt = System.currentTimeMillis()
        emitFinished(
          state,
          outcome = "failed",
          file = null,
          error = errorMap(error.code, error.message ?: "Native failure."),
        )
      }
    } finally {
      runCatching { tempDir.deleteRecursively() }
      gate.release()
      syncForegroundService()
    }
  }

  /**
   * MP4 cannot hold every codec pair with `-c copy`; when it fails the same
   * streams are remuxed into MKV rather than re-encoded.
   */
  private fun mergeWithFallback(
    container: String,
    video: File,
    audio: File,
    tempDir: File,
    options: RemuxOptions = RemuxOptions(),
  ): File {
    val first = File(tempDir, "merged.$container")
    try {
      Remuxer.merge(video, audio, first, options)
      validateOutput(first)
      return first
    } catch (cause: EngineException) {
      // If extras caused failure, try plain merge first so download still completes.
      val hasExtras = options.chaptersFile != null || options.subtitleFile != null || options.thumbnailFile != null || options.title != null || options.artist != null || options.comment != null
      if (hasExtras) {
        try {
          val plain = File(tempDir, "merged.plain.$container")
          Remuxer.merge(video, audio, plain, RemuxOptions())
          validateOutput(plain)
          return plain
        } catch (_: Throwable) {
          // fall through
        }
      }
      if (container == "mp4") {
        val fallback = File(tempDir, "merged.mkv")
        Remuxer.merge(video, audio, fallback, if (hasExtras) options else RemuxOptions())
        validateOutput(fallback)
        return fallback
      }
      throw cause
    }
  }

  private fun validateOutput(file: File) {
    if (!file.exists() || file.length() <= 0L) {
      throw EngineException("MERGE_FAILED", "FFmpeg produced no output file.")
    }
  }

  private fun writeChaptersFile(tempDir: File, chapters: List<Chapter>): File? {
    if (chapters.isEmpty()) return null
    val file = File(tempDir, "chapters.ffmetadata")
    val sb = StringBuilder()
    sb.append(";FFMETADATA1\n")
    for (chapter in chapters) {
      val startMs = (chapter.startTime * 1000).toLong().coerceAtLeast(0)
      val endMs = (chapter.endTime * 1000).toLong().coerceAtLeast(startMs + 1)
      val title = chapter.title
        .replace("\\", "\\\\")
        .replace("=", "\\=")
        .replace(";", "\\;")
        .replace("#", "\\#")
        .replace("\n", " ")
      sb.append("[CHAPTER]\n")
      sb.append("TIMEBASE=1/1000\n")
      sb.append("START=").append(startMs).append('\n')
      sb.append("END=").append(endMs).append('\n')
      sb.append("title=").append(title).append('\n')
    }
    file.writeText(sb.toString())
    return file
  }

  private fun finishCancelled(state: JobState) {
    if (state.pauseRequested) {
      state.status = "paused"
      state.finishedAt = System.currentTimeMillis()
      emit("onProgress", progressMap(state, "paused", speed = null, eta = null))
      emitFinished(
        state,
        outcome = "cancelled",
        file = null,
        error = errorMap("INTERRUPTED", "Download paused."),
      )
      return
    }
    state.status = "cancelled"
    state.finishedAt = System.currentTimeMillis()
    emitFinished(
      state,
      outcome = "cancelled",
      file = null,
      error = errorMap("CANCELLED", "Cancelled by the user."),
    )
  }

  // endregion

  // region Events

  private fun onPythonProgress(state: JobState, json: String) {
    val parsed = runCatching { JSONObject(json) }.getOrNull() ?: return

    state.downloadedBytes = parsed.optDouble("downloadedBytes", state.downloadedBytes)
    if (!parsed.isNull("totalBytes")) {
      state.totalBytes = parsed.optDouble("totalBytes", 0.0)
    }

    emit(
      "onProgress",
      progressMap(
        state = state,
        status = "downloading",
        speed = if (parsed.isNull("speedBytesPerSecond")) {
          null
        } else {
          parsed.optDouble("speedBytesPerSecond")
        },
        eta = if (parsed.isNull("etaSeconds")) null else parsed.optDouble("etaSeconds"),
      ),
    )

    val now = System.currentTimeMillis()
    if (now - state.lastNotifiedAt >= 500L) {
      state.lastNotifiedAt = now
      val total = state.totalBytes
      val percent = if (total != null && total > 0.0) {
        ((state.downloadedBytes / total) * 100.0).toInt().coerceIn(0, 100)
      } else {
        null
      }
      DownloadForegroundService.update(
        context = context,
        activeCount = activeJobCount(),
        jobId = state.id,
        title = state.title,
        progress = percent,
        status = "downloading",
      )
    }
  }

  private fun transition(state: JobState, status: String, emitProgress: Boolean) {
    state.status = status
    if (emitProgress) {
      emit("onProgress", progressMap(state, status, speed = null, eta = null))
      DownloadForegroundService.update(
        context = context,
        activeCount = activeJobCount(),
        jobId = state.id,
        title = state.title,
        progress = null,
        status = status,
      )
    }
  }

  private fun progressMap(
    state: JobState,
    status: String,
    speed: Double?,
    eta: Double?,
  ): Map<String, Any?> = mapOf(
    "jobId" to state.id,
    "status" to status,
    "downloadedBytes" to state.downloadedBytes,
    "totalBytes" to state.totalBytes,
    "speedBytesPerSecond" to speed,
    "etaSeconds" to eta,
  )

  private fun emitFinished(
    state: JobState,
    outcome: String,
    file: Map<String, Any?>?,
    error: Map<String, Any?>?,
  ) {
    emit(
      "onFinished",
      mapOf(
        "jobId" to state.id,
        "outcome" to outcome,
        "file" to file,
        "error" to error,
      ),
    )
  }

  private fun errorMap(code: String, message: String): Map<String, Any?> = mapOf(
    "code" to code,
    "message" to message,
    "retryable" to (code in RETRYABLE_CODES),
  )

  // endregion

  // region Plumbing

  private fun bridge(): PyObject {
    val runtime = python ?: startPython()
    return runtime.getModule("clipmate.bridge")
  }

  @Synchronized
  private fun startPython(): Python {
    python?.let { return it }
    pythonFailure?.let { throw EngineException("ENGINE_UNAVAILABLE", it) }

    return try {
      if (!Python.isStarted()) {
        Python.start(AndroidPlatform(context.applicationContext))
      }
      Python.getInstance().also { python = it }
    } catch (t: Throwable) {
      val reason = t.message ?: t.javaClass.simpleName
      pythonFailure = "The Python runtime failed to start: $reason"
      throw EngineException("ENGINE_UNAVAILABLE", pythonFailure!!)
    }
  }

  private fun callBridge(function: String): JSONObject {
    val raw = try {
      bridge().callAttr(function).toString()
    } catch (t: Throwable) {
      throw if (t is EngineException) t else EngineException(
        "ENGINE_UNAVAILABLE",
        t.message ?: "The Python bridge is unavailable.",
      )
    }
    return parseEnvelope(raw)
  }

  /** Every bridge function returns `{ok, data}` or `{ok, error}`. */
  private fun parseEnvelope(raw: String): JSONObject {
    val outer = runCatching { JSONObject(raw) }.getOrElse {
      throw EngineException("UNKNOWN", "The engine returned malformed JSON.")
    }

    if (outer.optBoolean("ok", false)) {
      return outer.optJSONObject("data") ?: JSONObject()
    }

    val error = outer.optJSONObject("error")
    val code = error?.optString("code", "UNKNOWN")?.takeIf { it.isNotBlank() } ?: "UNKNOWN"
    val message = error?.optString("message", "Native failure") ?: "Native failure"
    throw EngineException(code, message)
  }

  @Synchronized
  private fun configureConcurrency(limit: Int) {
    val desired = limit.coerceIn(1, 3)
    val delta = desired - configuredConcurrency
    if (delta > 0) gate.release(delta)
    if (delta < 0) gate.shrink(-delta)
    configuredConcurrency = desired
  }

  private fun pruneIfNeeded() {
    if (jobs.size < MAX_REMEMBERED_JOBS) return
    val terminal = jobs.values
      .filter { it.status == "completed" || it.status == "failed" || it.status == "cancelled" }
      .sortedBy { it.finishedAt }
    terminal.take(8).forEach { jobs.remove(it.id) }
  }

  private fun validate(request: Request) {
    if (request.jobId.isBlank()) throw EngineException("UNKNOWN", "Missing job id.")
    if (request.url.isBlank()) throw EngineException("INVALID_URL", "Missing URL.")
    if (request.videoFormatId.isNullOrBlank() && request.audioFormatId.isNullOrBlank()) {
      throw EngineException("EXTRACT_FAILED", "Missing format id.")
    }
    if (request.container !in setOf("mp4", "mkv", "m4a")) {
      throw EngineException("UNKNOWN", "Unsupported container ${request.container}.")
    }
  }
  private fun isOnUnmeteredWifi(): Boolean {
    val cm = context.getSystemService(ConnectivityManager::class.java) ?: return false
    val network = cm.activeNetwork ?: return false
    val caps = cm.getNetworkCapabilities(network) ?: return false
    return caps.hasTransport(NetworkCapabilities.TRANSPORT_WIFI) ||
      caps.hasCapability(NetworkCapabilities.NET_CAPABILITY_NOT_METERED)
  }

  private fun activeJobCount(): Int =
    jobs.values.count { it.status !in setOf("completed", "failed", "cancelled") }

  private fun syncForegroundService() {
    if (activeJobCount() == 0) {
      DownloadForegroundService.stop(context)
    }
  }

  private fun cancelAllActive() {
    jobs.values
      .filter { it.status !in setOf("completed", "failed", "cancelled") }
      .forEach { it.control.cancel() }
  }

  fun shutdown() {
    DownloadForegroundService.cancelHandler = null
    DownloadForegroundService.timeoutHandler = null
    DownloadForegroundService.stop(context)
    executor.shutdownNow()
    jobs.clear()
  }

  // endregion
}
