"""Named entry points called from Kotlin.

Every function returns a JSON string so the bridge stays a single, typed
contract: nothing Python-typed ever reaches Kotlin or JavaScript.
"""

import json
import sys

from . import downloader, errors, extractor


def version():
    import yt_dlp

    data = {
        "pythonVersion": ".".join(str(part) for part in sys.version_info[:3]),
        "ytdlpVersion": getattr(yt_dlp.version, "__version__", "unknown"),
    }
    return json.dumps({"ok": True, "data": data})


def extract(url):
    try:
        return json.dumps({"ok": True, "data": extractor.extract(url)})
    except Exception as exc:  # noqa: BLE001 - mapped, never re-raised across the bridge
        return json.dumps({"ok": False, "error": errors.classify(exc)})


def download(request_json, control):
    try:
        request = json.loads(request_json)
        result = downloader.download(request, control)
        return json.dumps({"ok": True, "data": result})
    except downloader.Cancelled:
        return json.dumps({"ok": False, "error": errors.cancelled()})
    except Exception as exc:  # noqa: BLE001
        if control.isCancelled():
            return json.dumps({"ok": False, "error": errors.cancelled()})
        return json.dumps({"ok": False, "error": errors.classify(exc)})
