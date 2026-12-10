"""Unified remote-agent roster, Hermes native A2A wiring, and ``@agent`` handoff instructions.

Same-host bots live on the device (``app/src/lib/mentions.ts``'s ``botsOf``), which already knows
their display names, ``disabled`` state and ``hermesProfile``. This module answers only what the
device cannot know on its own:

- Cross-host Hermes peers from ``config.yaml``'s ``bot_peers`` (written by ``hermes peer add``).
- Open Agent2Agent v1.0 peers from ``config.yaml``'s ``a2a_agents``.
- External agents registered on the Gots plugin (``external_agents.py``).

It also wires Hermes's built-in ``a2a`` toolset onto ``api_server`` turns when ``a2a_agents`` are
configured (matching ``clarify._with_clarify``'s signature and ``disabled_toolsets`` check),
wires ``agent_list`` and ``agent_ask`` into API-server agents via ``tools_common.wire_tool``, and
registers the ``gots_agent_handoffs`` system-prompt section.
"""

from __future__ import annotations

import importlib
import json
import logging
import urllib.parse
from pathlib import Path
from typing import Any, Callable, Dict, List, Optional, Tuple

from . import config_keys, external_agents, link, prompt_section, tools_common
from .store import current_path, db_path, home_of

logger = logging.getLogger(__name__)

FEATURE = "agent_roster"
SECTION = "gots_agent_handoffs"
TOOLSET_MODULES = ("tools.toolsets", "hermes_cli.tools_config")

HANDOFF_PROMPT = """## Agent handoffs

When a user's message includes a `[MENTION — <Name> | <kind>: <id>]` marker for another agent (`bot`, `peer`, `a2a`, or `external`), treat it as a bot-mediated handoff request:

- Summarize the relevant context from this conversation instead of forwarding raw history verbatim.
- Call `agent_list` first if you need to check which remote agents are available.
- Dispatch using the matching tool:
  - `a2a`: call `a2a_call` targeting `<id>`.
  - `external`: call `agent_ask` with `agent: "<id>"`.
  - `bot` or `peer`: use `message_agent` targeting `<id>` if that tool is available in this session; otherwise tell the user plainly that direct bot-to-bot messaging is only available from a canonical Bot Chat (or configure an A2A / external route).
- Report the agent's reply back clearly attributed to that agent, or explain plainly if the agent could not be reached."""


def _host_label(url: str) -> str:
    if not url:
        return ""
    return urllib.parse.urlparse(url).hostname or ""


def _read_config(home: Path) -> Dict[str, Any]:
    """Read this profile's ``config.yaml`` once through Hermes's loader, logging a warning on failure."""
    cfg_path = home / "config.yaml"
    if not cfg_path.is_file():
        return {}
    try:
        return config_keys.load(cfg_path, strict=True)
    except ImportError:
        # Outside a full Hermes process (e.g. unit tests), fall back to PyYAML if installed.
        try:
            import yaml  # type: ignore[import-untyped]

            data = yaml.safe_load(cfg_path.read_text(encoding="utf-8"))
            return data if isinstance(data, dict) else {}
        except Exception:
            logger.warning("gots: couldn't read %s", cfg_path, exc_info=True)
            return {}
    except Exception:
        logger.warning("gots: couldn't read %s", cfg_path, exc_info=True)
        return {}


