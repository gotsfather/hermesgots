"""Host-level Hermes peer management (`bot_peers` in `config.yaml` + `HERMES_PEER_<NAME>_KEY` in `.env`).

``hermes peer add/remove/list`` manages cross-host Hermes gateways in ``config.yaml`` under
``bot_peers`` with each peer's API key stored in ``.env`` as ``HERMES_PEER_<NAME>_KEY``. This
module exposes those same operations over plugin routes so the Gots app can automatically mesh
every linked Hermes host with every other linked host without SSH or manual CLI commands.

Writes go through Hermes's own ``hermes_cli.config.load_config`` / ``save_config`` and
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
    return name


def _key_present(home: Path, key_name: str) -> bool:
    try:
        lookup = credentials.env_lookup()
    except ImportError:
        return False
    try:
        with profile_scope(home):
            return bool(lookup(key_name))
    except Exception:
        return False


def _config_io() -> Tuple[Callable[[], Dict[str, Any]], Callable[[Dict[str, Any]], Any]]:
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
                "key_set": _key_present(home, env_key(name)),
            }
        )
    return rows


def upsert_peer(
    home: Path,
    payload: Dict[str, Any],
    *,
    config_io: Optional[Tuple[Callable[[], Dict[str, Any]], Callable[[Dict[str, Any]], Any]]] = None,
    env_writer: Optional[Callable[[Path, str, str], None]] = None,
) -> Dict[str, Any]:
    """Add or update one Hermes peer in ``bot_peers`` and (if provided) write its key to ``.env``."""
    name = _validate_name(payload.get("name"))
    url = external_agents.validate_url(str(payload.get("url") or ""))
    key = str(payload.get("key") or "").strip()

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
        if name not in peers and len(peers) >= MAX_PEERS:
            raise PeerError(f"At most {MAX_PEERS} Hermes peers can be configured on one host.", 400)
        existing = peers.get(name) if isinstance(peers.get(name), dict) else {}
        entry = dict(existing)
        entry["url"] = url
        peers[name] = entry
        save_cfg(cfg)

    if key:
        write_env(home, env_key(name), key)

    return {
        "name": name,
        "url": url,
        "key_set": bool(key) or _key_present(home, env_key(name)),
    }


def remove_peer(
    home: Path,
    peer_name: str,
    *,
    config_io: Optional[Tuple[Callable[[], Dict[str, Any]], Callable[[Dict[str, Any]], Any]]] = None,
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
