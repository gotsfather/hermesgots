"""A routine's answer written into a chat as the bot's own message.

This is ADR 0081's shape, back after ADR 0210's notification-only road: the adapter appends the run's
answer as an **assistant** row carrying ``display_kind: routine_message``, which both chat screens fold
as a message of the bot's own rather than as the reply above it carrying on (ADR 0276).

The row goes through Hermes's own store — ``hermes_state_registry.acquire().append_message``, which
carries a display kind — and that writer refuses while the chat's turn lease is held. A row a busy chat
refuses is **held** in this plugin's store and written when the chat is free: ``hold`` writes it, the
ticker's ``drain`` writes it again on the next tick, and a row the chat never takes is dropped after
``MAX_ATTEMPTS`` rather than retried for ever.

One row per run: the row's ``display_metadata`` carries the job, the run and a key of the two, and a
delivery whose row already stands in the chat's lineage writes nothing more — a retried delivery, or a
replay after compression, is no second message.
"""

from __future__ import annotations

import logging
import sqlite3
import time
from pathlib import Path
from typing import Any, Dict, List, Optional

from . import ticker
from .store import connect, db_path

logger = logging.getLogger(__name__)

# The mark the app folds as a routine's own message (`isRoutineRow` on both screens, ADR 0081).
DISPLAY_KIND = "routine_message"

# What a write answered. ``WRITTEN`` and ``EXISTS`` are both settled: the answer stands in the chat.
WRITTEN = "written"
EXISTS = "exists"
HELD = "held"

# How often a held row is tried again, and how many tries a row the chat never takes is given: eight
# ticks is a chat busy for a couple of minutes, and a row a deleted session can never take is dropped.
ROW_TICK_SECONDS = 20.0
MAX_ATTEMPTS = 8

_ticker = ticker.Ticker("routine rows")


def key_of(job_id: str, run: str) -> str:
    """The one delivery a row stands for: a job's own id and the run that answered."""
    return f"{job_id}:{run}"


def write(
    session_id: str,
    text: str,
    job_id: str,
    run: str,
    store: Any = None,
) -> str:
    """Append the answer to that chat's transcript as a routine's row, once.

    ``store`` is Hermes's session store, reached at call time because this module imports outside a
    host. A chat with a live turn lease answers ``HELD``: the caller keeps the row for later.
    """
    key = key_of(job_id, run)
    if not session_id or not text:
        return EXISTS
    db = store if store is not None else _store()
    if db is None:
        return HELD
    if _standing(db, session_id, key):
        return EXISTS
    try:
        db.append_message(
            session_id,
            "assistant",
            text,
            display_kind=DISPLAY_KIND,
            display_metadata={"job_id": job_id, "run": run, "routine": key},
        )
    except Exception as exc:
        logger.debug("gots: the chat's turn holds the routine's row (%s)", exc)
        return HELD
    return WRITTEN


def _standing(db: Any, session_id: str, key: str) -> bool:
    """Whether this delivery's row already stands in the chat's lineage."""
    try:
        rows = db.get_messages(session_id, include_ancestors=True) or []
    except Exception:
        # A transcript that can't be read is one whose write will say so; the key still keeps a replay
        # after compression from doubling the row.
        return False
    for row in rows:
        metadata = row.get("display_metadata") if isinstance(row, dict) else None
        if isinstance(metadata, str):
            if f'"{key}"' in metadata:
                return True
        elif isinstance(metadata, dict) and metadata.get("routine") == key:
            return True
    return False


def _store() -> Any:
    """Hermes's session store for this profile, or None when the host has none to write to."""
    try:
        from hermes_state_registry import acquire

        return acquire()
    except Exception:
        logger.debug("gots: couldn't reach Hermes's session store", exc_info=True)
        return None


# -- What a busy chat holds ---------------------------------------------------


def hold(path: Path, session_id: str, text: str, job_id: str, run: str) -> None:
    """Keep an answer a busy chat refused, for the next tick."""
    now = int(time.time() * 1000)
    conn = connect(path)
    try:
        conn.execute(
            """INSERT INTO routine_rows (key, session_id, job_id, run, text, attempts, at)
               VALUES (?, ?, ?, ?, ?, 0, ?)
               ON CONFLICT(key) DO UPDATE SET session_id = excluded.session_id,
                 text = excluded.text, at = excluded.at""",
            (key_of(job_id, run), session_id, job_id, run, text, now),
        )
        conn.commit()
    finally:
        conn.close()


def held(path: Path) -> List[Dict[str, Any]]:
    """Every answer still waiting for its chat, oldest first."""
    if not path.exists():
        return []
    conn = connect(path)
    try:
        rows = conn.execute(
            "SELECT key, session_id, job_id, run, text, attempts FROM routine_rows ORDER BY at"
        ).fetchall()
    except sqlite3.OperationalError:
        return []
    finally:
        conn.close()
    return [
        {"key": key, "session_id": session, "job_id": job, "run": run, "text": text,
         "attempts": attempts}
        for key, session, job, run, text, attempts in rows
    ]


def drop(path: Path, key: str) -> None:
    """Forget one held answer: it landed, or its chat will never take it."""
    conn = connect(path)
    try:
        conn.execute("DELETE FROM routine_rows WHERE key = ?", (key,))
        conn.commit()
    finally:
        conn.close()


def _bump(path: Path, key: str) -> int:
    conn = connect(path)
    try:
        conn.execute("UPDATE routine_rows SET attempts = attempts + 1 WHERE key = ?", (key,))
        conn.commit()
        row = conn.execute("SELECT attempts FROM routine_rows WHERE key = ?", (key,)).fetchone()
    finally:
        conn.close()
    return int(row[0]) if row else MAX_ATTEMPTS


def drain(path: Path, store: Any = None) -> int:
    """Write every held answer its chat is now free to take. Answers how many landed."""
    landed = 0
    for row in held(path):
        state = write(row["session_id"], row["text"], row["job_id"], row["run"], store)
        if state == HELD:
            if _bump(path, row["key"]) >= MAX_ATTEMPTS:
                logger.warning(
                    "gots: the routine %s's answer never reached its chat; dropping the held row",
                    row["job_id"],
                )
                drop(path, row["key"])
            continue
        drop(path, row["key"])
        if state == WRITTEN:
            landed += 1
    return landed


async def run(home: Path) -> None:
    """Drains a home's held rows on a tick, and once at start: a chat that was busy is written when
    its turn ends, with no delivery to wait for."""
    path = db_path(home)
    await _ticker.run(ROW_TICK_SECONDS, lambda: drain(path))