def _hermes_peers(cfg: Dict[str, Any]) -> List[Dict[str, Any]]:
    """Read cross-host peers from ``config.yaml``'s ``bot_peers`` (``hermes peer add``)."""
    entries = cfg.get("bot_peers")
    if not isinstance(entries, dict):
        return []
    rows: List[Dict[str, Any]] = []
    for peer_id, meta in sorted(entries.items()):
        if not isinstance(peer_id, str) or not isinstance(meta, dict):
            continue
        url = str(meta.get("url") or "").strip()
        name = str(meta.get("name") or peer_id).strip()
        host = _host_label(url)
        row: Dict[str, Any] = {"id": peer_id, "name": name or peer_id, "kind": "peer"}
        if host:
            row["host"] = host
        rows.append(row)
        sub_profiles = meta.get("profiles")
        if isinstance(sub_profiles, list):
            for sub in sub_profiles:
                if isinstance(sub, str) and sub.strip():
                    # Fall back to peer_id when the peer URL has no parseable hostname.
                    rows.append(
                        {
                            "id": f"{peer_id}/{sub.strip()}",
                            "name": sub.strip(),
                            "kind": "peer",
                            "host": host or peer_id,
                        }
                    )
    return rows


def _a2a_agents(cfg: Dict[str, Any]) -> List[Dict[str, Any]]:
    """Read A2A v1.0 agents configured in ``config.yaml`` under ``a2a_agents``."""
    raw = cfg.get("a2a_agents")
    if not isinstance(raw, dict):
        return []
    rows: List[Dict[str, Any]] = []
    for agent_id, meta in sorted(raw.items()):
        if not isinstance(agent_id, str) or not isinstance(meta, dict):
            continue
        url = str(meta.get("url") or "").strip()
        name = str(meta.get("name") or agent_id).strip()
        host = _host_label(url)
        row: Dict[str, Any] = {"id": agent_id, "name": name or agent_id, "kind": "a2a"}
        if host:
            row["host"] = host
        rows.append(row)
    return rows


def _external_rows(home: Path) -> List[Dict[str, Any]]:
    rows: List[Dict[str, Any]] = []
    for rec in external_agents.list_agents(db_path(home)):
        if not rec.get("enabled", True):
            continue
        row: Dict[str, Any] = {
            "id": rec["id"],
            "name": rec["name"],
            "kind": "external",
            "transport": rec["kind"],
        }
        host = _host_label(rec.get("url") or "")
        if host:
            row["host"] = host
        rows.append(row)
    return rows


def roster(home: Path) -> Dict[str, Any]:
    """Remote agents this bot can hand off to: Hermes ``bot_peers``, ``a2a_agents``, and external agents."""
    cfg = _read_config(home)
    seen: set[Tuple[str, str]] = set()
    items: List[Dict[str, Any]] = []
    for group in (_hermes_peers(cfg), _a2a_agents(cfg), _external_rows(home)):
        for row in group:
            key = (row["kind"], row["id"])
            if key in seen:
                continue
            seen.add(key)
            items.append(row)
    return {"object": "gots.agent_roster", "agents": items}


def _a2a_disabled(config: Any) -> bool:
    """Whether the profile switched ``a2a`` off (``agent.disabled_toolsets`` as list or string)."""
    try:
        names = (config.get("agent") or {}).get("disabled_toolsets") or []
    except Exception:
        return False
    if isinstance(names, str):
        return "a2a" in [part.strip() for part in names.split(",")]
    return "a2a" in [str(name).strip() for name in names]


def _with_a2a(original: Callable[..., Any]) -> Callable[..., Any]:
    """Ensure ``a2a`` is included on ``api_server`` turns when ``config`` declares ``a2a_agents``."""

    def get_platform_tools(config: Any, platform: Any, *args: Any, **kwargs: Any) -> Any:
        enabled = original(config, platform, *args, **kwargs)
        if platform == "api_server" and "a2a" not in enabled and not _a2a_disabled(config):
            a2a_cfg = config.get("a2a_agents") if isinstance(config, dict) else None
            if isinstance(a2a_cfg, dict) and a2a_cfg:
                return set(enabled) | {"a2a"}
        return enabled

    get_platform_tools.gots_agents = True  # type: ignore[attr-defined]
    return get_platform_tools


