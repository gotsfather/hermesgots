"""Unified agent roster, Hermes native A2A/peer wiring, and ``@agent`` handoff instructions.

Hermes already ships native Hermes-to-Hermes communication:
- Same-host profiles via Bot Mode's ``message_agent`` tool.
- Cross-host Hermes gateways via ``hermes peer`` (stored in the profile's ``peers.json`` or
  ``config.yaml``).
- Open Agent2Agent v1.0 peers via Hermes's ``a2a`` toolset and ``a2a_agents`` in ``config.yaml``.

This module reads those native sources alongside Gots's own ``external_agents`` into one roster
(``GET /api/plugins/gots/agents``) for the app's ``@`` mention menu, ensures the ``a2a`` toolset is
available on API server turns when ``a2a_agents`` are configured (unless the user disabled it),
registers the ``agent_list`` and ``agent_ask`` tools in the ``gots`` toolset, and registers a
system-prompt section explaining how to execute a user's ``@agent`` handoff.
"""

from __future__ import annotations

import importlib
import json
import logging
import urllib.parse
from pathlib import Path
from typing import Any, Callable, Dict, Iterable, List, Optional, Tuple

from . import external_agents, prompt_section
from .store import current_path, db_path, home_of

logger = logging.getLogger(__name__)

FEATURE = "agent_roster"
SECTION = "gots_agent_handoffs"
TOOLSET_MODULES = ("tools.toolsets", "hermes_cli.tools_config")

HANDOFF_PROMPT = """## Agent handoffs

When a user's message includes a `[MENTION — <Name> | <kind>: <id>]` marker for another agent (`bot`, `peer`, `a2a`, or `external`), treat it as a bot-mediated handoff request:

- Summarize the relevant context from this conversation instead of forwarding raw history verbatim.
- Call the matching tool for that agent kind:
  - `bot` or `peer`: use `message_agent` targeting `<id>`.
  - `a2a`: use `a2a_call` targeting `<id>`.
  - `external`: use `agent_ask` with `agent: "<id>"`.
- If you are unsure which agents are available, call `agent_list` first.
- Report the agent's reply back clearly attributed to that agent, or explain plainly if the agent could not be reached."""


def _parse_simple_yaml(text: str) -> Dict[str, Any]:
    """Minimal fallback parser for flat/nested ``config.yaml`` sections when PyYAML isn't installed."""
    root: Dict[str, Any] = {}
    stack: List[Tuple[int, Dict[str, Any]]] = [(-1, root)]
    for raw in text.splitlines():
        line = raw.split("#", 1)[0].rstrip()
        if not line.strip() or ":" not in line:
            continue
        indent = len(line) - len(line.lstrip(" "))
        key, _, rest = line.strip().partition(":")
        key = key.strip().strip("\"'")
        val_str = rest.strip()
        while len(stack) > 1 and indent <= stack[-1][0]:
            stack.pop()
        parent = stack[-1][1]
        if not val_str:
            child: Dict[str, Any] = {}
            parent[key] = child
            stack.append((indent, child))
        elif val_str.startswith("[") and val_str.endswith("]"):
            inner = val_str[1:-1].strip()
            parent[key] = [p.strip().strip("\"'") for p in inner.split(",") if p.strip()] if inner else []
        else:
            parent[key] = val_str.strip("\"'")
    return root


def _load_yaml(path: Path) -> Dict[str, Any]:
    if not path.is_file():
        return {}
    text = path.read_text(encoding="utf-8")
    try:
        import yaml  # type: ignore[import-untyped]
    except Exception:
        return _parse_simple_yaml(text)
    try:
        data = yaml.safe_load(text)
    except Exception:
        return {}
    return data if isinstance(data, dict) else {}


def _load_json(path: Path) -> Any:
    if not path.is_file():
        return None
    try:
        return json.loads(path.read_text(encoding="utf-8"))
    except Exception:
        return None


def _host_label(url: str) -> str:
    if not url:
        return ""
    parsed = urllib.parse.urlparse(url)
    return parsed.hostname or ""


