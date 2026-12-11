package com.clipmate.downloader

import expo.modules.kotlin.exception.CodedException

/**
 * A failure with a stable code from [com.clipmate.downloader]'s shared vocabulary.
 *
 * Expo surfaces `code` and `message` to JavaScript; the message is developer
 * detail only and is never rendered (the TypeScript layer maps the code to
 * user copy). Codes are the strings in `src/types/download.ts`.
 */
internal class EngineException(
  code: String,
  message: String,
) : CodedException(code, message, null)
