"""Metadata extraction (no download) and format normalisation.

Output is plain JSON-serialisable data: Kotlin parses it and the TypeScript
layer validates it with Zod. Format ids are extraction-scoped tokens and are
never persisted.
"""

from urllib.parse import urlparse

import yt_dlp


def extract(url):
    options = {
        "quiet": True,
        "no_warnings": True,
        "noplaylist": True,
        "skip_download": True,
        "socket_timeout": 30,
        "cachedir": False,
    }

    with yt_dlp.YoutubeDL(options) as ydl:
        info = ydl.extract_info(url, download=False)

    if not info:
        raise RuntimeError("No metadata returned for this link.")

    if "entries" in info:
        entries = [entry for entry in info["entries"] if entry]
        if not entries:
            raise RuntimeError("That link does not contain a video.")
        info = entries[0]

    return {
        "metadata": _metadata(info, url),
        "formats": _formats(info),
    }


def _metadata(info, fallback_url):
    webpage = info.get("webpage_url") or info.get("original_url") or fallback_url
    duration = _int_or_none(info.get("duration"))
    return {
        "id": _string_or_none(info.get("id")),
        "title": (info.get("title") or "Untitled video").strip()[:200],
        "uploader": _string_or_none(info.get("uploader") or info.get("channel")),
        "durationSeconds": duration if duration is not None and duration >= 0 else None,
        "thumbnailUrl": _string_or_none(info.get("thumbnail")),
        "webpageUrl": webpage,
        "platform": _platform(info, webpage),
        "chapters": _chapters(info),
    }


def _chapters(info):
    """Normalise yt-dlp chapters into ordered, non-overlapping ranges.

    Extractors are not required to provide ``end_time``; when it is missing it
    is derived from the next chapter, or from the video duration for the last
    one. A chapter without a usable end used to be dropped entirely, which
    could empty the list and silently skip embedding.
    """
    raw = info.get("chapters") or []
    duration = _float_or_none(info.get("duration"))

    entries = []
    for chapter in raw:
        if not isinstance(chapter, dict):
            continue
        start = _float_or_none(chapter.get("start_time"))
        if start is None or start < 0:
            continue
        entries.append({
            "startTime": float(start),
            "endTime": _float_or_none(chapter.get("end_time")),
            "title": ((_string_or_none(chapter.get("title")) or "Chapter")[:120]),
        })

    entries.sort(key=lambda item: item["startTime"])

    # Keep one chapter per start time; duplicates would produce overlapping
    # chapter tracks that some muxers reject.
    unique = []
    for entry in entries:
        if unique and entry["startTime"] <= unique[-1]["startTime"]:
            continue
        unique.append(entry)

    chapters = []
    for index, entry in enumerate(unique):
        start = entry["startTime"]
        end = entry["endTime"]
        next_start = unique[index + 1]["startTime"] if index + 1 < len(unique) else None

        if next_start is not None and next_start > start and (end is None or end > next_start):
            end = next_start
        if end is None or end <= start:
            if duration is not None and duration > start:
                end = duration
        if end is None or end <= start:
            continue
        if duration is not None:
            if start >= duration:
                continue
            end = min(end, duration)
            if end <= start:
                continue

        chapters.append({
            "startTime": start,
            "endTime": float(end),
            "title": entry["title"],
        })

    return chapters[:200]


def _platform(info, webpage):
    extractor = (info.get("extractor_key") or info.get("extractor") or "").lower()
    host = ""
    try:
        host = (urlparse(webpage).hostname or "").lower()
    except Exception:
        host = ""

    if "facebook" in extractor or host.endswith("facebook.com") or host == "fb.watch":
        return "facebook"
    if "tiktok" in extractor or host.endswith("tiktok.com"):
        return "tiktok"
    if "youtube" in extractor or host.endswith("youtube.com") or host == "youtu.be":
        return "youtube"
    if "instagram" in extractor or host.endswith("instagram.com"):
        return "instagram"
    if "twitter" in extractor or host.endswith("x.com") or host.endswith("twitter.com"):
        return "x"
    if "reddit" in extractor or host.endswith("reddit.com") or host == "redd.it":
        return "reddit"

    if host:
        clean = host[4:] if host.startswith("www.") else host
        parts = [p for p in clean.split(".") if p]
        if len(parts) >= 2:
            return parts[-2][:40]
        if parts:
            return parts[0][:40]

    return (extractor.split(":")[0] or "web")[:40]


def _size_bytes(fmt, info):
    size = _nonnegative_int(fmt.get("filesize") or fmt.get("filesize_approx"))
    if size is not None and size > 0:
        return size

    # Some extractors omit both size fields. A bitrate*duration estimate is
    # better than "unknown" for the quality picker and for progress totals.
    tbr = _positive_float(fmt.get("tbr"))
    duration = _positive_float(fmt.get("duration") or info.get("duration"))
    if tbr is None or duration is None:
        return None
    return int((tbr * 1000.0 / 8.0) * duration)


def _formats(info):
    raw = info.get("formats") or [info]
    formats = []

    for fmt in raw:
        if not fmt or fmt.get("format_id") is None:
            continue

        vcodec = fmt.get("vcodec")
        acodec = fmt.get("acodec")
        if _is_none_codec(vcodec) and _is_none_codec(acodec):
            continue

        protocol = str(fmt.get("protocol") or "")
        if protocol.startswith("mhtml"):
            continue

        formats.append({
            "formatId": str(fmt.get("format_id")),
            "ext": str(fmt.get("ext") or "mp4"),
            "height": _positive_int(fmt.get("height")),
            "width": _positive_int(fmt.get("width")),
            "fps": _positive_float(fmt.get("fps")),
            "videoCodec": _codec_or_none(vcodec),
            "audioCodec": _codec_or_none(acodec),
            "bitrate": _nonnegative_float(fmt.get("tbr")),
            "filesizeBytes": _size_bytes(fmt, info),
            "language": _string_or_none(fmt.get("language")),
        })

    return formats


def _is_none_codec(codec):
    return codec is None or codec == "" or codec == "none"


def _codec_or_none(codec):
    return None if _is_none_codec(codec) else str(codec)


def _positive_int(value):
    parsed = _int_or_none(value)
    return parsed if parsed is not None and parsed > 0 else None


def _positive_float(value):
    parsed = _float_or_none(value)
    return parsed if parsed is not None and parsed > 0 else None


def _nonnegative_int(value):
    parsed = _int_or_none(value)
    return parsed if parsed is not None and parsed >= 0 else None


def _nonnegative_float(value):
    parsed = _float_or_none(value)
    return parsed if parsed is not None and parsed >= 0 else None


def _int_or_none(value):
    try:
        if value is None:
            return None
        return int(value)
    except (TypeError, ValueError):
        return None


def _float_or_none(value):
    try:
        if value is None:
            return None
        return float(value)
    except (TypeError, ValueError):
        return None


def _string_or_none(value):
    if value is None:
        return None
    text = str(value).strip()
    return text or None
