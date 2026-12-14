"""The plugin's own headless Chromium for drawing canvas pages: checks and widgets (ADR 0264).

A canvas's checks and its widget renders used to run through Hermes's agent browser
(``tools.browser_use_cli.browser_exec``). That browser follows the agent: on a host whose terminal
runs in a Docker or SSH sandbox, Hermes launches it inside the sandbox, on the desktop that only the
``hermes-sandbox:desktop`` image carries, and refuses it on Modal, Daytona or Vercel. A widget is a
picture of the plugin's own harness page, so none of that applies to it: this draws the page in a
short-lived headless Chromium on the gateway host itself, the same binary ``browser.py`` finds for
the Gots browser, driven over CDP with a throwaway profile.

One drawing is one launch: ``page`` starts a Chromium, opens one tab, and stops the browser and
removes its profile when the caller is done. A widget is drawn at most once a minute per size and
mode, and a check four times in one launch, so the second it costs to start is the price of never
holding a browser open between renders and never sharing one with the agent's.

Run: python3 -m unittest plugin.tests.test_headless -v
"""

from __future__ import annotations

import base64
import importlib.util
import json
import logging
import shutil
import subprocess
import tempfile
import threading
import time
from contextlib import contextmanager
from pathlib import Path
from typing import Any, Dict, Iterator, List, Optional, Tuple

from . import browser as browsers

logger = logging.getLogger(__name__)

NO_CHROMIUM = (
    "No Chromium on this host to draw canvas pages with. Run `hermes tools` and install the "
    "browser, or set browser.executable_path."
)
NO_WEBSOCKETS = "Hermes's Python environment has no websockets package. Run `hermes update`."

# Why each, beyond the Gots browser's own flags: no scrollbar painted into a widget's picture, no
# sound from a page nobody hears, one colour profile so a widget looks the same on every host, and
# no GPU a server rarely has.
_FLAGS: Tuple[str, ...] = (
    "--headless=new",
    "--remote-debugging-port=0",
    "--no-first-run",
    "--no-default-browser-check",
    "--disable-background-networking",
    "--disable-component-update",
    "--disable-default-apps",
    "--disable-sync",
    "--disable-extensions",
    "--disable-features=Translate",
    "--disable-dev-shm-usage",
    "--hide-scrollbars",
    "--mute-audio",
    "--disable-gpu",
    "--force-color-profile=srgb",
)


class HeadlessError(RuntimeError):
    """A drawing that did not finish: a launch that never answered, a page that threw, a dead tab."""


class HeadlessTimeout(HeadlessError):
    """A drawing that ran out of the time it was given."""


def executable() -> Optional[str]:
    """The Chromium a drawing launches: the one the Gots browser uses."""
    return browsers.chromium_executable()


def _has_websockets() -> bool:
    try:
        return importlib.util.find_spec("websockets.sync.client") is not None
    except (ImportError, ValueError):
        return False


_install_lock = threading.Lock()
_install_started = False


def _start_install() -> None:
    """Ask Hermes for a Chromium off the thread that asked, once a process.

    Unlike the Gots browser this is asked whatever the terminal backend: the drawing runs on the
    gateway host, so a sandboxed terminal is no reason to go without one.
    """
    global _install_started
    with _install_lock:
        if _install_started:
            return
        _install_started = True
    threading.Thread(target=browsers.install_chromium, name="gots-render-chromium", daemon=True).start()


def available() -> Optional[str]:
    """Why this host can't draw a canvas page, or None when it can.

    A host with no Chromium starts Hermes's own install in the background, so the answer that says
    no is followed by a yes once the download lands.
    """
    if not _has_websockets():
        return NO_WEBSOCKETS
    if executable() is None:
        _start_install()
        return NO_CHROMIUM
    return None


def _launch(profile: Path, deadline: float) -> Tuple[subprocess.Popen, str]:
    """Start a Chromium on ``profile`` and answer it with its browser-level CDP address.

    Like the Gots browser, a kernel that refuses Chromium's own sandbox (a container, Ubuntu 23.10+)
    kills the first launch, and the second is made with the bypass Hermes uses there.
    """
    found = executable()
    if not found:
        raise HeadlessError(NO_CHROMIUM)
    log = profile / "chromium.log"
    for bypass in ((), ("--no-sandbox",)):
        if time.monotonic() >= deadline:
            raise HeadlessTimeout("The page was not drawn in time.")
        (profile / "DevToolsActivePort").unlink(missing_ok=True)
        with open(log, "ab") as handle:
            proc = subprocess.Popen(  # noqa: S603 -- the host's own browser binary, resolved above
                [
                    found,
                    *_FLAGS,
                    *bypass,
                    f"--user-data-dir={profile}",
                    "--window-size=1024,1024",
                    "about:blank",
                ],
                stdout=handle,
                stderr=handle,
                stdin=subprocess.DEVNULL,
                start_new_session=True,
            )
        try:
            port, path = browsers._devtools_endpoint(profile, proc)
            return proc, f"ws://127.0.0.1:{port}{path}"
        except browsers.BrowserError as error:
            died = proc.poll() is not None
            browsers._terminate(proc)
            # A browser still running answered nothing in time; the bypass is for one that died.
            if bypass or not died:
                logger.debug("gots: render Chromium said %s", browsers._tail(log))
                raise HeadlessError(str(error)) from None
    raise HeadlessError("The browser would not start.")


