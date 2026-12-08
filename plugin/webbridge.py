"""Kimi WebBridge: the user's own signed-in Chrome, as a second browser a bot can be given.

WebBridge is Moonshot's bridge between an agent and a real Chrome or Edge: an extension in the
browser and a daemon beside it, on ``127.0.0.1:10086`` of the computer the browser runs on. It
answers ``GET /status`` and ``POST /command`` and nothing else, and it checks no caller, so whoever
reaches the port drives the browser with every login the user holds there.

A bot's host is often not that computer, so the address is the bot's own setting: the daemon's
loopback where Hermes runs beside the browser, or an ``https`` address a tunnel the user runs puts in
front of it (Tailscale, for one). Plain ``http`` is refused anywhere but loopback, since it would
carry the browser's pages and every command in the clear.

A bot browses in one of three modes (``mode``): the built-in browser alone, as before; WebBridge
alongside it, so the bot keeps headless browsing for plain pages and uses the user's Chrome where a
task needs their logins; or WebBridge alone, with the built-in browser's tools switched off.

This module holds the setting and asks the daemon how it is. ``info`` reads only the last answer and
starts the next on a thread, so a computer that is asleep never slows the read every screen waits on.
"""

from __future__ import annotations

import ipaddress
import json
import logging
import threading
import time
import urllib.error
import urllib.request
from pathlib import Path
from typing import Any, Dict, Optional, Tuple
from urllib.parse import urlsplit

logger = logging.getLogger(__name__)

FEATURE = "webbridge"
OBJECT = "gots.webbridge"
SETTING = "webbridge"

DEFAULT_URL = "http://127.0.0.1:10086"
# Long enough for a tunnel's round trip to a computer on another network; short enough that the
# screen asking learns a sleeping computer is away before the reader gives up on it.
STATUS_TIMEOUT_S = 8.0
# How long an answer stands for `info`, which is read on every screen that opens.
STATUS_FRESH_S = 30.0

# What the daemon's state is, as a word the app acts on: one per row of the failures a caller can
# tell apart from here (a reverse proxy in front of a dead daemon answers 502s or empty bodies).
READY = "ready"
NO_EXTENSION = "no_extension"
DAEMON_DOWN = "daemon_down"
UNREACHABLE = "unreachable"
NOT_WEBBRIDGE = "not_webbridge"
UNKNOWN = "unknown"

BUILTIN = "builtin"
ALONGSIDE = "alongside"
ONLY = "webbridge"
MODES = (BUILTIN, ALONGSIDE, ONLY)

_LOOPBACK_NAMES = frozenset({"localhost"})


class AddressRefused(ValueError):
    """An address the setting won't hold, with the code the app acts on."""

    def __init__(self, message: str, code: str) -> None:
        super().__init__(message)
        self.code = code


def _loopback(host: str) -> bool:
    if host.lower() in _LOOPBACK_NAMES:
        return True
    try:
        return ipaddress.ip_address(host).is_loopback
    except ValueError:
        return False


def address(raw: Any) -> str:
    """The daemon's address as the setting keeps it: a scheme, a host, maybe a port, no path.

    ``https`` anywhere, ``http`` only on loopback. A path, a query or a login in the address is
    refused rather than dropped, so what is kept is exactly what was typed less a trailing slash.
    """
    if not isinstance(raw, str) or not raw.strip():
        raise AddressRefused("Type the address WebBridge answers on.", "bad_address")
    text = raw.strip().rstrip("/")
    try:
        parts = urlsplit(text)
        port = parts.port
    except ValueError:
        raise AddressRefused("That isn't a web address.", "bad_address") from None
    host = parts.hostname or ""
    if parts.scheme not in ("http", "https") or not host:
        raise AddressRefused("That isn't a web address.", "bad_address")
    if parts.username or parts.password or parts.path or parts.query or parts.fragment:
        raise AddressRefused(
            "Give WebBridge's address alone, with no path, query or login.", "bad_address"
        )
    if parts.scheme == "http" and not _loopback(host):
        raise AddressRefused(
            "Plain http is only allowed on this host's own loopback. Put WebBridge behind https "
            "to reach it from another computer.",
            "insecure_address",
        )
    netloc = host if ":" not in host else f"[{host}]"
    if port is not None:
        netloc = f"{netloc}:{port}"
    return f"{parts.scheme}://{netloc.lower()}"


