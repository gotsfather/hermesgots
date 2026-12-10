"""Unit tests for host-level Hermes peer management (`plugin/peers.py`).

Run: python3 -m unittest plugin.tests.test_peers -v
"""

from __future__ import annotations

import tempfile
import unittest
from pathlib import Path
from typing import Any, Dict
from unittest.mock import patch

from plugin import peers


class HostPeersTest(unittest.TestCase):
    def setUp(self) -> None:
        self.tmp = tempfile.TemporaryDirectory()
        self.home = Path(self.tmp.name)

    def tearDown(self) -> None:
        self.tmp.cleanup()

    def test_env_key_matches_hermes_convention(self) -> None:
        self.assertEqual(peers.env_key("mac-mini"), "HERMES_PEER_MAC_MINI_KEY")
        self.assertEqual(peers.env_key("vps.prod"), "HERMES_PEER_VPS_PROD_KEY")

    def test_upsert_list_and_remove_peer(self) -> None:
        store: Dict[str, Any] = {}
        env: Dict[str, str] = {}

        def load_cfg() -> Dict[str, Any]:
            return dict(store)

        def save_cfg(cfg: Dict[str, Any]) -> None:
            snapshot = dict(cfg)
            store.clear()
            store.update(snapshot)

        def write_env(_home: Path, k: str, v: str) -> None:
            env[k] = v

        with patch("plugin.credentials.present", return_value=False):
            saved = peers.upsert_peer(
                self.home,
                {"name": "mac-mini", "url": "https://mini.ts.net:8642", "key": "secret-123"},
                config_io=(load_cfg, save_cfg),
                env_writer=write_env,
            )
        self.assertEqual(saved, {"name": "mac-mini", "url": "https://mini.ts.net:8642", "key_set": True})
        self.assertEqual(store["bot_peers"]["mac-mini"]["url"], "https://mini.ts.net:8642")
        self.assertEqual(env["HERMES_PEER_MAC_MINI_KEY"], "secret-123")

        (self.home / "config.yaml").write_text("# stub\n", encoding="utf-8")
        with (
            patch("plugin.config_keys.load", return_value=store),
            patch("plugin.credentials.present", return_value=True),
        ):
            listed = peers.list_peers(self.home)
        self.assertEqual(listed, [{"name": "mac-mini", "url": "https://mini.ts.net:8642", "key_set": True}])

        self.assertTrue(
            peers.remove_peer(
                self.home,
                "mac-mini",
                config_io=(load_cfg, save_cfg),
                env_writer=write_env,
            )
        )
        self.assertNotIn("mac-mini", store.get("bot_peers", {}))
        self.assertEqual(env["HERMES_PEER_MAC_MINI_KEY"], "")
        self.assertFalse(
            peers.remove_peer(
                self.home,
                "mac-mini",
                config_io=(load_cfg, save_cfg),
                env_writer=write_env,
            )
        )

    def test_upsert_rejects_plain_http_remote_url(self) -> None:
        with self.assertRaises(peers.PeerError) as ctx:
            peers.upsert_peer(
                self.home,
                {"name": "remote", "url": "http://remote.example.com:8642"},
                config_io=(lambda: {}, lambda _c: None),
                env_writer=lambda _h, _k, _v: None,
            )
        self.assertEqual(ctx.exception.status, 400)

    def test_upsert_rejects_reserved_mcp_name(self) -> None:
        with self.assertRaises(peers.PeerError) as ctx:
            peers.upsert_peer(
                self.home,
                {"name": "mcp", "url": "https://mini.ts.net:8642"},
                config_io=(lambda: {}, lambda _c: None),
                env_writer=lambda _h, _k, _v: None,
            )
        self.assertEqual(ctx.exception.status, 400)

    def test_upsert_rejects_env_key_collision(self) -> None:
        store: Dict[str, Any] = {"bot_peers": {"a.b": {"url": "https://a.ts.net:8642"}}}
        with self.assertRaises(peers.PeerError) as ctx:
            peers.upsert_peer(
                self.home,
                {"name": "a-b", "url": "https://b.ts.net:8642"},
                config_io=(lambda: dict(store), lambda _c: None),
                env_writer=lambda _h, _k, _v: None,
            )
        self.assertEqual(ctx.exception.status, 409)


if __name__ == "__main__":
    unittest.main()
