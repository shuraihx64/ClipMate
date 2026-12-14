package com.clipmate.downloader

import androidx.annotation.Keep
import java.util.concurrent.atomic.AtomicBoolean

/**
 * The object Python calls back into during a download.
 *
 * Chaquopy passes the instance through to `clipmate.bridge.download`, where the
 * progress hook calls `onProgress(json)` and checks `isCancelled()` between
 * chunks. Both methods must stay public and JVM-visible — `@Keep` stops R8 from
 * renaming them away in a minified release.
 */
@Keep
class EngineControl(
  private val onProgressJson: (String) -> Unit,
) {
  private val cancelled = AtomicBoolean(false)

  fun cancel() {
    cancelled.set(true)
  }

  fun isCancelled(): Boolean = cancelled.get()

  fun onProgress(json: String) {
    onProgressJson(json)
  }
}