def settings(path: Path) -> Dict[str, Any]:
    """The bot's WebBridge setting: its mode, the address, whether page scripts may run.

    A store that can't be read, or a row that isn't this shape, reads as the built-in browser alone at
    the default address: a bot must never be handed the user's browser because its setting was
    unreadable.
    """
    held: Any = None
    try:
        from .store import get_setting

        held = get_setting(path, SETTING)
    except Exception:
        logger.debug("gots: couldn't read the WebBridge setting", exc_info=True)
    held = held if isinstance(held, dict) else {}
    url = held.get("url")
    try:
        url = address(url) if url else DEFAULT_URL
    except AddressRefused:
        url = DEFAULT_URL
    return {
        "mode": held["mode"] if held.get("mode") in MODES else BUILTIN,
        "url": url,
        "scripts": held.get("scripts") is True,
    }


def save(path: Path, body: Any) -> Dict[str, Any]:
    """Writes any of ``mode``, ``url`` and ``scripts`` and answers the whole setting.

    Every field is checked before anything is written, so a refused address leaves a mode picked in
    the same request unwritten too. ``url`` null puts the default back.
    """
    if not isinstance(body, dict):
        raise AddressRefused("Send the setting as an object.", "bad_request")
    held = settings(path)
    if "mode" in body:
        if body["mode"] not in MODES:
            raise AddressRefused(f"mode must be one of {', '.join(MODES)}.", "bad_request")
        held["mode"] = body["mode"]
    if "scripts" in body:
        if not isinstance(body["scripts"], bool):
            raise AddressRefused("scripts must be true or false.", "bad_request")
        held["scripts"] = body["scripts"]
    if "url" in body:
        held["url"] = DEFAULT_URL if body["url"] is None else address(body["url"])
    from .store import put_setting

    put_setting(path, SETTING, held)
    return settings(path)


def probe(url: str, timeout: float = STATUS_TIMEOUT_S) -> Dict[str, Any]:
    """Asks the daemon at ``url`` how it is, and answers one state word with what it said.

    Never raises: every way the ask can end is a state, since the answer is for a screen to draw.
    """
    request = urllib.request.Request(f"{url}/status", headers={"Accept": "application/json"})
    try:
        with urllib.request.urlopen(request, timeout=timeout) as response:  # noqa: S310 -- checked
            body = response.read(64 * 1024)
    except urllib.error.HTTPError as error:
        # A tunnel or proxy in front of a dead daemon answers for it with a gateway error.
        state = DAEMON_DOWN if error.code in (502, 503, 504) else NOT_WEBBRIDGE
        return _status(state)
    except (urllib.error.URLError, OSError, ValueError):
        return _status(UNREACHABLE)
    if not body.strip():
        # The same proxy answers empty bodies for a while before its first 502.
        return _status(DAEMON_DOWN)
    try:
        said = json.loads(body)
    except ValueError:
        return _status(NOT_WEBBRIDGE)
    if not isinstance(said, dict) or "running" not in said:
        return _status(NOT_WEBBRIDGE)
    version = said.get("version") if isinstance(said.get("version"), str) else None
    update = any(said.get(key) for key in ("version_mismatch", "skill_mismatch", "update_available"))
    if said.get("running") is not True:
        return _status(DAEMON_DOWN, version, update)
    if said.get("extension_connected") is not True:
        return _status(NO_EXTENSION, version, update)
    return _status(READY, version, update)


def _status(state: str, version: Optional[str] = None, update: bool = False) -> Dict[str, Any]:
    return {"state": state, "version": version, "update": update, "checked_at": int(time.time())}


_cache: Dict[str, Tuple[float, Dict[str, Any]]] = {}
_asking: set = set()
_cache_lock = threading.Lock()


def status(url: str) -> Dict[str, Any]:
    """Asks now, and keeps the answer for ``cached``. For a route a reader is waiting on."""
    answer = probe(url)
    with _cache_lock:
        _cache[url] = (time.monotonic(), answer)
    return answer


