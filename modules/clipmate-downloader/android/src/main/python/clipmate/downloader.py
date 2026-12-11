"""Stream download with progress hooks and cooperative cancellation.

Two streams are downloaded separately when the selection is a merge ? yt-dlp is
told *not* to merge, because the FFmpeg CLI is not on the device. Kotlin remuxes
the two files with FFmpegKit using `-c copy`.
"""

import glob
import json
import os

import yt_dlp


class Cancelled(Exception):
    """Raised from a progress hook when Kotlin reports a cancel."""


def download(request, control):
    temp_dir = request["tempDir"]
    os.makedirs(temp_dir, exist_ok=True)

    video_format = request.get("videoFormatId")
    audio_format = request.get("audioFormatId")
    streams = []
    if video_format:
        streams.append(("video", video_format, os.path.join(temp_dir, "video")))
    if audio_format:
        streams.append(("audio", audio_format, os.path.join(temp_dir, "audio")))

    state = {
        "index": 0,
        "count": len(streams),
        "done_bytes": 0,
        "known_totals": [None] * len(streams),
        "current_downloaded": 0,
        "current_total": None,
    }

    paths = {"video": None, "audio": None}

    # A paused job keeps its partial files. Report what is already on disk
    # before yt-dlp starts, otherwise the UI would flash 0% until the first
    # progress hook fires (and could persist that wrong value).
    baseline = _existing_stream_bytes(temp_dir)
    if baseline > 0:
        if control.isCancelled():
            raise Cancelled()
        control.onProgress(json.dumps({
            "status": "downloading",
            "downloadedBytes": baseline,
            "totalBytes": None,
            "speedBytesPerSecond": None,
            "etaSeconds": None,
        }))

    for index, (kind, format_id, base_path) in enumerate(streams):
        state["index"] = index
        state["current_downloaded"] = 0
        state["current_total"] = None
        path = _fetch(request, format_id, base_path, control, state)
        paths[kind] = path

        # Prefer the file on disk: it is authoritative for both a freshly
        # finished stream and one yt-dlp skipped because it was already
        # complete before this resume.
        completed = _file_size(path)
        if completed is None or completed <= 0:
            completed = state["current_downloaded"]
        if completed is None or completed <= 0:
            completed = state["current_total"]
        if completed is not None and completed > 0:
            state["known_totals"][index] = int(completed)
            state["done_bytes"] += int(completed)
        state["current_downloaded"] = 0
        state["current_total"] = None

    if control.isCancelled():
        raise Cancelled()

    assets = _fetch_assets(request, temp_dir, control)

    return {
        "videoPath": paths["video"],
        "audioPath": paths["audio"],
        "subtitlePath": assets.get("subtitlePath"),
        "thumbnailPath": assets.get("thumbnailPath"),
    }


def _fetch_assets(request, temp_dir, control):
    wants_subs = bool(request.get("downloadSubtitles", False))
    wants_thumb = bool(request.get("embedThumbnail", False))
    if not wants_subs and not wants_thumb:
        return {}

    if control.isCancelled():
        raise Cancelled()

    outtmpl = os.path.join(temp_dir, "asset.%(ext)s")
    options = {
        "skip_download": True,
        "noplaylist": True,
        "quiet": True,
        "no_warnings": True,
        "socket_timeout": 30,
        "cachedir": os.path.join(temp_dir, ".cache"),
        "outtmpl": outtmpl,
        "writesubtitles": wants_subs,
        "writeautomaticsub": wants_subs,
        "allsubtitles": False,
        "subtitleslangs": ["en.*", "en", ".*orig"],
        "subtitlesformat": "vtt/srt/best",
        "writethumbnail": wants_thumb,
    }

    try:
        with yt_dlp.YoutubeDL(options) as ydl:
            ydl.extract_info(request["url"], download=True)
    except Exception:
        # Assets are best-effort; don't fail the whole download.
        return {}

    subtitle_path = _pick_subtitle(temp_dir)
    thumbnail_path = _pick_thumbnail(temp_dir)
    return {"subtitlePath": subtitle_path, "thumbnailPath": thumbnail_path}


def _pick_subtitle(temp_dir):
    candidates = []
    for ext in ("vtt", "srt", "ass"):
        candidates.extend(glob.glob(os.path.join(temp_dir, "asset*." + ext)))
    if not candidates:
        return None
    # Prefer English/original if present, otherwise first.
    preferred = [p for p in candidates if ".en" in os.path.basename(p).lower() or ".en-" in os.path.basename(p).lower()]
    pick = preferred[0] if preferred else candidates[0]
    return pick


