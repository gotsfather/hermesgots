"""Run: python3 -m unittest plugin.tests.test_headless -v

The plugin's own headless Chromium (ADR 0264): what the probe answers, how one tab is driven over
CDP, and, where this machine has a Chromium, a real drawing of the harness page.
"""

from __future__ import annotations

import base64
import importlib.util
import inspect
import json
import struct
import sys
import tempfile
import time
import unittest
from pathlib import Path
from typing import Any, Callable, Dict, List
from unittest.mock import patch

from plugin import canvas_checks, canvas_widgets, headless
from plugin import browser as browsers

PNG = b"\x89PNG\r\n\x1a\n" + b"\0" * 8


class FakeSocket:
    """A browser's CDP socket: each command answered by ``answer``, which hands back the messages
    the browser would send for it (its reply, and any events), in order."""

    def __init__(self, answer: Callable[[Dict[str, Any]], List[Dict[str, Any]]]) -> None:
        self.sent: List[Dict[str, Any]] = []
        self.inbox: List[str] = []
        self._answer = answer

    def send(self, raw: str) -> None:
        message = json.loads(raw)
        self.sent.append(message)
        self.inbox.extend(json.dumps(one) for one in self._answer(message))

    def recv(self, timeout: float = 0) -> str:
        if not self.inbox:
            raise TimeoutError
        return self.inbox.pop(0)

    def close(self) -> None:
        pass


def browser_like(message: Dict[str, Any]) -> List[Dict[str, Any]]:
    """What a Chromium answers each command a drawing sends, the load event landing before the
    navigation's own reply the way a fast page's does."""
    ident, method = message["id"], message["method"]
    session = message.get("sessionId", "")
    if method == "Target.createTarget":
        return [{"id": ident, "result": {"targetId": "T1"}}]
    if method == "Target.attachToTarget":
        return [{"method": "Target.attachedToTarget", "params": {}}, {"id": ident, "result": {"sessionId": "S1"}}]
    if method == "Page.navigate":
        return [
            {"method": "Page.loadEventFired", "params": {}, "sessionId": session},
            {"id": ident, "result": {"frameId": "F1"}, "sessionId": session},
        ]
    if method == "Runtime.evaluate":
        expression = message["params"]["expression"]
        if "throws" in expression:
            return [{"id": ident, "result": {"result": {}, "exceptionDetails": {
                "text": "Uncaught", "exception": {"description": "Error: it threw"}}}}]
        return [{"id": ident, "result": {"result": {"type": "object", "value": {"echo": expression}}}}]
    if method == "Page.captureScreenshot":
        return [{"id": ident, "result": {"data": base64.b64encode(PNG).decode("ascii")}}]
    if method == "Emulation.setDeviceMetricsOverride" and message["params"]["width"] < 0:
        return [{"id": ident, "error": {"code": -32602, "message": "Invalid width"}}]
    return [{"id": ident, "result": {}}]


class ProbeTest(unittest.TestCase):
    def setUp(self) -> None:
        patcher = patch.object(headless, "_install_started", False)
        patcher.start()
        self.addCleanup(patcher.stop)

    def test_a_host_with_chromium_and_websockets_can_draw(self) -> None:
        with patch.object(headless, "_has_websockets", return_value=True), patch.object(
            headless, "executable", return_value="/usr/bin/chromium"
        ):
            self.assertIsNone(headless.available())

    def test_a_host_with_no_chromium_says_so_and_asks_hermes_for_one_once(self) -> None:
        with patch.object(headless, "_has_websockets", return_value=True), patch.object(
            headless, "executable", return_value=None
        ), patch.object(browsers, "install_chromium") as install:
            self.assertEqual(headless.available(), headless.NO_CHROMIUM)
            self.assertEqual(headless.available(), headless.NO_CHROMIUM)
            deadline = time.monotonic() + 5
            while not install.called and time.monotonic() < deadline:
                time.sleep(0.01)
        # The install runs off the reading thread, once a process, whatever the terminal backend.
        self.assertEqual(install.call_count, 1)

    def test_a_host_with_no_websockets_says_so(self) -> None:
        with patch.object(headless, "_has_websockets", return_value=False):
            self.assertEqual(headless.available(), headless.NO_WEBSOCKETS)