def include_toolsets() -> bool:
    """Wire ``a2a`` onto ``api_server`` runs when configured, mirroring ``clarify.include_toolset``."""
    wired = False
    for name in TOOLSET_MODULES:
        try:
            module = importlib.import_module(name)
        except Exception:
            continue
        original = getattr(module, "_get_platform_tools", None)
        if not callable(original):
            continue
        if not getattr(original, "gots_agents", False):
            module._get_platform_tools = _with_a2a(original)
        wired = True
    return wired


def content(_session: Any = None) -> str:
    """The handoff prompt section, fixed text so prompt caching holds across turns."""
    return HANDOFF_PROMPT


def register_section(ctx: Any) -> bool:
    """Tell new sessions how to execute ``@agent`` handoffs."""
    return prompt_section.register(ctx, SECTION, content, "how to hand off to mentioned agents")


SCHEMAS: Dict[str, Dict[str, Any]] = {
    "agent_list": tools_common.tool_schema(
        "agent_list",
        "List every remote agent this bot can hand off to: cross-host Hermes peers, A2A agents, "
        "and configured external agents (such as Claude, ChatGPT or Antigravity).",
        {},
    ),
    "agent_ask": tools_common.tool_schema(
        "agent_ask",
        "Send a message and optional context summary to a configured external agent (kind 'external' "
        "in agent_list) and return its attributed reply. For A2A agents use a2a_call.",
        {
            "agent": {"type": "string", "description": "The external agent id from agent_list."},
            "message": {"type": "string", "description": "The task or question for the external agent."},
            "context": {
                "type": "string",
                "description": "Concise summary of the relevant conversation context.",
            },
            "thread_id": {
                "type": "string",
                "description": "Optional thread id to continue a multi-turn exchange.",
            },
        },
        ["agent", "message"],
    ),
}


def wire(adapter: Any) -> bool:
    """Ensure API-server agents carry ``agent_list`` and ``agent_ask`` and include ``a2a`` when configured."""
    include_toolsets()
    a = tools_common.wire_tool(adapter, "agent_list", SCHEMAS["agent_list"], "agent_list")
    b = tools_common.wire_tool(adapter, "agent_ask", SCHEMAS["agent_ask"], "agent_ask")
    return a and b


def register(ctx: Any) -> bool:
    """Register ``agent_list`` and ``agent_ask`` in the ``gots`` toolset."""
    add = getattr(ctx, "register_tool", None)
    if not callable(add):
        return False

    def handle_list(_args: Dict[str, Any], **_kwargs: Any) -> str:
        home = home_of(current_path())
        return json.dumps(roster(home), ensure_ascii=False)

    def handle_ask(args: Dict[str, Any], **kwargs: Any) -> str:
        home = home_of(current_path())
        agent_id = str(args.get("agent") or "").strip()
        message = str(args.get("message") or "").strip()
        context = str(args.get("context") or "")
        thread_id = str(args.get("thread_id") or "")
        session_id = kwargs.get("session_id") or kwargs.get("task_id")
        profile = link.profile_name(home)
        hop_count = external_agents.session_hop_count(str(session_id) if session_id else None)
        try:
            result = external_agents.ask(
                home,
                agent_id,
                message,
                context=context,
                thread_id=thread_id,
                hop_count=hop_count,
                profile=profile,
            )
            return json.dumps({"ok": True, **result}, ensure_ascii=False)
        except external_agents.ExternalAgentError as err:
            return json.dumps({"ok": False, "error": str(err)}, ensure_ascii=False)

    try:
        r1 = add(
            name="agent_list",
            toolset="gots",
            schema=SCHEMAS["agent_list"],
            handler=handle_list,
            emoji="🤝",
        )
        r2 = add(
            name="agent_ask",
            toolset="gots",
            schema=SCHEMAS["agent_ask"],
            handler=handle_ask,
            emoji="🤝",
        )
    except Exception:
        logger.warning("gots: couldn't register agent handoff tools", exc_info=True)
        return False
    return r1 is not False and r2 is not False
