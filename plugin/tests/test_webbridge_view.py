"""The phone's view of the user's Chrome: what a read asks the daemon, the frame and its token, and
every input — sent only while the user holds the browser, and never as a page script unless the
bot's page scripts are on. The daemon is a small HTTP server in the test, answering ``cdp`` by method.

Run: python3 -m unittest plugin.tests.test_webbridge_view -v
"""

from __future__ import annotations

import base64
import http.server
import json
import threading
import time
import unittest
from typing import Any, Dict, List

from plugin import browser_sessions, webbridge, webbridge_view
from plugin.store import db_path
from plugin.tests._helpers import temp_hermes_home

JPEG = b"\xff\xd8\xff\xe0" + b"0" * 32


class CdpDaemon:
    """Answers ``POST /command``: ``cdp`` by its method, everything else as a success."""

    def __init__(self, test: unittest.TestCase) -> None:
        self.calls: List[Dict[str, Any]] = []
        self.by_method: Dict[str, Any] = {
            "Page.getNavigationHistory": {
                "currentIndex": 1,
                "entries": [
                    {"id": 7, "url": "https://shop.example.com/", "title": "Shop"},
                    {"id": 8, "url": "https://shop.example.com/login", "title": "Sign in"},
                ],
            },
            "Page.getLayoutMetrics": {"cssLayoutViewport": {"clientWidth": 1280, "clientHeight": 720}},
            "Page.captureScreenshot": {"data": base64.b64encode(JPEG).decode()},
        }
        self.evaluate: Any = {"value": ""}
        daemon = self

        class Handler(http.server.BaseHTTPRequestHandler):
            def do_POST(self) -> None:  # noqa: N802 -- the stdlib's name
                body = json.loads(self.rfile.read(int(self.headers["Content-Length"])))
                daemon.calls.append(body)
                if body["action"] == "cdp":
                    data = daemon.by_method.get(body["args"]["method"], {})
                elif body["action"] == "evaluate":
                    data = daemon.evaluate
                else:
                    data = {"success": True}
                raw = json.dumps({"ok": True, "data": data}).encode()
                self.send_response(200)
                self.send_header("Content-Type", "application/json")
                self.end_headers()
                self.wfile.write(raw)

            def log_message(self, *_args: Any) -> None:
                pass

        self.server = http.server.ThreadingHTTPServer(("127.0.0.1", 0), Handler)
        threading.Thread(target=self.server.serve_forever, daemon=True).start()
        test.addCleanup(self.server.server_close)
        test.addCleanup(self.server.shutdown)
        self.url = f"http://127.0.0.1:{self.server.server_address[1]}"

    def methods(self) -> List[str]:
        return [c["args"]["method"] if c["action"] == "cdp" else c["action"] for c in self.calls]


