"""Maps upstream yt-dlp failures onto ClipMate's shared error vocabulary.

The released app never shows this text: Kotlin parses the code and the
TypeScript layer maps it to user copy. The message exists for device logs only.
"""

CODES = {
    "INVALID_URL",
    "UNSUPPORTED_URL",
    "EXTRACT_FAILED",
    "VIDEO_UNAVAILABLE",
    "LOGIN_REQUIRED",
    "NETWORK_UNAVAILABLE",
    "RATE_LIMITED",
    "DISK_FULL",
    "INTERRUPTED",
    "UNKNOWN",
}

RETRYABLE = {
    "NETWORK_UNAVAILABLE": True,
    "RATE_LIMITED": True,
    "EXTRACT_FAILED": True,
    "INTERRUPTED": True,
    "UNKNOWN": True,
}


def _first(predicates, text):
    for code, needles in predicates:
        if any(needle in text for needle in needles):
            return code
    return None


_PATTERNS = [
    ("LOGIN_REQUIRED", (
        "login required",
        "log in",
        "sign in to",
        "private video",
        "private content",
        "cookies",
        "authentication required",
        "members-only",
    )),
    ("VIDEO_UNAVAILABLE", (
        "video unavailable",
        "this video is not available",
        "has been removed",
        "no longer available",
        "content is not available",
        "deleted",
        "does not exist",
        "404",
    )),
    ("UNSUPPORTED_URL", (
        "unsupported url",
        "no suitable extractor",
    )),
    ("RATE_LIMITED", (
        "429",
        "too many requests",
        "rate limit",
        "try again later",
    )),
    ("NETWORK_UNAVAILABLE", (
        "getaddrinfo",
        "name or service not known",
        "timed out",
        "timeout",
        "connection reset",
        "connection refused",
        "temporary failure in name resolution",
        "network is unreachable",
        "ssl",
    )),
    ("DISK_FULL", (
        "no space left",
        "enospc",
        "not enough space",
    )),
]


def classify(exc):
    """Returns {code, message, retryable} for any exception."""
    raw = "{}: {}".format(type(exc).__name__, exc)
    text = raw.lower()
    code = _first(_PATTERNS, text) or "EXTRACT_FAILED"

    if code not in CODES:
        code = "UNKNOWN"

    return {
        "code": code,
        "message": raw[:400],
        "retryable": RETRYABLE.get(code, False),
    }


def cancelled():
    return {"code": "CANCELLED", "message": "Cancelled by the user.", "retryable": False}
