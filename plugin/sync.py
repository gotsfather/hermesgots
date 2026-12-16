"""The host's synced documents and the sync-group contract.

The five synced documents live plaintext in the plugin store of the host's default profile. This
module is the domain behind ``/api/plugins/gots/sync/...``; the API server's own Bearer key guards
every route, and no route is served under ``/p/<profile>`` (a request naming a profile answers
403).

Documents
---------
* The only allowed names are ``bots``, ``prompts``, ``settings``, ``shares`` and ``code``. Anything
  else — including the retired ``vault`` and ``inbox`` documents — is refused with 400.
* Each document is a plaintext JSON object, at most 1 MiB. No encryption key, vault or inbox
  machinery sits in front of it.
* ``GET /sync/docs/{name}`` answers ``{ "etag": "...", "data": {...} }``, or 404 when the document
  has never been written.
* ``PUT /sync/docs/{name}`` takes ``{ "data": {...}, "etag": "..."? }``. With no etag it only
  creates a missing document; with an etag it writes only when that etag matches the current one.
  Either mismatch answers 412 so a caller re-reads, merges and retries. A successful write answers
  ``{ "etag": "..." }`` with the new etag and stores the document as plaintext JSON.
* ``DELETE /sync/docs/{name}`` removes the document and answers 204; deleting a missing document
  is still 204.

Groups
------
* A sync group is one set of synced documents shared by servers. A server belongs to at most one
  group; adding it to another group answers 409. Servers never replicate documents with each
  other — each keeps its own chats, sessions, projects, routines and reads.
* Only the default profile serves sync. A host records its ``hostId`` once per default profile.
  ``GET /sync/group`` answers ``{ "hostId", "group" }`` and never writes.
* ``POST /sync/group`` mints a group id and writes the sync-server record when the host has none.
  A host already acting as a sync server gets its existing group. A member host gets 409 with its
  sync server's address, so the app refuses to switch sync servers.
* ``POST /sync/group/join`` takes the group id, sync server address and this host's address. It
  stores the member record when the host has no group and answers 409 on another group id. After
  the save it calls the sync server's ``POST /sync/members`` with the group id, host id, name and
  address; a failed or slow call still answers 200, with no peers.
* ``POST /sync/members`` trusts the unguessable group id and no API key, records the member and
  answers the member list. The group id is the join credential; the sync server's API key never
  leaves the app.
* Every group route is refused with 403 when a request names a profile under ``/p/{profile}``.
"""

from __future__ import annotations

import json
import secrets
from pathlib import Path
from typing import Any, Dict, Optional

from .store import connect, now_ms

# What `info` advertises so the app knows this host can hold the synced documents.
FEATURE = "sync_host"

# The five documents the host serves, and only those (`vault` and `inbox` are retired).
DOCUMENTS = ("bots", "prompts", "settings", "shares", "code")

# The largest request body the document routes accept, matching the old document contract.
MAX_BYTES = 1024 * 1024


class SyncError(Exception):
    """A document refusal with the status the route answers it with."""

    def __init__(self, words: str, status: int = 400) -> None:
        super().__init__(words)
        self.words = words
        self.status = status


def check_name(name: Any) -> str:
    if name not in DOCUMENTS:
        raise SyncError("Unknown document", 400)
    return name


def read(path: Path, name: str) -> Optional[Dict[str, Any]]:
    """The document and its etag, or None when it was never written."""
    check_name(name)
    if not path.exists():
        return None
    conn = connect(path)
    try:
        row = conn.execute(
            "SELECT data, etag FROM sync_docs WHERE name = ?", (name,)
        ).fetchone()
    finally:
        conn.close()
    if row is None:
        return None
    return {"etag": row[1], "data": json.loads(row[0])}


def write(path: Path, name: str, data: Any, etag: Optional[str] = None) -> Dict[str, str]:
    """Writes one plaintext JSON object when the etag contract allows it; answers the new etag."""
    check_name(name)
    if not isinstance(data, dict):
        raise SyncError("Invalid data", 400)
    if etag is not None and not isinstance(etag, str):
        raise SyncError("Invalid etag", 400)
    encoded = json.dumps(data)
    fresh = secrets.token_hex(16)
    conn = connect(path)
    try:
        conn.execute("BEGIN IMMEDIATE")
        row = conn.execute("SELECT etag FROM sync_docs WHERE name = ?", (name,)).fetchone()
        if etag:
            if row is None or row[0] != etag:
                raise SyncError("Changed since it was read", 412)
            conn.execute(
                "UPDATE sync_docs SET data = ?, etag = ?, updated_at = ? WHERE name = ?",
                (encoded, fresh, now_ms(), name),
            )
        else:
            if row is not None:
                raise SyncError("Changed since it was read", 412)
            conn.execute(
                "INSERT INTO sync_docs (name, data, etag, updated_at) VALUES (?, ?, ?, ?)",
                (name, encoded, fresh, now_ms()),
            )
        conn.execute("COMMIT")
    except BaseException:
        if conn.in_transaction:
            conn.execute("ROLLBACK")
        raise
    finally:
        conn.close()
    return {"etag": fresh}


def delete(path: Path, name: str) -> None:
    """Removes a document; deleting one that isn't there is a no-op."""
    check_name(name)
    if not path.exists():
        return
    conn = connect(path)
    try:
        conn.execute("DELETE FROM sync_docs WHERE name = ?", (name,))
    finally:
        conn.close()
