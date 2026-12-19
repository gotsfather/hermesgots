"""A media page's captions: the runner the shelf's reading thread asks for a video's words.

The shelf hands a link here when the host may be able to hear it. The runner refuses a host that
is not public, reads the page's caption tracks with ``yt-dlp``, chooses the track to read and
gives back its words with the video's title — or raises the shelf's own error saying why not, so
the reading worker falls back to the page. Which runtimes exist, whether the host has ``yt-dlp``
and how long a read may take are this module's to answer; what an item is stays with the shelf.

Every shelf name it needs is imported late, because the shelf imports this module at module scope.
"""

from __future__ import annotations

import html
import json
import re
import shutil
import tempfile
import urllib.parse
from pathlib import Path
from typing import Any, Dict, List, Optional, Tuple

TRANSCRIPT_FORMATS = "json3/vtt/srt"
CAPTION_FORMATS = ("json3", "vtt", "srt")


def _js_runtimes() -> Dict[str, Dict[str, Any]]:
    """The JS runtimes on PATH that yt-dlp may drive, deno first as yt-dlp prefers it."""
    return {name: {} for name in ("deno", "node") if shutil.which(name)}


def reads_transcript() -> bool:
    """Whether this host can read a media page's captions: yt-dlp and a JS runtime it drives."""
    if not _js_runtimes():
        return False
    try:
        import yt_dlp  # noqa: F401  # ty: ignore[import-not-found]
    except Exception:
        return False
    return True


class _QuietYdl:
    """Silences yt-dlp's own console output on the shelf's background reading thread."""

    def debug(self, message: str) -> None:
        pass

    def info(self, message: str) -> None:
        pass

    def warning(self, message: str) -> None:
        pass

    def error(self, message: str) -> None:
        pass


def _caption_tracks(info: Any, key: str) -> List[str]:
    tracks = info.get(key) if isinstance(info, dict) else None
    if not isinstance(tracks, dict):
        return []
    return [
        str(lang)
        for lang, formats in tracks.items()
        if isinstance(formats, list)
        and any(isinstance(fmt, dict) and fmt.get("ext") in CAPTION_FORMATS for fmt in formats)
    ]


def caption_language(info: Any) -> Optional[Tuple[str, bool]]:
    """The caption track to read: (language, automatic). English and manual tracks come first."""
    candidates = [(lang, False) for lang in _caption_tracks(info, "subtitles")]
    candidates += [(lang, True) for lang in _caption_tracks(info, "automatic_captions")]
    if not candidates:
        return None

    def order(item: Tuple[str, bool]) -> Tuple[int, bool, str]:
        lang, automatic = item
        rank = 0 if lang == "en" else 1 if lang.startswith("en-") else 2
        return rank, automatic, lang

    return sorted(candidates, key=order)[0]


def caption_text(raw: str, ext: str = "json3") -> str:
    """A caption track's words: YouTube's json3 events or WebVTT/SubRip cues, timestamps dropped."""
    if ext == "json3":
        try:
            payload = json.loads(raw)
        except ValueError:
            return ""
        events = payload.get("events") if isinstance(payload, dict) else None
        lines = []
        for event in events or []:
            if not isinstance(event, dict) or not event.get("segs"):
                continue
            line = "".join(
                str(segment.get("utf8") or "") for segment in event["segs"] if isinstance(segment, dict)
            )
            if line.strip():
                lines.append(line.strip())
        return " ".join(" ".join(lines).split())
    if ext in ("vtt", "srt"):
        lines = []
        for raw_line in raw.splitlines():
            line = raw_line.strip()
            if not line or line.startswith(("WEBVTT", "NOTE", "Kind:", "Language:")):
                continue
            if "-->" in line or line.isdigit():
                continue
            line = html.unescape(re.sub(r"<[^>]+>", "", line)).strip()
            if line and (not lines or lines[-1] != line):
                lines.append(line)
        return " ".join(" ".join(lines).split())
    return ""


def transcript(url: str) -> Tuple[str, str]:
    """A media link's caption text and title from yt-dlp, or ShelfError saying why not."""
    from . import shelf

    try:
        import yt_dlp  # ty: ignore[import-not-found]
    except Exception:
        raise shelf.ShelfError("This host can't read video transcripts: it has no yt-dlp.", 501) from None
    shelf._public(urllib.parse.urlsplit(url).hostname or "")
    shared: Dict[str, Any] = {
        "skip_download": True,
        "noplaylist": True,
        "quiet": True,
        "no_warnings": True,
        "noprogress": True,
        "logger": _QuietYdl(),
        "socket_timeout": shelf.FETCH_TIMEOUT_S,
        "retries": 0,
        "js_runtimes": _js_runtimes(),
    }
    try:
        with yt_dlp.YoutubeDL(shared) as ydl:
            info = ydl.extract_info(url, download=False)
    except Exception as error:
        raise shelf.ShelfError(f"The video's captions couldn't be read: {error}", 502) from None
    choice = caption_language(info)
    if choice is None:
        raise shelf.ShelfError("This video has no captions to read.", 415)
    lang, automatic = choice
    with tempfile.TemporaryDirectory(prefix="gots-shelf-") as folder:
        options = {
            **shared,
            "writesubtitles": not automatic,
            "writeautomaticsub": automatic,
            "subtitleslangs": [lang],
            "subtitlesformat": TRANSCRIPT_FORMATS,
            "outtmpl": str(Path(folder) / "%(id)s.%(ext)s"),
        }
        try:
            with yt_dlp.YoutubeDL(options) as ydl:
                ydl.extract_info(url, download=True)
        except Exception as error:
            raise shelf.ShelfError(f"The video's subtitles couldn't be downloaded: {error}", 502) from None
        files = [file for ext in CAPTION_FORMATS for file in sorted(Path(folder).glob(f"*.{ext}"))]
        for file in files:
            text = caption_text(file.read_text(encoding="utf-8", errors="replace"), file.suffix.lstrip("."))
            if len(text.split()) >= 5:
                title = info.get("title") if isinstance(info, dict) else ""
                return text, shelf._line(title, shelf.MAX_TITLE)
    raise shelf.ShelfError("This video has no captions to read.", 415)
