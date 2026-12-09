"""The phone's view of the user's own Chrome: a WebBridge bot's tab drawn and driven from Gots.

The built-in browser's screen (``browser_routes.py``) holds a CDP socket and is fed a screencast. A
WebBridge daemon answers one request at a time and has no stream, so this view asks it again for
every frame: ``Page.captureScreenshot`` through its ``cdp`` action, kept for ``FRAME_KEEP_S`` so two
readers asking at once cost one capture. Input goes the same way, as the ``Input.*`` events the
built-in pump sends, and only while the user holds the browser (``webbridge.hold``): a tap that
reached the page mid-turn would move a page the bot is reading.

Which tab: the daemon's ``session`` is a tab group, one per Hermes task (``webbridge_tools._group``),
and its ``cdp`` action drives that group's current tab. The view follows the task the screen names
(its Browser tab row, ``webbridge:<task>``), or the newest WebBridge task where it names none.

Nothing here runs a script in the user's page unless the bot's page scripts are on: the address and
title come from ``Page.getNavigationHistory``, the size from ``Page.getLayoutMetrics``, and Back is a
history entry rather than ``history.back()``. Only the question of which field a tap focused is a
script, so with scripts off a tap answers no field and the phone's Type is how a reader types.
"""

from __future__ import annotations

import base64
import hmac
import secrets
import threading
import time
from pathlib import Path
from typing import Any, Dict, Optional

from . import browser_sessions, webbridge
from .browser import FOCUS_JS, _addressable, _read_field

FEATURE = "webbridge_view"
# How long one capture answers for: the phone asks about twice a second, and a second reader (or a
# retry) inside this window is drawn the same frame rather than a second round trip to the computer.
FRAME_KEEP_S = 0.3
# A frame is a JPEG at this quality: small enough to cross a tunnel twice a second, sharp enough to
# read a sign-in form on a phone.
FRAME_QUALITY = 60
# Short, since the screen asks again on its own: a sleeping computer is said in seconds, not minutes.
VIEW_TIMEOUT_S = 10.0
_FRAME_REPLY = 8 * 1024 * 1024
_KEYS = {"Enter": 13, "Backspace": 8, "Tab": 9, "Escape": 27}
ACTIONS = frozenset({"click", "scroll", "text", "key", "go", "back", "reload"})


class ViewRefused(RuntimeError):
    """What the view can't do, with the code the app acts on."""

    def __init__(self, message: str, code: str) -> None:
        super().__init__(message)
        self.code = code


_lock = threading.Lock()
# Per bot (the store's path): the token a frame is fetched with, the last capture and the task
# group it showed, and the size the last read measured, which a tap's fraction is measured against.
_views: Dict[str, Dict[str, Any]] = {}


def _view(path: Path) -> Dict[str, Any]:
    with _lock:
        held = _views.get(str(path))
        if held is None:
            held = {"token": secrets.token_urlsafe(24), "frame": None, "frame_at": 0.0,
                    "frame_group": "", "viewport": (0, 0), "group": ""}
            _views[str(path)] = held
        return held


def group_for(home: Path, session: Optional[str] = None) -> Optional[str]:
    """The tab group a screen draws: the row it names, else the newest WebBridge task's."""
    from .webbridge_tools import _group

    rows = [row for row in browser_sessions.recent(home, 20) if row.get("browser") == "webbridge"]
    if session:
        rows = [row for row in rows if row.get("id") == session]
    if not rows:
        return None
    task = str(rows[0].get("id") or "").split(":", 1)[-1]
    return _group(task, None) if task else None


def _held(path: Path) -> Dict[str, Any]:
    held = webbridge.settings(path)
    if held["mode"] not in (webbridge.ALONGSIDE, webbridge.ONLY):
        raise ViewRefused("This bot doesn't use your Chrome.", "webbridge_off")
    return held


def _cdp(url: str, group: str, method: str, params: Optional[Dict[str, Any]] = None, **kw: Any) -> Any:
    try:
        return webbridge.command(
            url, "cdp", {"method": method, "params": params or {}}, group,
            timeout=VIEW_TIMEOUT_S, **kw,
        )
    except webbridge.CommandFailed as failed:
        raise ViewRefused(str(failed), failed.code) from None


def state(path: Path, home: Path, session: Optional[str] = None) -> Dict[str, Any]:
    """What the user's Chrome shows in the task's tab, in the built-in screen's shape (``Browser.state``).

    ``alive`` is false where there is nothing to draw — no WebBridge task yet — rather than a refusal,
    as the built-in screen reads a browser that isn't running.
    """
    held = _held(path)
    view = _view(path)
    control = webbridge.holder(path)["control"]
    group = group_for(home, session)
    blank = {"alive": False, "url": "", "title": "", "viewport": {"w": 0, "h": 0},
             "control": control, "frame": 0.0, "token": "", "group": ""}
    if not group:
        return blank
    history = _cdp(held["url"], group, "Page.getNavigationHistory")
    metrics = _cdp(held["url"], group, "Page.getLayoutMetrics")
    entries = history.get("entries") if isinstance(history, dict) else None
    index = history.get("currentIndex") if isinstance(history, dict) else None
    entry = entries[index] if isinstance(entries, list) and isinstance(index, int) and 0 <= index < len(entries) else {}
    box = {}
    if isinstance(metrics, dict):
        box = metrics.get("cssLayoutViewport") or metrics.get("layoutViewport") or {}
    width, height = int(box.get("clientWidth") or 0), int(box.get("clientHeight") or 0)
    with _lock:
        view["viewport"], view["group"] = (width, height), group
        frame_at = view["frame_at"] if view["frame_group"] == group else 0.0
    return {
        "alive": True,
        "url": str(entry.get("url") or "") if isinstance(entry, dict) else "",
        "title": str(entry.get("title") or "") if isinstance(entry, dict) else "",
        "viewport": {"w": width, "h": height},
        "control": control,
        "frame": frame_at,
        "token": view["token"],
        "group": group,
    }


