"""Unit tests for the unified agent roster, external agents, and inbound MCP bridge.

Run: python3 -m unittest plugin.tests.test_agents -v
"""

from __future__ import annotations

import json
import sys
import tempfile
import unittest
from pathlib import Path
from types import ModuleType, SimpleNamespace
from typing import Any, Dict, List, Tuple

from plugin import agents, external_agents, mcp_bridge
from plugin.store import db_path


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
                hop_count=external_agents.MAX_HOPS,
                http_post=fake_post,
            )
        self.assertEqual(ctx.exception.status, 429)


class AgentRosterTest(unittest.TestCase):
    def setUp(self) -> None:
        self.tmp = tempfile.TemporaryDirectory()
        self.root = Path(self.tmp.name)
        (self.root / "config.yaml").write_text(
            "a2a_agents:\n"
            "  researcher:\n"
            "    url: https://research.example.com:9900\n"
            "    capabilities: [web_search, synthesis]\n",
            encoding="utf-8",
        )
        (self.root / "peers.json").write_text(
            json.dumps(
                {
                    "peers": {
                        "mac-mini": {
                            "url": "https://mini.ts.net:8642",
                            "name": "Mac Mini",
                            "profiles": ["reviewer"],
                        }
                    }
                }
            ),
            encoding="utf-8",
        )
        sibling = self.root / "profiles" / "coder"
        sibling.mkdir(parents=True)
        (sibling / "ui_meta.json").write_text(
            json.dumps({"title": "Coder", "description": "Writes and reviews PRs"}),
            encoding="utf-8",
        )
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

    def test_roster_merges_local_bots_peers_a2a_and_external_agents(self) -> None:
        result = agents.roster(self.root, current_profile="default")
        self.assertEqual(result["object"], "gots.agent_roster")
        by_key = {(row["kind"], row["id"]): row for row in result["agents"]}

        self.assertIn(("bot", "coder"), by_key)
        self.assertEqual(by_key[("bot", "coder")]["name"], "Coder")
        self.assertIn(("peer", "mac-mini"), by_key)
        self.assertEqual(by_key[("peer", "mac-mini")]["host"], "mini.ts.net")
        self.assertIn(("peer", "mac-mini/reviewer"), by_key)
        self.assertIn(("a2a", "researcher"), by_key)
        self.assertEqual(by_key[("a2a", "researcher")]["description"], "web_search, synthesis")
        self.assertIn(("external", "claude"), by_key)
        self.assertEqual(by_key[("external", "claude")]["transport"], "anthropic")

    def test_register_wires_tools_and_handoff_section(self) -> None:
        tools_registered: Dict[str, Any] = {}
        sections_registered: Dict[str, Any] = {}

        ctx = SimpleNamespace(
            register_tool=lambda **kw: tools_registered.__setitem__(kw["name"], kw),
            register_system_prompt_section=lambda name, fn, **_kw: sections_registered.__setitem__(name, fn),
        )
        self.assertTrue(agents.register(ctx))
        self.assertTrue(agents.register_section(ctx))
        self.assertIn("agent_list", tools_registered)
        self.assertIn("agent_ask", tools_registered)
        self.assertEqual(tools_registered["agent_list"]["toolset"], "gots")
        self.assertIn(agents.SECTION, sections_registered)
        self.assertIn("message_agent", sections_registered[agents.SECTION]())
        self.assertIn("a2a_call", sections_registered[agents.SECTION]())
        self.assertIn("agent_ask", sections_registered[agents.SECTION]())


class McpBridgeTest(unittest.TestCase):
    def setUp(self) -> None:
        self.tmp = tempfile.TemporaryDirectory()
        self.home = Path(self.tmp.name)
        self.db = db_path(self.home)

    def tearDown(self) -> None:
        self.tmp.cleanup()

    def test_mint_authenticate_and_revoke(self) -> None:
        minted = mcp_bridge.mint_peer(self.db, "claude-desktop", name="Claude Desktop")
        token = minted["token"]
        self.assertTrue(token.startswith("claude-desktop:"))

        # list_peers never exposes the token
        listed = mcp_bridge.list_peers(self.db)
        self.assertEqual(len(listed), 1)
        self.assertNotIn("token", listed[0])

        authed = mcp_bridge.authenticate(self.db, f"Bearer {token}")
        self.assertEqual(authed, {"id": "claude-desktop", "name": "Claude Desktop"})
        self.assertIsNone(mcp_bridge.authenticate(self.db, "Bearer claude-desktop:" + "0" * 64))
        self.assertIsNone(mcp_bridge.authenticate(self.db, None))

        self.assertTrue(mcp_bridge.revoke_peer(self.db, "claude-desktop"))
        self.assertIsNone(mcp_bridge.authenticate(self.db, f"Bearer {token}"))

    def test_rpc_lifecycle_and_hop_guard(self) -> None:
        peer = {"id": "chatgpt", "name": "ChatGPT"}

        status, init = mcp_bridge.handle_rpc(
            self.home, peer, {"jsonrpc": "2.0", "id": 1, "method": "initialize"}, version="0.146.0"
        )
        self.assertEqual(status, 200)
        self.assertEqual(init["result"]["serverInfo"]["version"], "0.146.0")

        status, notif = mcp_bridge.handle_rpc(
            self.home, peer, {"jsonrpc": "2.0", "method": "notifications/initialized"}
        )
        self.assertEqual(status, 202)
        self.assertIsNone(notif)

        status, tools = mcp_bridge.handle_rpc(self.home, peer, {"jsonrpc": "2.0", "id": 2, "method": "tools/list"})
        tool_names = [t["name"] for t in tools["result"]["tools"]]
        self.assertEqual(tool_names, ["bot_ask", "bot_status", "bot_roster"])

        captured: List[Tuple[str, str, int]] = []

        def fake_submit(sid: str, framed: str, wait_s: int) -> Dict[str, Any]:
            captured.append((sid, framed, wait_s))
            return {"status": "completed", "session_id": sid, "run_id": "r1", "reply": "Hi ChatGPT!"}

        status, call = mcp_bridge.handle_rpc(
            self.home,
            peer,
            {
                "jsonrpc": "2.0",
                "id": 3,
                "method": "tools/call",
                "params": {"name": "bot_ask", "arguments": {"message": "Check status", "thread_id": "t9"}},
            },
            submit_turn=fake_submit,
        )
        self.assertEqual(status, 200)
        self.assertFalse(call["result"]["isError"])
        self.assertEqual(captured[0][0], "gots-mcp-chatgpt-t9")
        self.assertIn("EXTERNAL AGENT MESSAGE", captured[0][1])

        # Hop guard refuses loops
        status, blocked = mcp_bridge.handle_rpc(
            self.home,
            peer,
            {
                "jsonrpc": "2.0",
                "id": 4,
                "method": "tools/call",
                "params": {"name": "bot_ask", "arguments": {"message": "Loop"}},
            },
            hop_count=external_agents.MAX_HOPS,
            submit_turn=fake_submit,
        )
        self.assertTrue(blocked["result"]["isError"])


if __name__ == "__main__":
    unittest.main()