def _local_profiles(home: Path, current_profile: Optional[str]) -> List[Dict[str, Any]]:
    """Read sibling Hermes profiles on this host without importing Hermes internals."""
    # A named profile lives at <hermes_root>/profiles/<name>; the default profile lives at <hermes_root>.
    if home.parent.name == "profiles":
        root = home.parent.parent
        own_name = current_profile or home.name
    else:
        root = home
        own_name = current_profile or "default"

    profiles_dir = root / "profiles"
    candidates: List[Tuple[str, Path]] = []
    if own_name != "default" and (root / "config.yaml").is_file():
        candidates.append(("default", root))
    if profiles_dir.is_dir():
        for child in sorted(profiles_dir.iterdir()):
            if child.is_dir() and child.name != own_name and not child.name.startswith("."):
                candidates.append((child.name, child))

    rows: List[Dict[str, Any]] = []
    for prof_id, prof_home in candidates:
        meta = _load_json(prof_home / "ui_meta.json")
        if not isinstance(meta, dict):
            meta = {}
        cfg = _load_yaml(prof_home / "config.yaml")
        name = str(meta.get("title") or meta.get("name") or cfg.get("bot_name") or prof_id).strip()
        desc = str(meta.get("description") or cfg.get("bot_description") or "").strip()[:160]
        row: Dict[str, Any] = {"id": prof_id, "name": name or prof_id, "kind": "bot"}
        if desc:
            row["description"] = desc
        rows.append(row)
    return rows


def _hermes_peers(home: Path) -> List[Dict[str, Any]]:
    """Read cross-host peers registered via ``hermes peer add``."""
    raw = _load_json(home / "peers.json")
    entries: Dict[str, Any] = {}
    if isinstance(raw, dict):
        peers_node = raw.get("peers")
        if isinstance(peers_node, dict):
            entries.update(peers_node)
        else:
            entries.update({k: v for k, v in raw.items() if isinstance(v, dict)})
    cfg = _load_yaml(home / "config.yaml")
    if isinstance(cfg.get("peers"), dict):
        for k, v in cfg["peers"].items():
            if isinstance(k, str) and isinstance(v, dict) and k not in entries:
                entries[k] = v

    rows: List[Dict[str, Any]] = []
    for peer_id, meta in sorted(entries.items()):
        if not isinstance(meta, dict):
            continue
        url = str(meta.get("url") or "").strip()
        name = str(meta.get("name") or peer_id).strip()
        desc = str(meta.get("description") or "").strip()[:160]
        host = _host_label(url)
        row: Dict[str, Any] = {"id": peer_id, "name": name or peer_id, "kind": "peer"}
        if host:
            row["host"] = host
        if desc:
            row["description"] = desc
        rows.append(row)
        # Support named profiles advertised under a peer (peer/profile)
        sub_profiles = meta.get("profiles")
        if isinstance(sub_profiles, list):
            for sub in sub_profiles:
                if isinstance(sub, str) and sub.strip():
                    sub_id = f"{peer_id}/{sub.strip()}"
                    sub_row: Dict[str, Any] = {
                        "id": sub_id,
                        "name": sub.strip(),
                        "kind": "peer",
                        "host": host or peer_id,
                    }
                    rows.append(sub_row)
    return rows


def _a2a_agents(home: Path) -> List[Dict[str, Any]]:
    """Read A2A v1.0 agents configured in ``config.yaml`` under ``a2a_agents``."""
    cfg = _load_yaml(home / "config.yaml")
    raw = cfg.get("a2a_agents")
    if not isinstance(raw, dict):
        return []
    rows: List[Dict[str, Any]] = []
    for agent_id, meta in sorted(raw.items()):
        if not isinstance(agent_id, str) or not isinstance(meta, dict):
            continue
        url = str(meta.get("url") or "").strip()
        name = str(meta.get("name") or agent_id).strip()
        caps = meta.get("capabilities")
        desc = str(meta.get("description") or "").strip()
        if not desc and isinstance(caps, list) and caps:
            desc = ", ".join(str(c) for c in caps[:4])
        host = _host_label(url)
        row: Dict[str, Any] = {"id": agent_id, "name": name or agent_id, "kind": "a2a"}
        if host:
            row["host"] = host
        if desc:
            row["description"] = desc[:160]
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
        if rec.get("description"):
            row["description"] = rec["description"][:160]
        rows.append(row)
    return rows