class PageTest(unittest.TestCase):
    """One tab over a browser-level CDP socket: sessions, events and answers."""

    def page(self, answer=browser_like, timeout_s: float = 5.0) -> tuple[headless.Page, FakeSocket]:
        socket = FakeSocket(answer)
        page = headless.Page(socket, time.monotonic() + timeout_s)
        page.attach()
        return page, socket

    def test_attach_opens_a_tab_and_drives_it_by_its_session(self) -> None:
        page, socket = self.page()
        self.assertEqual([one["method"] for one in socket.sent], [
            "Target.createTarget", "Target.attachToTarget", "Page.enable",
        ])
        self.assertNotIn("sessionId", socket.sent[0])
        self.assertTrue(socket.sent[1]["params"]["flatten"])
        self.assertEqual(socket.sent[2]["sessionId"], "S1")

    def test_open_waits_for_the_load_even_when_it_lands_before_the_reply(self) -> None:
        page, socket = self.page()
        page.open("http://127.0.0.1:1/token/harness.html")
        self.assertEqual(socket.sent[-1]["params"]["url"], "http://127.0.0.1:1/token/harness.html")
        self.assertEqual(socket.inbox, [])

    def test_a_page_that_doesnt_open_says_why(self) -> None:
        def refusing(message):
            if message["method"] == "Page.navigate":
                return [{"id": message["id"], "result": {"errorText": "net::ERR_CONNECTION_REFUSED"}}]
            return browser_like(message)

        page, _ = self.page(refusing)
        with self.assertRaisesRegex(headless.HeadlessError, "ERR_CONNECTION_REFUSED"):
            page.open("http://127.0.0.1:1/")

    def test_emulate_sets_the_size_the_scale_and_the_colour_scheme(self) -> None:
        page, socket = self.page()
        page.emulate(170, 170, "dark", 2)
        metrics, media = socket.sent[-2], socket.sent[-1]
        self.assertEqual(metrics["params"], {"width": 170, "height": 170, "deviceScaleFactor": 2, "mobile": False})
        self.assertEqual(media["params"]["features"], [{"name": "prefers-color-scheme", "value": "dark"}])

    def test_call_hands_each_argument_over_as_json_and_awaits_it(self) -> None:
        page, socket = self.page()
        answer = page.call("window.canvasHarness.renderWidget", {"html": "<p>\"hi\"</p>", "foreign": False}, "light")
        sent = socket.sent[-1]["params"]
        self.assertTrue(sent["awaitPromise"])
        self.assertTrue(sent["returnByValue"])
        self.assertEqual(
            sent["expression"],
            'window.canvasHarness.renderWidget({"html": "<p>\\"hi\\"</p>", "foreign": false}, "light")',
        )
        self.assertEqual(answer, {"echo": sent["expression"]})

    def test_a_page_that_throws_raises_with_its_words(self) -> None:
        page, _ = self.page()
        with self.assertRaisesRegex(headless.HeadlessError, "Error: it threw"):
            page.evaluate("throws()")

    def test_a_refused_command_raises_with_the_browsers_words(self) -> None:
        page, _ = self.page()
        with self.assertRaisesRegex(headless.HeadlessError, "Invalid width"):
            page.emulate(-1, 1, "light")

    def test_a_screenshot_lands_where_it_was_asked_for(self) -> None:
        page, _ = self.page()
        folder = Path(tempfile.mkdtemp())
        self.addCleanup(lambda: __import__("shutil").rmtree(folder, ignore_errors=True))
        written = page.screenshot(folder / "shot.png")
        self.assertEqual(Path(written).read_bytes(), PNG)

    def test_a_browser_that_never_answers_runs_out_of_time(self) -> None:
        page, socket = self.page()
        socket._answer = lambda message: []
        page._deadline = time.monotonic() + 0.05
        with self.assertRaises(headless.HeadlessTimeout):
            page.evaluate("1")

    def test_a_drawing_past_its_deadline_raises_before_it_waits(self) -> None:
        page, _ = self.page()
        page._deadline = time.monotonic() - 1
        with self.assertRaises(headless.HeadlessTimeout):
            page.evaluate("1")