class Page:
    """One tab in a drawing's own Chromium, driven over one CDP connection.

    Every call shares the drawing's deadline, so a page that never settles costs the caller what it
    asked to spend and no more. The connection is the browser's, with the tab attached flat, so the
    commands for the page carry its session id and events arrive on the same socket.
    """

    def __init__(self, ws: Any, deadline: float) -> None:
        self._ws = ws
        self._deadline = deadline
        self._next_id = 0
        self._events: List[Dict[str, Any]] = []
        self._session = ""

    def _left(self) -> float:
        left = self._deadline - time.monotonic()
        if left <= 0:
            raise HeadlessTimeout("The page was not drawn in time.")
        return left

    def _recv(self) -> Dict[str, Any]:
        left = self._left()
        try:
            raw = self._ws.recv(timeout=left)
        except TimeoutError:
            raise HeadlessTimeout("The page was not drawn in time.") from None
        except Exception as error:  # a closed socket is a browser that is gone
            raise HeadlessError(f"The browser stopped answering ({error}).") from None
        try:
            said = json.loads(raw)
        except (TypeError, ValueError):
            return {}
        return said if isinstance(said, dict) else {}

    def send(self, method: str, params: Optional[Dict[str, Any]] = None, *, page: bool = True) -> Dict[str, Any]:
        """One CDP command, answered with its result; an error answer raises."""
        self._next_id += 1
        mine = self._next_id
        message: Dict[str, Any] = {"id": mine, "method": method, "params": params or {}}
        if page and self._session:
            message["sessionId"] = self._session
        try:
            self._ws.send(json.dumps(message))
        except Exception as error:
            raise HeadlessError(f"The browser stopped answering ({error}).") from None
        while True:
            said = self._recv()
            if said.get("id") == mine:
                if "error" in said:
                    raise HeadlessError(f"{method}: {said['error'].get('message', said['error'])}")
                return said.get("result") or {}
            if "method" in said:
                self._events.append(said)

    def _wait_for(self, method: str) -> Dict[str, Any]:
        while True:
            for index, event in enumerate(self._events):
                if event.get("method") == method and event.get("sessionId", "") == self._session:
                    return self._events.pop(index)
            said = self._recv()
            if "method" in said:
                self._events.append(said)

    def attach(self) -> None:
        target = self.send("Target.createTarget", {"url": "about:blank"}, page=False)["targetId"]
        attached = self.send("Target.attachToTarget", {"targetId": target, "flatten": True}, page=False)
        self._session = attached["sessionId"]
        self.send("Page.enable")

    def open(self, url: str) -> None:
        """Go to ``url`` and wait for its load event."""
        self._events = [one for one in self._events if one.get("method") != "Page.loadEventFired"]
        answer = self.send("Page.navigate", {"url": url})
        if answer.get("errorText"):
            raise HeadlessError(f"The page didn't open: {answer['errorText']}")
        self._wait_for("Page.loadEventFired")

    def emulate(self, width: int, height: int, mode: str, scale: float = 1) -> None:
        """Draw at ``width`` × ``height`` CSS pixels, ``scale`` device pixels each, in ``mode``."""
        self.send(
            "Emulation.setDeviceMetricsOverride",
            {"width": int(width), "height": int(height), "deviceScaleFactor": scale, "mobile": False},
        )
        self.send(
            "Emulation.setEmulatedMedia",
            {"media": "screen", "features": [{"name": "prefers-color-scheme", "value": mode}]},
        )

    def evaluate(self, expression: str) -> Any:
        """The value of ``expression`` in the page, awaited when it is a promise."""
        answer = self.send(
            "Runtime.evaluate",
            {"expression": expression, "awaitPromise": True, "returnByValue": True},
        )
        thrown = answer.get("exceptionDetails")
        if thrown:
            detail = (thrown.get("exception") or {}).get("description") or thrown.get("text")
            raise HeadlessError(f"The page threw: {detail or 'an error'}")
        return (answer.get("result") or {}).get("value")

    def call(self, function: str, *args: Any) -> Any:
        """``function(...args)`` in the page, each argument handed over as the JSON it is."""
        return self.evaluate(f"{function}({', '.join(json.dumps(one) for one in args)})")

    def screenshot(self, path: Path) -> str:
        """Write what the page draws now to ``path`` as a PNG, answering where it landed."""
        answer = self.send("Page.captureScreenshot", {"format": "png", "fromSurface": True})
        try:
            png = base64.b64decode(answer["data"])
        except (KeyError, TypeError, ValueError):
            raise HeadlessError("The browser answered no screenshot.") from None
        Path(path).write_bytes(png)
        return str(path)


def _connect(cdp_url: str, left: float) -> Any:
    from websockets.sync.client import connect

    try:
        # Loopback must never be dialled through a proxy the host set for the internet.
        return connect(cdp_url, open_timeout=min(10.0, left), max_size=None, proxy=None)
    except TypeError:  # a websockets older than the proxy argument
        return connect(cdp_url, open_timeout=min(10.0, left), max_size=None)


@contextmanager
def page(timeout_s: float) -> Iterator[Page]:
    """A fresh tab in a Chromium of its own, gone with its profile once the caller is done.

    Everything inside the block, the launch included, shares ``timeout_s``.
    """
    deadline = time.monotonic() + float(timeout_s)
    profile = Path(tempfile.mkdtemp(prefix="gots-render-"))
    proc: Optional[subprocess.Popen] = None
    try:
        proc, cdp_url = _launch(profile, deadline)
        try:
            socket = _connect(cdp_url, max(0.1, deadline - time.monotonic()))
        except Exception as error:
            raise HeadlessError(f"The browser didn't take a connection ({error}).") from None
        # The connection as a context, which is how websockets 17 asks to be held and closes it on
        # the way out whatever the drawing did.
        with socket as ws:
            drawing = Page(ws, deadline)
            drawing.attach()
            yield drawing
    finally:
        if proc is not None:
            browsers._terminate(proc)
        shutil.rmtree(profile, ignore_errors=True)
