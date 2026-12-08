"""The browser sessions this bot has opened, as its profile's Browser tab lists them.

Hermes asks the plugin for a browser once for every turn that browses (``browser_gots``), and the
browser outlives that turn by design. This is the record of those asks: the task, when it happened,
and the page the browser was on at that moment — the list a reader opens an old session from, beside
the browser itself, in ``$HERMES_HOME/plugin-data/gots/browser-sessions.json``.

It is written best-effort and read whole: a record nobody can write must never fail the turn that
browsed, and a list nobody can read is no list rather than an error.
"""

from __future__ import annotations

import json
import logging
import os
import threading
import time
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Dict, List, Optional

logger = logging.getLogger(__name__)

# How many sessions the file keeps: a reader opens a recent one, and a bot that browses every hour
# must not grow a file forever.
KEEP = 50

_lock = threading.Lock()


def path(home: Path) -> Path:
    """Where the record lives, under the profile's own home."""
    return Path(home) / "plugin-data" / "gots" / "browser-sessions.json"


def recent(home: Path, limit: int = 20) -> List[Dict[str, Any]]:
    """The sessions this bot opened, newest first: ``{id, at, url, title, browser?}`` a row."""
    try:
        rows = json.loads(path(home).read_text(encoding="utf-8"))
    except (OSError, ValueError):
        return []
    if not isinstance(rows, list):
        return []
    return [row for row in rows if isinstance(row, dict)][: max(0, int(limit))]


def record(
    home: Path,
    session: str,
    url: str = "",
    title: str = "",
    at: Optional[float] = None,
    browser: str = "",
) -> bool:
    """Name the session Hermes just opened, with the page the browser is on. Never raises.

    ``browser`` names a browser other than the bot's own (``webbridge``), so the tab can tell a row
    whose page is in the user's Chrome from one it can open on the phone; the bot's own leaves it out.
    """
    row = {
        "id": str(session),
        "at": iso(at if at is not None else time.time()),
        "url": str(url or ""),
        "title": str(title or ""),
    }
    if browser:
        row["browser"] = str(browser)
    try:
        with _lock:
            # One row a session: a turn that asks again — a retry, a resumed run — moves its row up.
            rows = [one for one in recent(home, KEEP) if one.get("id") != row["id"]]
            write(home, [row, *rows][:KEEP])
    except OSError:
        logger.warning("gots: couldn't record a browser session", exc_info=True)
        return False
    return True


def write(home: Path, rows: List[Dict[str, Any]]) -> None:
    """Replace the file whole, through a sibling, so a reader never sees half of one."""
    where = path(home)
    where.parent.mkdir(parents=True, exist_ok=True)
    beside = where.with_name(f"{where.name}.tmp")
    beside.write_text(json.dumps(rows, ensure_ascii=False), encoding="utf-8")
    os.replace(beside, where)


def iso(when: float) -> str:
    """A moment as the app reads it: UTC, to the second."""
    return datetime.fromtimestamp(when, tz=timezone.utc).isoformat(timespec="seconds")