def cached(url: str) -> Dict[str, Any]:
    """The last answer for ``url``, starting a fresh ask on a thread once it is stale.

    Answers ``unknown`` until the first ask lands, and never waits on the daemon itself.
    """
    with _cache_lock:
        held = _cache.get(url)
        fresh = held is not None and time.monotonic() - held[0] < STATUS_FRESH_S
        start = not fresh and url not in _asking
        if start:
            _asking.add(url)
    if start:
        threading.Thread(target=_refresh, args=(url,), name="gots-webbridge", daemon=True).start()
    return held[1] if held is not None else _status(UNKNOWN)


def _refresh(url: str) -> None:
    try:
        status(url)
    finally:
        with _cache_lock:
            _asking.discard(url)


def record(held: Dict[str, Any], answer: Dict[str, Any]) -> Dict[str, Any]:
    """The route pair's answer: the setting, the default address, and how the daemon is."""
    return {"object": OBJECT, **held, "default_url": DEFAULT_URL, "status": answer}


COMMAND_TIMEOUT_S = 120.0
# A reply is cut here: a page's text or a tree is read by a model, and a reply the size of a whole
# page's markup would crowd out the turn it was asked for.
REPLY_MAX = 4 * 1024 * 1024


class CommandFailed(RuntimeError):
    """A command that didn't do what was asked, with the code the caller acts on.

    The daemon's own codes (``extension_not_connected`` and the rest) come through as it sent them;
    the ones a caller can only tell from here are ``unreachable``, ``daemon_down`` and
    ``not_webbridge``, the same words ``probe`` answers.
    """

    def __init__(self, message: str, code: str) -> None:
        super().__init__(message)
        self.code = code


def command(
    url: str,
    action: str,
    args: Optional[Dict[str, Any]] = None,
    session: str = "",
    timeout: float = COMMAND_TIMEOUT_S,
) -> Any:
    """Sends one action to the daemon at ``url`` in the tab group ``session``, and answers its data.

    Raises ``CommandFailed`` with a code for every way it can fail, so no caller reads a message.
    """
    payload = json.dumps({"action": action, "args": args or {}, "session": session}).encode()
    request = urllib.request.Request(
        f"{url}/command",
        data=payload,
        method="POST",
        headers={"Content-Type": "application/json", "Accept": "application/json"},
    )
    try:
        with urllib.request.urlopen(request, timeout=timeout) as response:  # noqa: S310 -- checked
            body = response.read(REPLY_MAX + 1)
    except urllib.error.HTTPError as error:
        if error.code in (502, 503, 504):
            raise CommandFailed(_DOWN, DAEMON_DOWN) from None
        body = error.read(REPLY_MAX + 1)
    except TimeoutError:
        raise CommandFailed(
            f"WebBridge didn't answer {action} in {int(timeout)} seconds.", "timeout"
        ) from None
    except (urllib.error.URLError, OSError, ValueError):
        raise CommandFailed(_UNREACHABLE, UNREACHABLE) from None
    if not body.strip():
        raise CommandFailed(_DOWN, DAEMON_DOWN)
    if len(body) > REPLY_MAX:
        raise CommandFailed("WebBridge's reply was too large to read.", "too_large")
    try:
        said = json.loads(body)
    except ValueError:
        raise CommandFailed(_NOT_WEBBRIDGE, NOT_WEBBRIDGE) from None
    if not isinstance(said, dict) or "ok" not in said:
        raise CommandFailed(_NOT_WEBBRIDGE, NOT_WEBBRIDGE)
    if said.get("ok") is not True:
        error = said.get("error") if isinstance(said.get("error"), dict) else {}
        code = error.get("code") if isinstance(error.get("code"), str) else "unknown"
        message = error.get("message") if isinstance(error.get("message"), str) else ""
        raise CommandFailed(message or f"WebBridge refused {action}.", code)
    return said.get("data")


_DOWN = "WebBridge's daemon isn't answering on the user's computer. Ask them to start it."
_UNREACHABLE = "WebBridge can't be reached: the user's computer, or the way to it, is down."
_NOT_WEBBRIDGE = "Something other than WebBridge answered at this bot's WebBridge address."