def admits(path: Path, token: str) -> bool:
    """Whether ``token`` is this bot's frame token: an ``<img>`` carries no key, so this is the key."""
    return bool(token) and hmac.compare_digest(token, _view(path)["token"])


def frame(path: Path) -> bytes:
    """The newest frame of the group the last read was about, captured now or kept from a moment ago."""
    held = _held(path)
    view = _view(path)
    with _lock:
        group = view["group"]
        if group and view["frame_group"] == group and time.time() - view["frame_at"] < FRAME_KEEP_S:
            return view["frame"]
    if not group:
        raise ViewRefused("Nothing is drawn yet.", "no_page")
    shot = _cdp(
        held["url"], group, "Page.captureScreenshot",
        {"format": "jpeg", "quality": FRAME_QUALITY}, limit=_FRAME_REPLY,
    )
    raw = shot.get("data") if isinstance(shot, dict) else None
    try:
        blob = base64.b64decode(raw, validate=True) if isinstance(raw, str) else b""
    except ValueError:
        blob = b""
    if not blob.startswith(b"\xff\xd8"):
        raise ViewRefused("Your Chrome sent no picture of the page.", "bad_capture")
    with _lock:
        view["frame"], view["frame_at"], view["frame_group"] = blob, time.time(), group
    return blob


def act(path: Path, action: Any) -> Dict[str, Any]:
    """One input from the phone, sent to the group the last read was about, while the user holds it."""
    if not isinstance(action, dict) or action.get("type") not in ACTIONS:
        raise ViewRefused("An action names a type: click, scroll, text, key, go, back or reload.", "bad_request")
    held = _held(path)
    if not webbridge.human_holds(path):
        raise ViewRefused("Take your Chrome over to use the page.", "not_held")
    view = _view(path)
    with _lock:
        group, (width, height) = view["group"], view["viewport"]
    if not group:
        raise ViewRefused("Nothing is drawn yet.", "no_page")
    url, kind = held["url"], action["type"]
    send = lambda method, params=None: _cdp(url, group, method, params)  # noqa: E731
    answer: Dict[str, Any] = {"type": kind, "focus": None}
    if kind == "click":
        try:
            x, y = float(action["x"]) * width, float(action["y"]) * height
        except (KeyError, TypeError, ValueError):
            raise ViewRefused("A tap names where it landed.", "bad_request") from None
        # A move before the press, as the built-in pump sends: a page that has just replaced its
        # document has nothing hovered, and a press with nothing hovered is dropped.
        send("Input.dispatchMouseEvent", {"type": "mouseMoved", "x": x, "y": y, "button": "none",
                                          "buttons": 0, "pointerType": "mouse"})
        for event, buttons in (("mousePressed", 1), ("mouseReleased", 0)):
            send("Input.dispatchMouseEvent", {"type": event, "x": x, "y": y, "button": "left",
                                              "buttons": buttons, "clickCount": 1, "pointerType": "mouse"})
        if held["scripts"]:
            answer["focus"] = _focus(url, group)
        return answer
    if kind == "scroll":
        send("Input.dispatchMouseEvent", {"type": "mouseWheel", "x": width / 2, "y": height / 2,
                                          "deltaX": 0, "deltaY": float(action.get("dy") or 0)})
        return answer
    if kind == "text":
        send("Input.insertText", {"text": str(action.get("text") or "")})
        return answer
    if kind == "key":
        key = str(action.get("key") or "")
        code = _KEYS.get(key)
        if code is None:
            raise ViewRefused(f"No such key: {key[:20]!r}.", "bad_request")
        for event in ("keyDown", "keyUp"):
            send("Input.dispatchKeyEvent", {"type": event, "key": key, "code": key,
                                            "windowsVirtualKeyCode": code, "nativeVirtualKeyCode": code})
        return answer
    if kind == "go":
        address = str(action.get("url") or "")
        if not _addressable(address):
            raise ViewRefused(f"That is not an address a browser opens: {address[:40]!r}.", "bad_address")
        send("Page.navigate", {"url": address})
        return answer
    if kind == "back":
        history = send("Page.getNavigationHistory")
        index = history.get("currentIndex") if isinstance(history, dict) else None
        entries = history.get("entries") if isinstance(history, dict) else None
        if isinstance(index, int) and index > 0 and isinstance(entries, list) and index - 1 < len(entries):
            send("Page.navigateToHistoryEntry", {"entryId": entries[index - 1].get("id")})
        return answer
    send("Page.reload")
    return answer


def _focus(url: str, group: str) -> Optional[Dict[str, Any]]:
    """The field a tap focused, asked with the built-in screen's own script; nothing on any failure."""
    try:
        found = webbridge.command(url, "evaluate", {"code": FOCUS_JS}, group, timeout=VIEW_TIMEOUT_S)
    except webbridge.CommandFailed:
        return None
    return _read_field(found.get("value") if isinstance(found, dict) else found)
