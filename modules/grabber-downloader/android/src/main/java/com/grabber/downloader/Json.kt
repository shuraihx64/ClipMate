package com.grabber.downloader

import org.json.JSONArray
import org.json.JSONObject

/** org.json ⇄ Kotlin maps. Keeps the JS payload a plain, JSON-shaped object. */
internal object Json {
  fun toMap(json: JSONObject): Map<String, Any?> {
    val result = LinkedHashMap<String, Any?>(json.length())
    for (key in json.keys()) {
      result[key] = unwrap(json.opt(key))
    }
    return result
  }

  private fun unwrap(value: Any?): Any? = when (value) {
    null, JSONObject.NULL -> null
    is JSONObject -> toMap(value)
    is JSONArray -> List(value.length()) { index -> unwrap(value.opt(index)) }
    else -> value
  }

  fun toError(json: JSONObject): EngineException = EngineException(
    code = json.optString("code", "UNKNOWN"),
    message = json.optString("message", "Native failure"),
    retryable = json.optBoolean("retryable", false),
  )
}