def roster(home: Path, *, current_profile: Optional[str] = None) -> Dict[str, Any]:
    """Unified roster of every agent this bot can hand off to."""
    seen: set[Tuple[str, str]] = set()
    items: List[Dict[str, Any]] = []
    for group in (
        _local_profiles(home, current_profile),
        _hermes_peers(home),
        _a2a_agents(home),
        _external_rows(home),
    ):
        for row in group:
            key = (row["kind"], row["id"])
            if key in seen:
                continue
            seen.add(key)
            items.append(row)
    return {"object": "gots.agent_roster", "agents": items}


def _with_a2a(original: Callable[..., Any]) -> Callable[..., Any]:
    """Ensure ``a2a`` is included on ``api_server`` turns when this profile has ``a2a_agents``."""

    def wrapped(platform: Any, *args: Any, **kwargs: Any) -> Any:
        toolsets = original(platform, *args, **kwargs)
        if str(platform or "").lower() != "api_server":
            return toolsets
        try:
            home = home_of(current_path())
            cfg = _load_yaml(home / "config.yaml")
            disabled = cfg.get("agent", {}).get("disabled_toolsets") if isinstance(cfg.get("agent"), dict) else None
            if isinstance(disabled, list) and "a2a" in disabled:
                return toolsets
            if isinstance(cfg.get("a2a_agents"), dict) and cfg["a2a_agents"]:
                if isinstance(toolsets, list) and "a2a" not in toolsets:
                    return [*toolsets, "a2a"]
                if isinstance(toolsets, tuple) and "a2a" not in toolsets:
                    return (*toolsets, "a2a")
        except Exception:
            logger.debug("gots: could not inspect a2a_agents for api_server toolsets", exc_info=True)
        return toolsets

    wrapped.gots_agents = True  # type: ignore[attr-defined]
    return wrapped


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


def _schema(name: str, description: str, properties: Dict[str, Any], required: Iterable[str] = ()) -> Dict[str, Any]:
    return {
        "name": name,
        "description": description,
        "parameters": {"type": "object", "properties": properties, "required": list(required)},
    }


SCHEMAS: Dict[str, Dict[str, Any]] = {
    "agent_list": _schema(
        "agent_list",
        "List every agent this bot can hand off to: same-host Hermes bots, cross-host Hermes peers, "
        "A2A agents, and configured external agents (such as Claude, ChatGPT or Antigravity).",
        {},
    ),
    "agent_ask": _schema(
        "agent_ask",
        "Send a message and optional context summary to a configured external agent (kind 'external' "
        "in agent_list) and return its attributed reply. For same-host bots or Hermes peers use "
        "message_agent; for A2A agents use a2a_call.",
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


def register(ctx: Any) -> bool:
    """Register ``agent_list`` and ``agent_ask`` in the ``gots`` toolset."""
    add = getattr(ctx, "register_tool", None)
    if not callable(add):
        return False

    def handle_list(_args: Dict[str, Any], **_kwargs: Any) -> str:
        home = home_of(current_path())
        return json.dumps(roster(home), ensure_ascii=False)

    def handle_ask(args: Dict[str, Any], **_kwargs: Any) -> str:
        home = home_of(current_path())
        agent_id = str(args.get("agent") or "").strip()
        message = str(args.get("message") or "").strip()
        context = str(args.get("context") or "")
        thread_id = str(args.get("thread_id") or "")
        try:
            result = external_agents.ask(
                home,
                agent_id,
                message,
                context=context,
                thread_id=thread_id,
            )
            return json.dumps({"ok": True, **result}, ensure_ascii=False)
        except external_agents.ExternalAgentError as err:
            return json.dumps({"ok": False, "error": str(err)}, ensure_ascii=False)

    try:
        add(
            name="agent_list",
            toolset="gots",
            schema=SCHEMAS["agent_list"],
            handler=handle_list,
        )
        add(
            name="agent_ask",
            toolset="gots",
            schema=SCHEMAS["agent_ask"],
            handler=handle_ask,
        )
    except Exception:
        logger.warning("gots: couldn't register agent handoff tools", exc_info=True)
        return False
    return True
