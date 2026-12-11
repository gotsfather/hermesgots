"""Unit tests for the unified remote-agent roster, external agents, and inbound MCP bridge.

Run: python3 -m unittest plugin.tests.test_agents -v
"""

from __future__ import annotations

import asyncio
import json
import tempfile
import unittest
from pathlib import Path
from types import SimpleNamespace
from typing import Any, Dict, List, Tuple
from unittest.mock import patch

from plugin import agents, external_agents, mcp_bridge
from plugin.store import db_path, get_setting


class ExternalAgentsTest(unittest.TestCase):
    def setUp(self) -> None:
        self.tmp = tempfile.TemporaryDirectory()
        self.home = Path(self.tmp.name)
        self.db = db_path(self.home)

    def tearDown(self) -> None:
        self.tmp.cleanup()

    def test_url_validation_allows_https_and_loopback_only(self) -> None:
        self.assertEqual(external_agents.validate_url("https://agent.example.com/a2a"), "https://agent.example.com/a2a")
        self.assertEqual(external_agents.validate_url("http://127.0.0.1:9900/"), "http://127.0.0.1:9900/")
        self.assertEqual(external_agents.validate_url("http://localhost:8080/mcp"), "http://localhost:8080/mcp")
        with self.assertRaises(external_agents.ExternalAgentError):
            external_agents.validate_url("http://remote.example.com/a2a")
        with self.assertRaises(external_agents.ExternalAgentError):
            external_agents.validate_url("https://user:pass@agent.example.com/a2a")
        with self.assertRaises(external_agents.ExternalAgentError):
            external_agents.validate_url("ftp://agent.example.com/a2a")

    def test_crud_and_remove(self) -> None:
        saved = external_agents.upsert_agent(
            self.db,
            {
                "id": "claude",
                "name": "Claude",
                "kind": "anthropic",
                "api_key_env": "ANTHROPIC_API_KEY",
                "description": "Deep reasoning & code review",
            },
        )
        self.assertEqual(saved["id"], "claude")
        self.assertEqual(saved["url"], external_agents.DEFAULT_URLS["anthropic"])
        self.assertEqual(len(external_agents.list_agents(self.db)), 1)
        self.assertTrue(external_agents.remove_agent(self.db, "claude"))
        self.assertFalse(external_agents.remove_agent(self.db, "claude"))
        self.assertEqual(external_agents.list_agents(self.db), [])

    def test_ask_dispatches_anthropic_with_profile_scoped_secret(self) -> None:
        external_agents.upsert_agent(
            self.db,
            {
                "id": "claude",
                "name": "Claude",
                "kind": "anthropic",
                "api_key_env": "ANTHROPIC_API_KEY",
            },
        )
        seen: List[Tuple[str, Dict[str, str], Dict[str, Any]]] = []

        def fake_post(url: str, headers: Dict[str, str], body: bytes, _timeout: float) -> Tuple[int, bytes]:
            seen.append((url, headers, json.loads(body.decode("utf-8"))))
            return 200, json.dumps({"content": [{"type": "text", "text": "Looks solid."}]}).encode("utf-8")

        result = external_agents.ask(
            self.home,
            "claude",
            "Review this diff",
            context="We added a peer bridge.",
            http_post=fake_post,
            secret_reader=lambda k: "sk-ant-test" if k == "ANTHROPIC_API_KEY" else None,
        )
        self.assertEqual(result["reply"], "Looks solid.")
        self.assertEqual(result["name"], "Claude")
        self.assertEqual(seen[0][1]["x-api-key"], "sk-ant-test")
        self.assertEqual(seen[0][1]["X-Gots-Hop-Count"], "1")
        self.assertEqual(seen[0][2]["system"], "We added a peer bridge.")

    def test_missing_credential_pool_returns_501_not_missing_key(self) -> None:
        external_agents.upsert_agent(
            self.db,
            {
                "id": "claude",
                "name": "Claude",
                "kind": "anthropic",
                "api_key_env": "ANTHROPIC_API_KEY",
            },
        )
        with patch("plugin.credentials.env_lookup", side_effect=ImportError("no pool")):
            with self.assertRaises(external_agents.ExternalAgentError) as ctx:
                external_agents.ask(self.home, "claude", "Hi")
        self.assertEqual(ctx.exception.status, 501)

    def test_ask_dispatches_a2a_and_enforces_hop_limit(self) -> None:
        external_agents.upsert_agent(
            self.db,
            {
                "id": "antigravity",
                "name": "Antigravity",
                "kind": "a2a",
                "url": "https://ag.example.com/a2a",
            },
        )

        def fake_post(_url: str, _headers: Dict[str, str], body: bytes, _timeout: float) -> Tuple[int, bytes]:
            req = json.loads(body.decode("utf-8"))
            self.assertEqual(req["method"], "SendMessage")
            return 200, json.dumps(
                {"jsonrpc": "2.0", "id": 1, "result": {"message": {"parts": [{"text": "Done from AG."}]}}}
            ).encode("utf-8")

        res = external_agents.ask(self.home, "antigravity", "Run check", thread_id="t1", http_post=fake_post)
        self.assertEqual(res["reply"], "Done from AG.")

        with self.assertRaises(external_agents.ExternalAgentError) as ctx:
            external_agents.ask(
                self.home,
                "antigravity",
                "Loop",
                hop_count=external_agents.MAX_HANDOFF_HOPS,
                http_post=fake_post,
            )
        self.assertEqual(ctx.exception.status, 429)


