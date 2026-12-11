"""A read status, kept on the host that holds the item it belongs to.

Every item with a read status — a chat, a session, a mission, a meeting, a canvas — lives on one
host, so the moment it was read belongs there too, beside it, rather than in a document on Netlify
that every device reads and writes on each pass (``POST reads``, ``GET reads``).

A moment only ever moves forward: two devices reading the same item keep the later one, exactly as
the ``reads`` document merged them. The row also keeps ``seen``, the moment this host wrote it, which
is what ``GET reads?since=`` counts from — not the read moment itself, because a device handing over
the statuses it already held writes an old moment after another device has pulled a newer one, and a
cursor over the moments would leave that row invisible for ever.
"""

from __future__ import annotations

import logging
import sqlite3
import time
from pathlib import Path
from typing import Any, Dict, List, Optional

from . import events
from .store import connect

logger = logging.getLogger(__name__)

MAX_ID_LENGTH = 256
MAX_KIND_LENGTH = 32
# A batch is one host's flush, a couple of seconds of reading: past this it is not a batch.
MAX_BATCH = 500


class InvalidReads(ValueError):
    pass


def _validate(reads: Any) -> List[tuple[str, str, int]]:
    """The batch as ``(id, kind, at)`` rows, or ``InvalidReads`` — refused whole, never in part."""
    if reads is None:
        return []
    if not isinstance(reads, list):
        raise InvalidReads("reads must be a list")
    if len(reads) > MAX_BATCH:
        raise InvalidReads(f"At most {MAX_BATCH} reads in one batch")
    rows: List[tuple[str, str, int]] = []
    for read in reads:
        if not isinstance(read, dict):
            raise InvalidReads("Each read must be an object")
        item_id = read.get("id")
        if not isinstance(item_id, str) or not item_id or len(item_id) > MAX_ID_LENGTH:
            raise InvalidReads("Each read needs an id")
        kind = read.get("kind") or ""
        if not isinstance(kind, str) or len(kind) > MAX_KIND_LENGTH:
            raise InvalidReads("A read's kind must be a short string")
        at = read.get("at")
        if not isinstance(at, int) or isinstance(at, bool) or at <= 0:
            raise InvalidReads("Each read needs a moment")
        rows.append((item_id, kind, at))
    return rows


def _next_seen(conn: sqlite3.Connection, now: int) -> int:
    """A moment no row has yet: the host's clock, or one past the newest row when it is behind it."""
    row = conn.execute("SELECT MAX(seen) FROM reads").fetchone()
    return max(now, int(row[0] or 0) + 1)


def merge(path: Path, reads: Any, now: Optional[int] = None) -> List[Dict[str, Any]]:
    """Takes a batch of read moments, keeping the later one per item, and answers what it moved.

    A batch where nothing is later than what this host holds writes nothing at all — not even a
    cursor — so two devices flushing the same reads never wake each other.
    """
    rows = _validate(reads)
    if not rows:
        return []
    now = int(time.time() * 1000) if now is None else int(now)
    conn = connect(path)
    try:
        conn.execute("BEGIN IMMEDIATE")
        seen = _next_seen(conn, now)
        moved: List[Dict[str, Any]] = []
        for item_id, kind, at in rows:
            held = conn.execute("SELECT at, kind FROM reads WHERE id = ?", (item_id,)).fetchone()
            if held is not None and held[0] >= at:
                continue
            conn.execute(
                """INSERT INTO reads (id, kind, at, seen) VALUES (?, ?, ?, ?)
                   ON CONFLICT(id) DO UPDATE SET
                       kind = CASE WHEN excluded.kind = '' THEN reads.kind ELSE excluded.kind END,
                       at = excluded.at,
                       seen = excluded.seen""",
                (item_id, kind, at, seen),
            )
            moved.append({"id": item_id, "kind": kind or (held[1] if held else ""), "at": at})
        conn.execute("COMMIT")
        if moved:
            events.note("reads", None, path, True)
        return moved
    except BaseException:
        if conn.in_transaction:
            conn.execute("ROLLBACK")
        raise
    finally:
        conn.close()


def read(path: Path, since: Optional[int] = None) -> Dict[str, Any]:
    """Every read this host holds, or those written after ``since``, and the cursor they leave.

    ``next`` is the newest write this host has made, so a device that pulls once and keeps it learns
    everything after that with one cheap read.
    """
    conn = connect(path)
    try:
        if since is None:
            rows = conn.execute("SELECT id, kind, at, seen FROM reads ORDER BY seen, id").fetchall()
        else:
            rows = conn.execute(
                "SELECT id, kind, at, seen FROM reads WHERE seen > ? ORDER BY seen, id", (int(since),)
            ).fetchall()
        newest = conn.execute("SELECT MAX(seen) FROM reads").fetchone()[0] or 0
    finally:
        conn.close()
    return {
        "reads": [{"id": row[0], "kind": row[1], "at": row[2], "seen": row[3]} for row in rows],
        "next": max(int(newest), int(since or 0)),
    }


def moments(path: Path) -> Dict[str, int]:
    """Each item's read moment, for a caller laying them over an answer of its own."""
    conn = connect(path)
    try:
        rows = conn.execute("SELECT id, at FROM reads").fetchall()
    finally:
        conn.close()
    return {row[0]: row[1] for row in rows}
