"""Host-level Hermes peer management (`bot_peers` in `config.yaml` + `HERMES_PEER_<NAME>_KEY` in `.env`).

Writes go through Hermes's ``hermes_cli.config.load_config`` / ``save_config`` and
``link.set_env`` inside ``profile_scope(home)`` — never mutating ``os.environ`` and never
returning plaintext keys over HTTP.
"""

from __future__ import annotations

import logging
import re
from pathlib import Path
from typing import Any, Callable, Dict, List, Optional, Tuple

from . import config_keys, credentials, external_agents, link
from .external_agents import ExternalAgentError as PeerError
from .external_agents import SLUG_RE
from .profile_scope import profile_scope

logger = logging.getLogger(__name__)

FEATURE = "hermes_peers"
MAX_PEERS = 50
RESERVED_NAMES = frozenset({"mcp"})
ConfigIO = Tuple[Callable[[], Dict[str, Any]], Callable[[Dict[str, Any]], Any]]


def env_key(name: str) -> str:
    """The `.env` variable name Hermes uses for a peer's API key (`HERMES_PEER_<NAME>_KEY`)."""
    token = re.sub(r"[^A-Za-z0-9]+", "_", name.strip()).upper().strip("_")
    return f"HERMES_PEER_{token}_KEY"


def _validate_name(raw: Any) -> str:
    name = str(raw or "").strip().lower()
    if not SLUG_RE.match(name):
        raise PeerError(
            "Peer name must be 1–64 lowercase letters, digits, '.', '_' or '-', starting with a letter or digit.",
            400,
        )
    if name in RESERVED_NAMES:
        raise PeerError(f"Peer name '{name}' is reserved.", 400)
    return name


def _config_io() -> ConfigIO:
    try:
        from hermes_cli.config import load_config, save_config  # type: ignore[import-not-found]
    except ImportError as err:
        raise PeerError("This host cannot read or write Hermes config.yaml.", 501) from err
    return load_config, save_config


def list_peers(home: Path) -> List[Dict[str, Any]]:
    """Every Hermes peer in ``config.yaml``'s ``bot_peers`` (metadata only; never plaintext keys)."""
    cfg_path = home / "config.yaml"
    cfg = config_keys.load(cfg_path) if cfg_path.is_file() else {}
    raw = cfg.get("bot_peers")
    if not isinstance(raw, dict):
        return []
    rows: List[Dict[str, Any]] = []
    with profile_scope(home):
        for name, meta in sorted(raw.items()):
            if not isinstance(name, str) or not isinstance(meta, dict):
                continue
            url = str(meta.get("url") or "").strip()
            if not url:
                continue
            rows.append(
                {
                    "name": name,
                    "url": url,
                    "key_set": credentials.present(env_key(name)),
                }
            )
    return rows


def upsert_peer(
    home: Path,
    payload: Dict[str, Any],
    *,
    config_io: Optional[ConfigIO] = None,
    env_writer: Optional[Callable[[Path, str, str], None]] = None,
) -> Dict[str, Any]:
    """Add or update one Hermes peer in ``bot_peers`` and (if provided) write its key to ``.env``."""
    name = _validate_name(payload.get("name"))
    url = external_agents.validate_url(str(payload.get("url") or ""))
    key = str(payload.get("key") or "").strip()
    target_env = env_key(name)

    load_cfg, save_cfg = config_io if config_io is not None else _config_io()
    write_env = env_writer or link.set_env

    with profile_scope(home):
        cfg = load_cfg()
        if not isinstance(cfg, dict):
            cfg = {}
        peers = cfg.get("bot_peers")
        if not isinstance(peers, dict):
            peers = {}
            cfg["bot_peers"] = peers
        for other_name in peers:
            if other_name != name and env_key(str(other_name)) == target_env:
                raise PeerError(
                    f"Peer '{name}' collides with '{other_name}' on env var {target_env}.",
                    409,
                )
        if name not in peers and len(peers) >= MAX_PEERS:
            raise PeerError(f"At most {MAX_PEERS} Hermes peers can be configured on one host.", 400)
        existing = peers.get(name) if isinstance(peers.get(name), dict) else {}
        if existing.get("url") != url or name not in peers:
            entry = dict(existing)
            entry["url"] = url
            peers[name] = entry
            save_cfg(cfg)
        key_already_set = credentials.present(target_env)

    if key:
        write_env(home, target_env, key)

    return {
        "name": name,
        "url": url,
        "key_set": bool(key) or key_already_set,
    }


def remove_peer(
    home: Path,
    peer_name: str,
    *,
    config_io: Optional[ConfigIO] = None,
    env_writer: Optional[Callable[[Path, str, str], None]] = None,
) -> bool:
    """Remove one Hermes peer from ``bot_peers`` and clear its `.env` key."""
    name = _validate_name(peer_name)
    load_cfg, save_cfg = config_io if config_io is not None else _config_io()
    write_env = env_writer or link.set_env

    with profile_scope(home):
        cfg = load_cfg()
        if not isinstance(cfg, dict):
            return False
        peers = cfg.get("bot_peers")
        if not isinstance(peers, dict) or name not in peers:
            return False
        del peers[name]
        save_cfg(cfg)

    try:
        write_env(home, env_key(name), "")
    except Exception:
        logger.debug("gots: couldn't clear %s after removing peer %s", env_key(name), name, exc_info=True)
    return True


MESH_FEATURE = "peers_mesh"


def parse_mesh(body: Any) -> Tuple[bool, List[Dict[str, Any]]]:
    """Whether a Connect all press connects or disconnects, and the peers it names.

    Each peer is ``{name, url, key?}``; a disconnect needs only the names. Names are checked here, so
    a body the background work would refuse is refused before the route answers.
    """
    if not isinstance(body, dict):
        raise PeerError("Expected a JSON object.", 400)
    connect = body.get("connect")
    if not isinstance(connect, bool):
        raise PeerError("connect must be true or false.", 400)
    raw = body.get("peers")
    if not isinstance(raw, list):
        raise PeerError("peers must be a list.", 400)
    if len(raw) > MAX_PEERS:
        raise PeerError(f"At most {MAX_PEERS} Hermes peers can be configured on one host.", 400)
    rows: List[Dict[str, Any]] = []
    for item in raw:
        if not isinstance(item, dict):
            raise PeerError("Each peer must be an object.", 400)
        name = _validate_name(item.get("name"))
        if connect:
            url = external_agents.validate_url(str(item.get("url") or ""))
            rows.append({"name": name, "url": url, "key": str(item.get("key") or "")})
        else:
            rows.append({"name": name})
    return connect, rows


def apply_mesh(
    home: Path,
    connect: bool,
    rows: List[Dict[str, Any]],
    *,
    config_io: Optional[ConfigIO] = None,
    env_writer: Optional[Callable[[Path, str, str], None]] = None,
) -> Dict[str, str]:
    """Adds every peer in ``rows`` (connect) or removes each one (disconnect), one at a time.

    Answers the peers that failed, by name, with why. One peer's refusal never stops the rest, and a
    peer already gone counts as removed.
    """
    failed: Dict[str, str] = {}
    for row in rows:
        try:
            if connect:
                upsert_peer(home, row, config_io=config_io, env_writer=env_writer)
            else:
                remove_peer(home, row["name"], config_io=config_io, env_writer=env_writer)
        except PeerError as err:
            failed[row["name"]] = str(err)
        except Exception as err:  # noqa: BLE001 - one peer's crash is that peer's failure
            logger.warning("gots: mesh %s failed for %s", "add" if connect else "remove", row["name"], exc_info=True)
            failed[row["name"]] = str(err) or "failed"
    return failed
