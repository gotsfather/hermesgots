from __future__ import annotations

import argparse
import io
import sys
import tempfile
import types
import unittest
import urllib.parse
from contextlib import redirect_stdout
from pathlib import Path
from unittest import mock

from plugin import link
from plugin.tests._helpers import temp_hermes_home

APP_ORIGINS = {"https://app.hermesgots.dev", "https://localhost"}


def parser() -> argparse.ArgumentParser:
    root = argparse.ArgumentParser()
    link.setup_cli(root)
    return root


def run(*argv: str) -> tuple[int, str]:
    args = parser().parse_args(["link", *argv])
    out = io.StringIO()
    with redirect_stdout(out):
        code = args.func(args)
    return code, out.getvalue()


def deep_link_from(output: str) -> urllib.parse.SplitResult:
    matches = [
        line.strip() for line in output.splitlines() if line.strip().startswith("gots://link?")
    ]
    if len(matches) != 1:
        raise AssertionError(f"expected one gots://link line, got {matches!r}")
    return urllib.parse.urlsplit(matches[0])


def cors_origins(words: str) -> list[str]:
    return [origin.strip() for origin in words.split(",") if origin.strip()]


def named_profile_home(case: unittest.TestCase, name: str = "alpha") -> Path:
    tmp = tempfile.TemporaryDirectory(ignore_cleanup_errors=True)
    case.addCleanup(tmp.cleanup)
    home = Path(tmp.name) / "profiles" / name
    home.mkdir(parents=True)
    (home / "config.yaml").write_text("gateway: {}\n", encoding="utf-8")
    (home / ".env").write_text("", encoding="utf-8")
    constants = types.ModuleType("hermes_constants")
    setattr(constants, "get_hermes_home", lambda: str(home))
    patcher = mock.patch.dict(sys.modules, {"hermes_constants": constants})
    patcher.start()
    case.addCleanup(patcher.stop)
    return home


class LinkCliTest(unittest.TestCase):
    URL = "https://host.example:8642"

    def setUp(self) -> None:
        self.home = temp_hermes_home(self)
        for patcher in (
            mock.patch.object(link, "enable_platform", return_value=False),
        ):
            patcher.start()
            self.addCleanup(patcher.stop)

    def test_link_prints_a_qr_deep_link_and_configures_the_default_profile(self) -> None:
        with mock.patch.object(
            link, "call", side_effect=AssertionError("the no-code path calls no registry")
        ):
            code, output = run("--url", self.URL, "--yes")

        self.assertEqual(code, 0, output)
        env = link.read_env(self.home)
        self.assertEqual(env.get("API_SERVER_ENABLED"), "true")
        key = env.get("API_SERVER_KEY", "")
        self.assertTrue(key, "the profile holds an API_SERVER_KEY")
        self.assertEqual(set(cors_origins(env.get("API_SERVER_CORS_ORIGINS", ""))), APP_ORIGINS)
        self.assertEqual(link.load_state(self.home).get("url"), self.URL)

        parts = deep_link_from(output)
        self.assertEqual((parts.scheme, parts.netloc), ("gots", "link"))
        query = urllib.parse.parse_qs(parts.query)
        self.assertEqual(query.get("url"), [self.URL])
        self.assertEqual(query.get("key"), [key])
        if self.qrcode_available():
            self.assertTrue(
                any(ch in output for ch in "█▀▄"), "a terminal QR code is drawn through qrcode"
            )
        else:
            self.assertIn(f"Address: {self.URL}", output)
        self.assertIn("hermes gateway restart", output)

    @staticmethod
    def qrcode_available() -> bool:
        try:
            import qrcode  # noqa: F401
        except ImportError:
            return False
        return True

    def test_link_adds_repeatable_origin_values(self) -> None:
        extra = ("https://one.example", "https://two.example")
        code, output = run(
            "--url", self.URL, "--yes", "--origin", extra[0], "--origin", extra[1]
        )
        self.assertEqual(code, 0, output)
        env = link.read_env(self.home)
        self.assertEqual(
            set(cors_origins(env.get("API_SERVER_CORS_ORIGINS", ""))),
            APP_ORIGINS | set(extra),
        )

    def test_link_refuses_a_named_profile_on_the_no_code_path(self) -> None:
        home = named_profile_home(self)
        code, output = run("--url", self.URL, "--yes")
        self.assertEqual(code, 2, output)
        self.assertIn(link.DEFAULT_PROFILE_ONLY, output)
        self.assertEqual(link.read_env(home), {}, "the named profile is left alone")
        self.assertEqual(link.load_state(home), {}, "no address is saved for it")

    def test_link_falls_back_to_text_when_qrcode_is_absent(self) -> None:
        with mock.patch.dict(sys.modules, {"qrcode": None}):
            code, output = run("--url", self.URL, "--yes")
        self.assertEqual(code, 0, output)
        parts = deep_link_from(output)
        self.assertEqual(parts.scheme, "gots")
        key = link.read_env(self.home).get("API_SERVER_KEY", "")
        self.assertTrue(key)
        values = {}
        for line in output.splitlines():
            if ": " in line:
                label, _, value = line.partition(": ")
                values[label.strip()] = value.strip()
        self.assertEqual(values.get("Address"), self.URL)
        self.assertEqual(values.get("Key"), key)

    def test_legacy_code_site_path_still_claims(self) -> None:
        code_value = "MK_01234567-0123456789ABCDEF-0123456789ABC"
        site = "https://gots.example"
        claimed = {}

        def claim(home: Path, state: dict, code: str, url: str) -> dict:
            claimed.update(home=home, code=code, site=url)
            fresh = {"site": url, "origins": []}
            link.save_state(home, fresh)
            return fresh

        with (
            mock.patch.object(link, "is_linked", return_value=False),
            mock.patch.object(link, "claim", side_effect=claim),
            mock.patch.object(link, "publish", return_value=False),
            mock.patch.object(link, "enable_platform", return_value=False),
        ):
            code, output = run(code_value, "--site", site, "--url", self.URL, "--yes")
        self.assertEqual(code, 0, output)
        self.assertEqual(
            claimed, {"home": self.home, "code": code_value, "site": site}
        )


if __name__ == "__main__":
    unittest.main()
