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
  /** Bytes persisted for a resume/retry; seeds live progress only. */
  val resumeBytes: Double = 0.0,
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

    pruneStaleTempDirs()

    lateinit var state: JobState
    val control = EngineControl { json -> onPythonProgress(state, json) }
    state = JobState(request.jobId, request.title, control)
    // Keep the UI at the persisted byte count until Python reports the real
    // on-disk total; otherwise the first progress event would show 0%.
    state.downloadedBytes = request.resumeBytes

    val existing = jobs[request.jobId]
    if (existing != null) {
      if (existing.status in setOf("completed", "failed", "cancelled", "paused")) {
        jobs.remove(request.jobId, existing)
      } else if (existing.pauseRequested) {
        // Pause flips the flag before the Python worker has finished unwinding.
        // A fast Resume must wait for that worker instead of racing it, or the
        // new attempt would be rejected as a duplicate while the old one is
        // still closing its partial files.
        val deadline = System.currentTimeMillis() + 5_000
        while (
          jobs[request.jobId] === existing &&
          existing.status !in setOf("paused", "cancelled", "failed", "completed") &&
          System.currentTimeMillis() < deadline
        ) {
          try {
            Thread.sleep(25)
          } catch (_: InterruptedException) {
            break
          }
        }
        if (
          jobs[request.jobId] === existing &&
          existing.status !in setOf("paused", "cancelled", "failed", "completed")
        ) {
          throw EngineException("DUPLICATE_JOB", "Job ${request.jobId} is still stopping.")
        }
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
    val state = jobs[jobId]
    state?.control?.cancel()
    // A paused/failed job has no live worker, so nothing else would clean the
    // partial files it kept for Resume. An active job is cleaned by its own
    // `finally` once the cooperative cancel unwinds.
    if (state != null && state.status in setOf("paused", "failed", "cancelled", "completed")) {
      runCatching {
        File(context.cacheDir, "downloads/$jobId").deleteRecursively()
      }
    }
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
    // A failed job keeps its partial streams for Retry. A pause is recognised
    // through `state.pauseRequested`, so the partial files survive too.
    var keepTempDir = false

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

      val videoPath = data.optString("videoPath", "").ifBlank { null }
      val audioPath = if (data.isNull("audioPath")) {
        null
      } else {
        data.optString("audioPath").ifBlank { null }
      }
      val subtitlePath = data.optString("subtitlePath", "").ifBlank { null }
      val thumbnailPath = data.optString("thumbnailPath", "").ifBlank { null }
      // Trust the requested stream shape, not just whatever paths came back.
      // An audio-only request must never take the merge path even if an
      // unexpected video file exists in the temp dir.
      val hasVideo = request.videoFormatId != null && videoPath != null

      // Audio-only selections have no video stream; the audio file is the
      // finished media and must still go through the extras pass.
      val primaryPath = if (hasVideo) videoPath else (audioPath ?: videoPath)
      if (primaryPath == null) {
        throw EngineException("EXTRACT_FAILED", "The extractor produced no media stream.")
      }

      if (control.isCancelled()) {
        finishCancelled(state)
        return
      }

      val chaptersFile = if (request.includeChapters) writeChaptersFile(tempDir, request.chapters) else null
      // Subtitles are meaningless on an audio-only file and can fail the muxer.
      val subtitleFile = if (request.downloadSubtitles && hasVideo) subtitlePath?.let(::File) else null
      val thumbnailFile = if (request.embedThumbnail) thumbnailPath?.let(::File) else null
      val remuxOptions = RemuxOptions(
        chaptersFile = chaptersFile,
        subtitleFile = subtitleFile,
        thumbnailFile = thumbnailFile,
        title = if (request.embedMetadata) request.title else null,
        artist = if (request.embedMetadata) request.uploader else null,
        comment = if (request.embedMetadata) request.webpageUrl ?: request.url else null,
        // With `-map 0`, an audio-only source maps the cover art as the first
        // video stream; a video source keeps it after the real video stream.
        thumbnailIndex = if (hasVideo) 1 else 0,
      )

      val output: File = if (hasVideo && audioPath != null) {
        transition(state, "merging", emitProgress = true)
        mergeWithFallback(request.container, File(videoPath!!), File(audioPath), tempDir, remuxOptions)
      } else {
        val source = File(primaryPath)
        if (remuxOptions.hasExtras) {
          transition(state, "merging", emitProgress = true)
          postProcess(source, tempDir, remuxOptions)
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
      val fallbackName = if (hasVideo) "ClipMate video" else "ClipMate audio"
      val displayName = "${MediaPublisher.sanitizeName(request.title, fallbackName)}.$extension"
      val published = MediaPublisher.publish(
        context = context,
        jobId = state.id,
        source = output,
        displayName = displayName,
        extension = extension,
        downloadLocation = request.downloadLocation,
        audioOnly = !hasVideo,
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
        keepTempDir = true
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
      // Cancelled (not paused) and completed jobs own no resumable bytes.
      if (!keepTempDir && !state.pauseRequested) {
        runCatching { tempDir.deleteRecursively() }
      }
      gate.release()
      syncForegroundService()
    }
  }

  /**
   * Combines the two streams and embeds the optional extras.
   *
   * A single FFmpeg invocation carries video, audio, chapters, subtitles,
   * cover art and tags. If any *extra* fails, the whole invocation used to be
   * retried as a plain merge, silently dropping chapters. Instead the attempt
   * ladder degrades one extra at a time so the download survives while the
   * chapters keep their best chance. MP4 is still retried as MKV, because
   * `-c copy` cannot put every codec pair inside MP4.
   */
  private fun mergeWithFallback(
    container: String,
    video: File,
    audio: File,
    tempDir: File,
    options: RemuxOptions = RemuxOptions(),
  ): File {
    val targets = if (container == "mp4") listOf("mp4", "mkv") else listOf(container)
    var lastError: Throwable? = null

    for ((attempt, candidate) in fallbackOptions(options).withIndex()) {
      for (target in targets) {
        try {
          val output = File(tempDir, "merged-$attempt.$target")
          Remuxer.merge(video, audio, output, candidate)
          validateOutput(output)
          if (attempt > 0) {
            Log.w(TAG, "Combined streams with reduced extras after an earlier attempt failed.")
          }
          return output
        } catch (t: Throwable) {
          lastError = t
          Log.w(TAG, "Merge attempt $attempt/$target failed: ${t.message?.take(200)}")
        }
      }
    }

    val failure = lastError
    if (failure is EngineException) throw failure
    throw EngineException(
      "MERGE_FAILED",
      failure?.message ?: "FFmpeg could not combine the streams.",
    )
  }

  /**
   * Applies chapters/tags/subtitles/cover art to a single file. Failures are
   * retried with fewer extras; the downloaded file is only kept untouched as
   * the last resort, never as the first silent answer.
   */
  private fun postProcess(source: File, tempDir: File, options: RemuxOptions): File {
    val extension = MediaPublisher.extensionOf(source)
    var lastError: Throwable? = null

    for ((attempt, candidate) in fallbackOptions(options).withIndex()) {
      if (!candidate.hasExtras) break
      try {
        val output = File(tempDir, "processed-$attempt.$extension")
        Remuxer.remux(source, output, candidate)
        validateOutput(output)
        if (attempt > 0) {
          Log.w(TAG, "Post-processed with reduced extras after an earlier attempt failed.")
        }
        return output
      } catch (t: Throwable) {
        lastError = t
        Log.w(TAG, "Post-process attempt $attempt failed: ${t.message?.take(200)}")
      }
    }

    Log.w(
      TAG,
      "Keeping the downloaded file without extras: ${lastError?.message?.take(200) ?: "no extras"}",
    )
    return source
  }

  /**
   * Ordered retries for the extras pass. Chapters are the primary extra, so
   * they are the last thing dropped; a plain pass is always the final attempt.
   */
  private fun fallbackOptions(options: RemuxOptions): List<RemuxOptions> {
    if (!options.hasExtras) return listOf(RemuxOptions())

    val attempts = mutableListOf(options)
    var current = options

    if (current.thumbnailFile != null) {
      current = current.withoutThumbnail()
      attempts += current
    }
    if (current.subtitleFile != null) {
      current = current.withoutSubtitles()
      attempts += current
    }
    if (current.title != null || current.artist != null || current.comment != null) {
      current = current.withoutTags()
      attempts += current
    }
    if (current.chaptersFile != null) {
      current = current.withoutChapters()
      attempts += current
    }
    if (current.hasExtras) {
      attempts += RemuxOptions()
    }
    return attempts
  }

  private fun validateOutput(file: File) {
    if (!file.exists() || file.length() <= 0L) {
      throw EngineException("MERGE_FAILED", "FFmpeg produced no output file.")
    }
  }

  /**
   * Paused/failed jobs keep their `video.*`/`audio.*` partial files so yt-dlp
   * can continue them. Stale directories (a week without a write) are removed
   * so dismissed jobs and abandoned retries cannot grow the cache forever.
   */
  private fun pruneStaleTempDirs(maxAgeMs: Long = 7L * 24 * 60 * 60 * 1000) {
    val root = File(context.cacheDir, "downloads")
    val cutoff = System.currentTimeMillis() - maxAgeMs
    root.listFiles()?.forEach { entry ->
      // Never touch a directory the engine still owns (for example a paused
      // job the user is about to resume).
      if (jobs.containsKey(entry.name)) return@forEach
      if (entry.isDirectory && entry.lastModified() < cutoff) {
        runCatching { entry.deleteRecursively() }
      }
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

    val speed = if (parsed.isNull("speedBytesPerSecond")) {
      null
    } else {
      parsed.optDouble("speedBytesPerSecond")
    }
    val eta = if (parsed.isNull("etaSeconds")) null else parsed.optDouble("etaSeconds")

    emit(
      "onProgress",
      progressMap(state = state, status = "downloading", speed = speed, eta = eta),
    )

    val now = System.currentTimeMillis()
    if (now - state.lastNotifiedAt >= 500L) {
      state.lastNotifiedAt = now
      // Same guard as JobCard: never show more transferred than the total.
      // A stale total from the previous stream becomes indeterminate, not 100%.
      val total = state.totalBytes?.takeIf { it > 0.0 && it >= state.downloadedBytes }
      val percent = if (total != null) {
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
        downloadedBytes = state.downloadedBytes,
        totalBytes = total,
        speedBytesPerSecond = speed,
        etaSeconds = eta,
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
    // A paused job has no worker; keeping the foreground service (and its last
    // "Downloading 42%" text) alive would be a stuck notification and would burn
    // the dataSync foreground-service time budget for nothing.
    jobs.values.count { it.status !in setOf("completed", "failed", "cancelled", "paused") }

  private fun syncForegroundService() {
    if (activeJobCount() == 0) {
      DownloadForegroundService.stop(context)
    }
  }

  private fun cancelAllActive() {
    jobs.values
      .filter { it.status !in setOf("completed", "failed", "cancelled", "paused") }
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