class ViewTest(unittest.TestCase):
    def setUp(self) -> None:
        self.home = temp_hermes_home(self)
        self.path = db_path(self.home)
        self.daemon = CdpDaemon(self)
        self.addCleanup(webbridge._holds.clear)
        self.addCleanup(webbridge_view._views.clear)
        webbridge.save(self.path, {"mode": "alongside", "url": self.daemon.url})

    def task(self, task: str, at: float) -> None:
        browser_sessions.record(self.home, f"webbridge:{task}", "https://shop.example.com/", "", at=at, browser="webbridge")

    def read(self, session: Any = None) -> Dict[str, Any]:
        return webbridge_view.state(self.path, self.home, session)

    def test_a_bot_that_doesnt_use_chrome_is_refused_and_nothing_is_asked(self) -> None:
        webbridge.save(self.path, {"mode": "builtin"})
        with self.assertRaises(webbridge_view.ViewRefused) as refused:
            self.read()
        self.assertEqual(refused.exception.code, "webbridge_off")
        self.assertEqual(self.daemon.calls, [])

    def test_no_webbridge_task_yet_draws_nothing_and_asks_nothing(self) -> None:
        seen = self.read()
        self.assertFalse(seen["alive"])
        self.assertEqual(self.daemon.calls, [])

    def test_a_read_follows_the_newest_task_or_the_one_named_without_a_script(self) -> None:
        now = time.time()
        self.task("older", now - 60)
        self.task("newer", now)
        seen = self.read()
        self.assertTrue(seen["alive"])
        self.assertEqual((seen["url"], seen["title"]), ("https://shop.example.com/login", "Sign in"))
        self.assertEqual(seen["viewport"], {"w": 1280, "h": 720})
        self.assertEqual(seen["group"], "gots-newer")
        self.assertEqual({c["session"] for c in self.daemon.calls}, {"gots-newer"})
        self.assertEqual(self.read("webbridge:older")["group"], "gots-older")
        self.assertNotIn("evaluate", self.daemon.methods(), "no script runs in the user's page")

    def test_the_frame_is_admitted_by_its_token_and_kept_for_a_moment(self) -> None:
        self.task("t", time.time())
        token = self.read()["token"]
        self.assertTrue(webbridge_view.admits(self.path, token))
        self.assertFalse(webbridge_view.admits(self.path, "not-it"))
        self.assertFalse(webbridge_view.admits(self.path, ""))
        self.assertEqual(webbridge_view.frame(self.path), JPEG)
        self.assertEqual(webbridge_view.frame(self.path), JPEG)
        self.assertEqual(self.daemon.methods().count("Page.captureScreenshot"), 1, "a second ask is the kept frame")

    def test_a_capture_that_isnt_a_jpeg_is_refused(self) -> None:
        self.task("t", time.time())
        self.read()
        self.daemon.by_method["Page.captureScreenshot"] = {"data": base64.b64encode(b"<html>").decode()}
        with self.assertRaises(webbridge_view.ViewRefused) as refused:
            webbridge_view.frame(self.path)
        self.assertEqual(refused.exception.code, "bad_capture")

    def test_input_waits_for_the_user_to_hold_chrome(self) -> None:
        self.task("t", time.time())
        self.read()
        before = len(self.daemon.calls)
        with self.assertRaises(webbridge_view.ViewRefused) as refused:
            webbridge_view.act(self.path, {"type": "click", "x": 0.5, "y": 0.5})
        self.assertEqual(refused.exception.code, "not_held")
        self.assertEqual(len(self.daemon.calls), before, "nothing reached the page")

    def test_a_tap_lands_at_its_fraction_of_the_page_and_answers_no_field_with_scripts_off(self) -> None:
        self.task("t", time.time())
        self.read()
        webbridge.hold(self.path, "human")
        self.daemon.calls.clear()
        answer = webbridge_view.act(self.path, {"type": "click", "x": 0.5, "y": 0.25})
        self.assertIsNone(answer["focus"])
        events = [c["args"]["params"] for c in self.daemon.calls]
        self.assertEqual([e["type"] for e in events], ["mouseMoved", "mousePressed", "mouseReleased"])
        self.assertEqual((events[1]["x"], events[1]["y"]), (640.0, 180.0))
        self.assertNotIn("evaluate", self.daemon.methods())

    def test_with_scripts_on_a_tap_answers_the_field_it_focused(self) -> None:
        webbridge.save(self.path, {"scripts": True})
        self.task("t", time.time())
        self.read()
        webbridge.hold(self.path, "human")
        self.daemon.evaluate = {"value": json.dumps({"label": "Email", "multiline": False})}
        answer = webbridge_view.act(self.path, {"type": "click", "x": 0.1, "y": 0.1})
        self.assertEqual(answer["focus"], {"label": "Email", "multiline": False})

    def test_text_keys_back_go_and_reload_are_cdp_events(self) -> None:
        self.task("t", time.time())
        self.read()
        webbridge.hold(self.path, "human")
        self.daemon.calls.clear()
        webbridge_view.act(self.path, {"type": "text", "text": "hello"})
        webbridge_view.act(self.path, {"type": "key", "key": "Enter"})
        webbridge_view.act(self.path, {"type": "back"})
        webbridge_view.act(self.path, {"type": "go", "url": "https://example.com/"})
        webbridge_view.act(self.path, {"type": "reload"})
        self.assertEqual(
            self.daemon.methods(),
            ["Input.insertText", "Input.dispatchKeyEvent", "Input.dispatchKeyEvent",
             "Page.getNavigationHistory", "Page.navigateToHistoryEntry", "Page.navigate", "Page.reload"],
        )
        back = next(c for c in self.daemon.calls if c["args"]["method"] == "Page.navigateToHistoryEntry")
        self.assertEqual(back["args"]["params"], {"entryId": 7}, "back is the entry before, not a script")
        for bad, code in (({"type": "key", "key": "F13"}, "bad_request"), ({"type": "go", "url": "file:///etc/passwd"}, "bad_address"), ({"type": "launch"}, "bad_request")):
            with self.assertRaises(webbridge_view.ViewRefused) as refused:
                webbridge_view.act(self.path, bad)
            self.assertEqual(refused.exception.code, code, bad)


if __name__ == "__main__":
    unittest.main()
