"""The bot's browser, exercised against a real Chromium (``plugin/browser.py``).

A launch, an address, a JPEG of the page, a tap that lands, text that reaches a field, and a stop.
The cases skip where the machine has no Chromium — CI has none, a host running Hermes does.
"""

from __future__ import annotations

import json
import os
import shutil
import time
import unittest
import urllib.request
from pathlib import Path
from tempfile import TemporaryDirectory
from unittest import mock

from plugin import browser as browsers


def chromium_on_this_machine():
    """A Chromium the test can start: the env's, a Playwright cache's, or the PATH's."""
    roots = [
        os.environ.get("PLAYWRIGHT_BROWSERS_PATH", ""),
        str(Path.home() / "pw-browsers"),
        str(Path.home() / ".cache" / "ms-playwright"),
    ]
    for root in roots:
        if not root or not os.path.isdir(root):
            continue
        for pattern in ("chromium*/**/chrome", "chromium*/**/chrome-headless-shell"):
            found = sorted(Path(root).glob(pattern), reverse=True)
            if found:
                return str(found[0])
    return shutil.which("chromium") or shutil.which("google-chrome") or ""


CHROMIUM = chromium_on_this_machine()


def wait_for(check, timeout=10.0):
    """Poll until ``check`` answers something truthy; answer it, or None when time runs out."""
    deadline = time.monotonic() + timeout
    while time.monotonic() < deadline:
        found = check()
        if found:
            return found
        time.sleep(0.05)
    return None


PAGE = (
    "data:text/html,<body style='margin:0;background:%23336699'>"
    "<button id=b style='position:fixed;inset:0;width:100%25;height:100%25'>tap</button>"
    "<input id=i style='position:fixed;top:0;left:0;width:100%25;height:40px' autofocus>"
    "<script>b.onclick=function(){document.title='hit'};"
    "i.oninput=function(){document.title=i.value}</script></body>"
)


@unittest.skipUnless(CHROMIUM, "no Chromium on this machine")
class BrowserTest(unittest.TestCase):
    """One browser for the class: a launch is the slow part, and each case drives it in turn."""

    @classmethod
    def setUpClass(cls) -> None:
        cls.home = TemporaryDirectory(ignore_cleanup_errors=True)
        cls.patch = mock.patch.object(browsers, "chromium_executable", lambda *a, **k: CHROMIUM)
        cls.patch.start()
        cls.browser = browsers.Browser(Path(cls.home.name))
        cls.browser.start()

    @classmethod
    def tearDownClass(cls) -> None:
        cls.browser.stop()
        cls.patch.stop()
        cls.home.cleanup()

    def test_it_answers_on_its_cdp_url(self) -> None:
        cdp_url = self.browser.cdp_url()
        self.assertTrue(cdp_url.startswith("ws://127.0.0.1:"), cdp_url)
        port = cdp_url.split(":")[2].split("/")[0]
        with urllib.request.urlopen(f"http://127.0.0.1:{port}/json/version", timeout=5) as answer:
            found = json.loads(answer.read().decode("utf-8"))
        self.assertIn("webSocketDebuggerUrl", found)

    def test_one_bot_gets_one_browser(self) -> None:
        first = browsers.browser_for(Path(self.home.name))
        second = browsers.browser_for(Path(self.home.name))
        self.assertIs(first, second)
        self.assertIs(first, self.browser)

    def open_page(self, page: str = PAGE) -> None:
        """Go to ``page`` and wait for its first painted frame, so a tap lands on the page meant."""
        before = self.browser.state()["frame"]
        self.browser.act({"type": "go", "url": page})
        self.assertTrue(
            wait_for(lambda: self.browser.state()["url"].startswith("data:text/html")),
            "the page never became the address",
        )
        self.assertTrue(
            wait_for(lambda: self.browser.state()["frame"] > before), "the page never painted"
        )

    def test_the_phone_gets_a_jpeg_of_the_page(self) -> None:
        self.open_page()
        frame = self.browser.frame()
        self.assertEqual(frame[:2], b"\xff\xd8", "a screencast frame is a JPEG")
        self.assertGreater(len(frame), 100)

    def test_the_state_names_the_page(self) -> None:
        self.open_page()
        state = self.browser.state()
        self.assertGreater(state["viewport"]["w"], 0)
        self.assertEqual(state["control"], browsers.BOT)

    def test_a_tap_lands_in_the_page(self) -> None:
        self.open_page()
        self.browser.act({"type": "click", "x": 0.5, "y": 0.5})
        title = wait_for(lambda: self.browser.state()["title"] == "hit" and "hit")
        self.assertEqual(title, "hit", "the tap never reached the button")

    def test_typed_text_reaches_a_field(self) -> None:
        self.open_page()
        self.browser.act({"type": "click", "x": 0.5, "y": 0.02})
        self.browser.act({"type": "text", "text": "hello"})
        title = wait_for(lambda: self.browser.state()["title"] == "hello" and "hello")
        self.assertEqual(title, "hello", "the text never reached the field")

    def test_control_is_taken_and_given_back(self) -> None:
        self.assertEqual(self.browser.control(browsers.HUMAN)["control"], browsers.HUMAN)
        self.assertTrue(self.browser.human_holds())
        self.assertEqual(self.browser.control(browsers.BOT)["control"], browsers.BOT)
        self.assertFalse(self.browser.human_holds())

    def test_a_registry_browser_is_stopped_by_stop_all(self) -> None:
        other = browsers.browser_for(Path(self.home.name) / "another")
        other.start()
        browsers.stop_all()
        self.assertFalse(other.alive())
        self.assertIsNone(browsers.existing(Path(self.home.name) / "another"))
        # The class's own browser went with it; bring it back for the remaining cases.
        browser = browsers.browser_for(Path(self.home.name))
        browser.start()
        self.assertTrue(browser.alive())
        type(self).browser = browser
