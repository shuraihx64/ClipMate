"""Stream download with progress hooks and cooperative cancellation.

Two streams are downloaded separately when the selection is a merge â€” yt-dlp is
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

    video_path = None
    if video_format:
        video_path = _fetch(request, video_format, os.path.join(temp_dir, "video"), control)

    audio_path = None
    if audio_format:
        audio_path = _fetch(request, audio_format, os.path.join(temp_dir, "audio"), control)

    return {"videoPath": video_path, "audioPath": audio_path}


def _fetch(request, format_id, base_path, control):
    def progress_hook(update):
        if control.isCancelled():
            raise Cancelled()

        status = update.get("status")
        if status == "downloading":
            payload = {
                "status": "downloading",
                "downloadedBytes": int(update.get("downloaded_bytes") or 0),
                "totalBytes": _total(update),
                "speedBytesPerSecond": _float_or_none(update.get("speed")),
                "etaSeconds": _int_or_none(update.get("eta")),
            }
            control.onProgress(json.dumps(payload))
        elif status == "finished":
            payload = {
                "status": "downloading",
                "downloadedBytes": int(update.get("downloaded_bytes") or 0),
                "totalBytes": _total(update),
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
        "writesubtitles": bool(request.get("downloadSubtitles", False)),
        "writeautomaticsub": False,
        "addchapters": bool(request.get("includeChapters", True)),
    }

    with yt_dlp.YoutubeDL(options) as ydl:
        ydl.extract_info(request["url"], download=True)

    if control.isCancelled():
        raise Cancelled()

    return _produced_file(base_path)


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