def _pick_thumbnail(temp_dir):
    for ext in ("jpg", "jpeg", "png", "webp"):
        matches = glob.glob(os.path.join(temp_dir, "asset*." + ext))
        if matches:
            return matches[0]
    return None


def _fetch(request, format_id, base_path, control, state):
    def progress_hook(update):
        if control.isCancelled():
            raise Cancelled()

        status = update.get("status")
        if status == "downloading":
            downloaded = int(update.get("downloaded_bytes") or 0)
            total = _total(update)
            state["current_downloaded"] = downloaded
            if total is not None:
                state["current_total"] = total
                prev_total = state["known_totals"][state["index"]]
                # Keep first/known total stable to avoid UI fluctuation, but replace if clearly impossible.
                if prev_total is None or (downloaded > prev_total and total >= downloaded):
                    state["known_totals"][state["index"]] = total

            overall_downloaded = int(state["done_bytes"] + downloaded)
            overall_total = _overall_total(state, overall_downloaded)

            payload = {
                "status": "downloading",
                "downloadedBytes": overall_downloaded,
                "totalBytes": overall_total,
                "speedBytesPerSecond": _float_or_none(update.get("speed")),
                "etaSeconds": _int_or_none(update.get("eta")) if state["index"] == state["count"] - 1 else None,
            }
            control.onProgress(json.dumps(payload))
        elif status == "finished":
            downloaded = int(update.get("downloaded_bytes") or state["current_downloaded"] or 0)
            total = _total(update)
            if total is not None:
                state["current_total"] = total
                prev_total = state["known_totals"][state["index"]]
                if prev_total is None or (downloaded > prev_total and total >= downloaded):
                    state["known_totals"][state["index"]] = total
            state["current_downloaded"] = downloaded
            overall_downloaded = int(state["done_bytes"] + downloaded)
            overall_total = _overall_total(state, overall_downloaded)
            payload = {
                "status": "downloading",
                "downloadedBytes": overall_downloaded,
                "totalBytes": overall_total,
                "speedBytesPerSecond": None,
                "etaSeconds": None,
            }
            control.onProgress(json.dumps(payload))

    options = {
        "format": format_id,
        "outtmpl": base_path + ".%(ext)s",
        "noplaylist": True,
        "continuedl": True,
        "overwrites": False,
        "retries": 3,
        "fragment_retries": 3,
        "concurrent_fragment_downloads": 1,
        "socket_timeout": 30,
        "quiet": True,
        "no_warnings": True,
        "noprogress": True,
        "progress_hooks": [progress_hook],
        "cachedir": os.path.join(os.path.dirname(base_path), ".cache"),
    }

    with yt_dlp.YoutubeDL(options) as ydl:
        ydl.extract_info(request["url"], download=True)

    if control.isCancelled():
        raise Cancelled()

    return _produced_file(base_path)


def _overall_total(state, overall_downloaded=0):
    # Only report a combined total when all stream totals are known.
    totals = state["known_totals"]
    if totals and all(t is not None for t in totals):
        total = int(sum(int(t) for t in totals))
        if overall_downloaded and total < int(overall_downloaded):
            return None
        return total
    # If single stream, use current total.
    if state["count"] == 1:
        total = int(state["current_total"]) if state["current_total"] is not None else None
        if total is not None and overall_downloaded and total < int(overall_downloaded):
            return None
        return total
    return None


def _produced_file(base_path):
    """yt-dlp picks the extension; the actual file is the newest match."""
    candidates = [
        path
        for path in glob.glob(base_path + ".*")
        if not path.endswith(".part") and not path.endswith(".ytdl")
    ]

    if not candidates:
        raise RuntimeError("The download finished but no file was produced.")

    return max(candidates, key=os.path.getmtime)


def _existing_stream_bytes(temp_dir):
    """Bytes of video/audio files written by an earlier (paused) attempt.

    A completed file wins over a leftover `.part` for the same stream so a
    resumed job can never report more bytes than the files actually hold.
    """
    total = 0
    for base in ("video", "audio"):
        matches = [
            path
            for path in glob.glob(os.path.join(temp_dir, base + ".*"))
            if not path.endswith(".ytdl")
        ]
        complete = [path for path in matches if not path.endswith(".part")]
        partial = [path for path in matches if path.endswith(".part")]
        if complete:
            # The newest complete file is the one `_produced_file` would pick.
            complete.sort(key=os.path.getmtime)
            chosen = complete[-1:]
        else:
            chosen = partial
        for path in chosen:
            size = _file_size(path)
            if size:
                total += size
    return total


def _file_size(path):
    if not path:
        return None
    try:
        return os.path.getsize(path)
    except OSError:
        return None


def _total(update):
    total = update.get("total_bytes") or update.get("total_bytes_estimate")
    return _int_or_none(total)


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