class AgentRosterTest(unittest.TestCase):
    def setUp(self) -> None:
        self.tmp = tempfile.TemporaryDirectory()
        self.root = Path(self.tmp.name)
        (self.root / "config.yaml").write_text("# loaded via config_keys.load\n", encoding="utf-8")
        self.cfg = {
            "bot_peers": {
                "mac-mini": {
                    "url": "https://mini.ts.net:8642",
                    "name": "Mac Mini",
                    "profiles": ["reviewer"],
                }
            },
            "a2a_agents": {
                "researcher": {
                    "url": "https://research.example.com:9900",
                    "capabilities": ["web_search", "synthesis"],
                }
            },
        }
        external_agents.upsert_agent(
            db_path(self.root),
            {
                "id": "claude",
                "name": "Claude",
                "kind": "anthropic",
                "description": "External Claude agent",
            },
        )

    def tearDown(self) -> None:
        self.tmp.cleanup()

    def test_roster_reads_bot_peers_a2a_agents_and_external_agents(self) -> None:
        with patch("plugin.config_keys.load", return_value=self.cfg):
            result = agents.roster(self.root)
        self.assertEqual(result["object"], "gots.agent_roster")
        by_key = {(row["kind"], row["id"]): row for row in result["agents"]}

        self.assertIn(("peer", "mac-mini"), by_key)
        self.assertEqual(by_key[("peer", "mac-mini")]["host"], "mini.ts.net")
        self.assertIn(("peer", "mac-mini/reviewer"), by_key)
        self.assertIn(("a2a", "researcher"), by_key)
        self.assertEqual(by_key[("a2a", "researcher")]["host"], "research.example.com")
        self.assertIn(("external", "claude"), by_key)
        self.assertEqual(by_key[("external", "claude")]["transport"], "anthropic")
        # Same-host bots belong to the device's botsOf, never duplicated here.
        self.assertFalse(any(row["kind"] == "bot" for row in result["agents"]))

    def test_with_a2a_matches_hermes_config_platform_signature(self) -> None:
        base = lambda _cfg, _platform: {"web", "terminal"}
        wrapped = agents._with_a2a(base)

        with_peers = {"a2a_agents": {"researcher": {"url": "https://r.example.com"}}}
        self.assertEqual(wrapped(with_peers, "api_server"), {"web", "terminal", "a2a"})
        self.assertEqual(wrapped(with_peers, "cli"), {"web", "terminal"})
        self.assertEqual(wrapped({}, "api_server"), {"web", "terminal"})

        # Respects disabled_toolsets as both list and comma-separated string.
        disabled_list = {**with_peers, "agent": {"disabled_toolsets": ["a2a"]}}
        disabled_str = {**with_peers, "agent": {"disabled_toolsets": "web, a2a"}}
        self.assertEqual(wrapped(disabled_list, "api_server"), {"web", "terminal"})
        self.assertEqual(wrapped(disabled_str, "api_server"), {"web", "terminal"})

    def test_register_wires_tools_and_bounded_handoff_section(self) -> None:
        tools_registered: Dict[str, Any] = {}
        sections_registered: Dict[str, Any] = {}

        ctx = SimpleNamespace(
            register_tool=lambda **kw: tools_registered.__setitem__(kw["name"], kw) or True,
            register_system_prompt_section=lambda name, fn, **_kw: sections_registered.__setitem__(name, fn),
        )
        self.assertTrue(agents.register(ctx))
        self.assertTrue(agents.register_section(ctx))
        self.assertIn("agent_list", tools_registered)
        self.assertIn("agent_ask", tools_registered)
        self.assertEqual(tools_registered["agent_list"]["toolset"], "gots")
        self.assertIn(agents.SECTION, sections_registered)
        prompt = sections_registered[agents.SECTION]()
        # Host drops system-prompt sections over 4,000 chars whole.
        self.assertLessEqual(len(prompt), 4_000)
        self.assertIn("a2a_call", prompt)
        self.assertIn("agent_ask", prompt)

    def test_tool_roster_and_ask_any_dispatch_same_host_bot(self) -> None:
        ops_home = self.root / "profiles" / "ops"
        ops_home.mkdir(parents=True)
        (ops_home / "config.yaml").write_text("name: Ops\n", encoding="utf-8")
        (ops_home / ".env").write_text("API_SERVER_KEY=ops-secret\n", encoding="utf-8")

        with patch("plugin.config_keys.load", side_effect=lambda p, **_kw: {"name": "Ops"} if p == ops_home / "config.yaml" else self.cfg):
            result = agents.tool_roster(self.root)
        by_key = {(row["kind"], row["id"]): row for row in result["agents"]}
        self.assertIn(("bot", "ops"), by_key)
        self.assertEqual(by_key[("bot", "ops")]["name"], "Ops")
        self.assertEqual(by_key[("bot", "ops")]["host"], "local")

        seen: Dict[str, Any] = {}

        def fake_post(url: str, payload: Dict[str, Any], headers: Dict[str, str]) -> Dict[str, Any]:
            seen["url"] = url
            seen["payload"] = payload
            seen["headers"] = headers
            return {"choices": [{"message": {"content": "Gots 0.149.0 on ops"}}]}

        with patch("plugin.config_keys.load", side_effect=lambda p, **_kw: {"name": "Ops"} if p == ops_home / "config.yaml" else self.cfg):
            res = agents.ask_any(
                self.root,
                "ops",
                "What gots version are you running?",
                context="User asked for version check.",
                http_post=fake_post,
            )

        self.assertEqual(res["kind"], "bot")
        self.assertEqual(res["agent"], "ops")
        self.assertEqual(res["reply"], "Gots 0.149.0 on ops")
        self.assertEqual(seen["url"], "http://127.0.0.1:8642/p/ops/v1/chat/completions")
        self.assertEqual(seen["headers"]["Authorization"], "Bearer ops-secret")
        self.assertEqual(seen["headers"]["X-Gots-Handoff-Hop"], "1")

    def test_ask_any_dispatches_cross_host_peer_and_enforces_hops(self) -> None:
        seen: Dict[str, Any] = {}

        def fake_post(url: str, payload: Dict[str, Any], headers: Dict[str, str]) -> Dict[str, Any]:
            seen["url"] = url
            seen["headers"] = headers
            return {"choices": [{"message": {"content": "Reviewed by mini"}}]}

        with (
            patch("plugin.config_keys.load", return_value=self.cfg),
            patch("plugin.credentials.env_lookup", return_value=lambda k: "peer-tok" if k == "HERMES_PEER_MAC_MINI_KEY" else ""),
        ):
            res = agents.ask_any(
                self.root,
                "mac-mini/reviewer",
                "Check PR",
                http_post=fake_post,
            )

        self.assertEqual(res["kind"], "peer")
        self.assertEqual(res["reply"], "Reviewed by mini")
        self.assertEqual(seen["url"], "https://mini.ts.net:8642/p/reviewer/v1/chat/completions")
        self.assertEqual(seen["headers"]["Authorization"], "Bearer peer-tok")

        with self.assertRaises(external_agents.ExternalAgentError) as ctx:
            agents.ask_any(
                self.root,
                "mac-mini",
                "Loop",
                hop_count=external_agents.MAX_HANDOFF_HOPS,
                http_post=fake_post,
            )
        self.assertEqual(ctx.exception.status, 400)