class WidgetDrawTest(unittest.TestCase):
    """``canvas_widgets._draw`` over a planted page: the harness the bridge serves, one viewport."""

    def test_a_widget_is_drawn_from_the_bridges_harness_at_its_size_and_closed(self) -> None:
        from plugin.tests._helpers import FakePage, plant_pages

        page = FakePage()
        timeouts: List[float] = []
        folder = Path(tempfile.mkdtemp())
        self.addCleanup(lambda: __import__("shutil").rmtree(folder, ignore_errors=True))
        request = {"html": "<p>7</p>", "data": {}, "size": "2x2", "callUrl": "u", "callToken": "t"}
        with plant_pages(page, timeouts=timeouts):
            said = canvas_widgets._draw(
                "http://127.0.0.1:9/token/harness.html", request, folder / "w.png", 170, 170, "dark", 42
            )
        self.assertEqual(timeouts, [42])
        self.assertEqual(said, {"ready": True, "path": str(folder / "w.png")})
        self.assertEqual(page.calls, [
            ("open", "http://127.0.0.1:9/token/harness.html"),
            ("emulate", 170, 170, "dark", canvas_widgets.WIDGET_SCALE),
            ("call", "window.canvasHarness.renderWidget", request, "dark"),
            ("screenshot", str(folder / "w.png")),
            ("evaluate", "window.canvasHarness.close()"),
        ])

    def test_a_drawing_out_of_time_is_a_widget_timeout(self) -> None:
        with patch.object(canvas_widgets, "_draw", side_effect=headless.HeadlessTimeout("late")):
            with self.assertRaises(canvas_widgets.WidgetError) as raised:
                canvas_widgets._exec_render("u", {}, Path("x.png"), 1, 1, "light", time.monotonic() + 5)
        self.assertEqual((raised.exception.status, raised.exception.code), (504, "widget_timeout"))

    def test_a_drawing_that_fails_is_a_render_failure_with_its_words(self) -> None:
        with patch.object(canvas_widgets, "_draw", side_effect=headless.HeadlessError("The page threw: x")):
            with self.assertRaises(canvas_widgets.WidgetError) as raised:
                canvas_widgets._exec_render("u", {}, Path("x.png"), 1, 1, "light", time.monotonic() + 5)
        self.assertEqual((raised.exception.status, raised.exception.code), (502, "widget_render_failed"))
        self.assertEqual(str(raised.exception), "The page threw: x")


# A stand-in for Chromium: a process that takes Chromium's flags, writes the DevTools port file into
# its profile the way Chromium does, and answers CDP over a real websocket with ``browser_like``.
# It proves the launch, the socket and the clean-up without a browser on the machine.
STAND_IN = """
import base64, json, sys
from pathlib import Path
from typing import Any, Dict, List
from websockets.sync.server import serve

PNG = {png!r}
{answer}

profile = Path(next(arg.split("=", 1)[1] for arg in sys.argv if arg.startswith("--user-data-dir=")))
if {refuse_sandbox!r} and "--no-sandbox" not in sys.argv:
    sys.exit("No usable sandbox!")

def answer(socket):
    for raw in socket:
        for one in browser_like(json.loads(raw)):
            socket.send(json.dumps(one))

with serve(answer, "127.0.0.1", 0) as server:
    port = server.socket.getsockname()[1]
    (profile / "DevToolsActivePort").write_text(f"{{port}}\\n/devtools/browser/fake\\n")
    server.serve_forever()
"""