class McpBridgeTest(unittest.TestCase):
    def setUp(self) -> None:
        self.tmp = tempfile.TemporaryDirectory()
        self.home = Path(self.tmp.name)
        self.db = db_path(self.home)

    def tearDown(self) -> None:
        self.tmp.cleanup()

    def test_mint_authenticate_and_revoke_deletes_token_row(self) -> None:
        minted = mcp_bridge.mint_peer(self.db, "claude-desktop", name="Claude Desktop")
        token = minted["token"]
        self.assertTrue(token.startswith("claude-desktop:"))

        listed = mcp_bridge.list_peers(self.db)
        self.assertEqual(len(listed), 1)
        self.assertEqual(set(listed[0].keys()), {"id", "name", "created_at"})

        authed = mcp_bridge.authenticate(self.db, f"Bearer {token}")
        self.assertEqual(authed, {"id": "claude-desktop", "name": "Claude Desktop"})
        self.assertIsNone(mcp_bridge.authenticate(self.db, "Bearer claude-desktop:" + "0" * 64))
        self.assertIsNone(mcp_bridge.authenticate(self.db, None))

        self.assertTrue(mcp_bridge.revoke_peer(self.db, "claude-desktop"))
        self.assertIsNone(mcp_bridge.authenticate(self.db, f"Bearer {token}"))
        self.assertIsNone(get_setting(self.db, f"{mcp_bridge.TOKEN_PREFIX}:claude-desktop"))

    def test_async_rpc_lifecycle_and_session_hop_tracking(self) -> None:
        peer = {"id": "chatgpt", "name": "ChatGPT"}
        captured: List[Tuple[str, str, int]] = []

        async def fake_submit(sid: str, framed: str, wait_s: int) -> Dict[str, Any]:
            captured.append((sid, framed, wait_s))
            return {"status": "completed", "session_id": sid, "run_id": "r1", "reply": "Hi ChatGPT!"}

        def fake_read(run_id: str, sid: str | None) -> Dict[str, Any]:
            return {"status": "completed", "run_id": run_id, "session_id": sid or ""}

        async def run_all() -> None:
            status, init = await mcp_bridge.handle_rpc(
                self.home,
                peer,
                {"jsonrpc": "2.0", "id": 1, "method": "initialize"},
                submit_turn=fake_submit,
                read_turn=fake_read,
                version="0.146.0",
            )
            self.assertEqual(status, 200)
            self.assertEqual(init["result"]["serverInfo"]["version"], "0.146.0")

            status, notif = await mcp_bridge.handle_rpc(
                self.home,
                peer,
                {"jsonrpc": "2.0", "method": "notifications/initialized"},
                submit_turn=fake_submit,
                read_turn=fake_read,
            )
            self.assertEqual(status, 202)
            self.assertIsNone(notif)

            status, tools = await mcp_bridge.handle_rpc(
                self.home,
                peer,
                {"jsonrpc": "2.0", "id": 2, "method": "tools/list"},
                submit_turn=fake_submit,
                read_turn=fake_read,
            )
            self.assertEqual([t["name"] for t in tools["result"]["tools"]], ["bot_ask", "bot_status", "bot_roster"])

            status, call = await mcp_bridge.handle_rpc(
                self.home,
                peer,
                {
                    "jsonrpc": "2.0",
                    "id": 3,
                    "method": "tools/call",
                    "params": {"name": "bot_ask", "arguments": {"message": "Check status", "thread_id": "t9"}},
                },
                hop_count=1,
                submit_turn=fake_submit,
                read_turn=fake_read,
            )
            self.assertEqual(status, 200)
            self.assertFalse(call["result"]["isError"])
            self.assertEqual(captured[0][0], "gots-mcp-chatgpt-t9")
            self.assertIn("EXTERNAL AGENT MESSAGE", captured[0][1])
            # Session hop depth is recorded so downstream agent_ask carries hop_count=2.
            self.assertEqual(external_agents.session_hop_count("gots-mcp-chatgpt-t9"), 2)

            # Inbound hop ceiling branch refuses when caller already reached MAX_HANDOFF_HOPS.
            status, blocked = await mcp_bridge.handle_rpc(
                self.home,
                peer,
                {
                    "jsonrpc": "2.0",
                    "id": 4,
                    "method": "tools/call",
                    "params": {"name": "bot_ask", "arguments": {"message": "Loop"}},
                },
                hop_count=external_agents.MAX_HANDOFF_HOPS,
                submit_turn=fake_submit,
                read_turn=fake_read,
            )
            self.assertTrue(blocked["result"]["isError"])

        asyncio.run(run_all())


if __name__ == "__main__":
    unittest.main()