@unittest.skipUnless(importlib.util.find_spec("websockets") is not None, "no websockets on this machine")
class LaunchTest(unittest.TestCase):
    """``headless.page`` end to end over a real socket, with a stand-in for the browser."""

    def stand_in(self, refuse_sandbox: bool = False) -> str:
        folder = Path(tempfile.mkdtemp())
        self.addCleanup(lambda: __import__("shutil").rmtree(folder, ignore_errors=True))
        script = folder / "chromium"
        answer = inspect.getsource(browser_like)
        script.write_text(
            f"#!{sys.executable}\n"
            + STAND_IN.format(png=PNG, answer=answer, refuse_sandbox=refuse_sandbox),
            encoding="utf-8",
        )
        script.chmod(0o755)
        return str(script)

    def test_a_drawing_launches_draws_and_leaves_nothing_behind(self) -> None:
        folder = Path(tempfile.mkdtemp())
        self.addCleanup(lambda: __import__("shutil").rmtree(folder, ignore_errors=True))
        profiles: List[Path] = []
        made = tempfile.mkdtemp

        def recorded(*args: Any, **kwargs: Any) -> str:
            found = made(*args, **kwargs)
            profiles.append(Path(found))
            return found

        with patch.object(headless, "executable", return_value=self.stand_in()), patch.object(
            headless.tempfile, "mkdtemp", side_effect=recorded
        ):
            with headless.page(20) as drawing:
                drawing.open("http://127.0.0.1:1/token/harness.html")
                drawing.emulate(170, 170, "light", 2)
                self.assertEqual(drawing.call("window.go", {"a": 1}), {"echo": 'window.go({"a": 1})'})
                written = drawing.screenshot(folder / "w.png")
        self.assertEqual(Path(written).read_bytes(), PNG)
        # The profile is the drawing's own, and it is gone with the browser.
        self.assertEqual(len(profiles), 1)
        self.assertTrue(profiles[0].name.startswith("gots-render-"))
        self.assertFalse(profiles[0].exists())

    def test_a_kernel_that_refuses_the_sandbox_gets_the_bypass(self) -> None:
        with patch.object(headless, "executable", return_value=self.stand_in(refuse_sandbox=True)):
            with headless.page(20) as drawing:
                self.assertEqual(drawing.evaluate("1"), {"echo": "1"})

    def test_a_host_with_no_chromium_raises_the_reason(self) -> None:
        with patch.object(headless, "executable", return_value=None):
            with self.assertRaisesRegex(headless.HeadlessError, "No Chromium"):
                with headless.page(5):
                    pass


CHROMIUM = browsers.chromium_executable()
WEBSOCKETS = importlib.util.find_spec("websockets") is not None


def png_size(path: Path) -> tuple[int, int]:
    with open(path, "rb") as handle:
        head = handle.read(24)
    return struct.unpack(">II", head[16:24])


@unittest.skipUnless(CHROMIUM and WEBSOCKETS, "no Chromium (or no websockets) on this machine")
class RealChromiumTest(unittest.TestCase):
    """The real thing: the checked-in harness page drawn by a real Chromium, with no Hermes at all."""

    def setUp(self) -> None:
        self.folder = Path(tempfile.mkdtemp())
        self.addCleanup(lambda: __import__("shutil").rmtree(self.folder, ignore_errors=True))

    def test_a_widget_draws_at_twice_its_size_from_the_harness(self) -> None:
        size = "2x2"
        width, height = canvas_widgets.canvases.WIDGET_VIEWPORTS[size]
        # The harness draws whole canvas documents only (one with no <head> is refused), and a widget
        # counts as ready only once its page says so.
        html = ("<!DOCTYPE html><html><head><title>Tasks</title></head>"
                "<body><div style='font:32px sans-serif'>7 tasks</div>"
                "<script>window.canvas.widgetReady()</script></body></html>")
        request = {"html": html, "data": {},
                   "partial": False, "foreign": False, "size": size}
        said = canvas_widgets._draw(
            canvas_checks.HARNESS.as_uri(), request, self.folder / "w.png", width, height, "dark", 60
        )
        self.assertTrue(said["ready"], said)
        self.assertEqual(png_size(self.folder / "w.png"), (width * 2, height * 2))

    def test_a_check_runs_the_tests_and_shoots_four_ways(self) -> None:
        tests = [
            {"name": "passes", "script": "return 1"},
            {"name": "throws", "script": "throw new Error('nope')"},
        ]
        html = "<!DOCTYPE html><html><head><title>Hi</title></head><body><p>hi</p></body></html>"
        report = canvas_checks.check(html, {}, tests, self.folder)
        self.assertTrue(report.ran, report.reason)
        self.assertEqual([one["ok"] for one in report.tests], [True, False])
        self.assertEqual(len(report.shots), 4)
        self.assertEqual(png_size(Path(report.shots[0].path)), (390, 844))


if __name__ == "__main__":
    unittest.main()
