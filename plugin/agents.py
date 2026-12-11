"""Unified agent roster, Hermes native A2A wiring, and ``@agent`` handoff dispatch.

- ``roster(home)`` serves ``GET /api/plugins/gots/agents`` with remote agents the device cannot
  discover on its own: cross-host ``bot_peers``, ``a2a_agents``, and Gots ``external_agents``.
- ``tool_roster(home)`` serves the ``agent_list`` tool with all handoff targets: same-host sibling
  Hermes profiles (``kind: "bot"``), cross-host ``bot_peers`` (``kind: "peer"``), ``a2a_agents``
  (``kind: "a2a"``), and ``external_agents`` (``kind: "external"``).
- ``ask_any(...)`` powers ``agent_ask`` for same-host bots (via loopback ``/v1/chat/completions``),
  cross-host Hermes peers (via peer ``/v1/chat/completions`` with ``HERMES_PEER_<NAME>_KEY``), and
  configured external agents — working in both regular chats and Bot Chats.
"""

from __future__ import annotations

import importlib
import json
import logging
import urllib.error
import urllib.parse
import urllib.request
from pathlib import Path
from typing import Any, Callable, Dict, List, Optional, Tuple

from . import config_keys, credentials, external_agents, link, outbox, peers, prompt_section, tools_common
from .profile_scope import profile_scope
from .store import current_path, db_path, home_of

logger = logging.getLogger(__name__)

FEATURE = "agent_roster"
SECTION = "gots_agent_handoffs"
TOOLSET_MODULES = ("tools.toolsets", "hermes_cli.tools_config")
BOT_TIMEOUT_SECONDS = 90

_adapter: Any = None

HANDOFF_PROMPT = """## Agent handoffs

When a user's message includes a `[MENTION — <Name> | <kind>: <id>]` marker for another agent (`bot`, `peer`, `a2a`, or `external`), treat it as a bot-mediated handoff request:

- Summarize the relevant context from this conversation instead of forwarding raw history verbatim.
- Call `agent_list` first if you need to check which bots, peers or external agents are available.
- Dispatch using the matching tool:
  - `bot`, `peer`, or `external`: call `agent_ask` with `agent: "<id>"` (works in any chat, including non-Bot chats).
  - `a2a`: call `a2a_call` targeting `<id>`.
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


def _sibling_homes(home: Path) -> List[Path]:
    """Every other Hermes profile home on this host (served homes + on-disk profiles, excluding self)."""
    candidates: List[Path] = []
    if _adapter is not None:
        try:
            candidates.extend(link.served_homes(_adapter))
        except Exception:
            logger.debug("gots: couldn't read served_homes for local bots", exc_info=True)
    candidates.extend(link.profile_homes(home))

    self_resolved = home.resolve()
    seen: set[Path] = {self_resolved}
    siblings: List[Path] = []
    for candidate in candidates:
        try:
            resolved = candidate.resolve()
        except OSError:
            continue
        if resolved in seen or not candidate.is_dir():
            continue
        seen.add(resolved)
        siblings.append(candidate)
    return siblings


def _local_bot_label(sibling: Path, profile: str) -> str:
    cfg = _read_config(sibling)
    agent_cfg = cfg.get("agent") if isinstance(cfg.get("agent"), dict) else {}
    name = str(agent_cfg.get("name") or cfg.get("name") or "").strip()
    return name or profile


def _local_bots(home: Path) -> List[Dict[str, Any]]:
    """Same-host sibling Hermes profiles reachable via local API server loopback."""
    rows: List[Dict[str, Any]] = []
    for sibling in _sibling_homes(home):
        profile = link.profile_name(sibling)
        rows.append(
            {
                "id": profile,
                "name": _local_bot_label(sibling, profile),
                "kind": "bot",
                "host": "local",
            }
        )
    return sorted(rows, key=lambda r: r["id"].lower())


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


def _dedupe(groups: Tuple[List[Dict[str, Any]], ...]) -> List[Dict[str, Any]]:
    seen: set[Tuple[str, str]] = set()
    items: List[Dict[str, Any]] = []
    for group in groups:
        for row in group:
            key = (row["kind"], row["id"])
            if key in seen:
                continue
            seen.add(key)
            items.append(row)
    return items


def roster(home: Path) -> Dict[str, Any]:
    """Remote agents for ``GET /api/plugins/gots/agents``: ``bot_peers``, ``a2a_agents``, and external agents."""
    cfg = _read_config(home)
    items = _dedupe((_hermes_peers(cfg), _a2a_agents(cfg), _external_rows(home)))
    return {"object": "gots.agent_roster", "agents": items}


def tool_roster(home: Path) -> Dict[str, Any]:
    """Full handoff roster for ``agent_list``: same-host bots, cross-host peers, A2A, and external agents."""
    cfg = _read_config(home)
    items = _dedupe((_local_bots(home), _hermes_peers(cfg), _a2a_agents(cfg), _external_rows(home)))
    return {"object": "gots.agent_roster", "agents": items}


def _loopback_for_sibling(sibling: Path, profile: str) -> str:
    """Resolve the loopback base URL for a same-host sibling profile."""
    if _adapter is not None:
        try:
            served = {p.resolve() for p in link.served_homes(_adapter)}
            if sibling.resolve() in served:
                return outbox.loopback(_adapter, profile)
        except Exception:
            pass
    own_port = link.env_value(sibling, "API_SERVER_PORT").strip()
    if own_port.isdigit():
        return f"http://127.0.0.1:{int(own_port)}"
    return outbox.loopback(_adapter, profile)


def _post_hermes_completion(
    base_url: str,
    auth_header: Optional[str],
    *,
    message: str,
    context: str,
    caller_profile: str,
    hop_count: int,
    http_post: Optional[Callable[..., Dict[str, Any]]] = None,
) -> str:
    """Send a synchronous ``/v1/chat/completions`` handoff turn to a Hermes gateway."""
    url = f"{base_url.rstrip('/')}/v1/chat/completions"
    prompt = (
        f"[Handoff from {caller_profile}]\n"
        f"{f'Context: {context}\n\n' if context else ''}"
        f"Request: {message}"
    )
    payload = {
        "model": "hermes-agent",
        "messages": [{"role": "user", "content": prompt}],
        "stream": False,
    }
    headers: Dict[str, str] = {
        "Content-Type": "application/json",
        "X-Gots-Handoff-Hop": str(hop_count + 1),
    }
    if auth_header:
        headers["Authorization"] = auth_header

    if http_post is not None:
        data = http_post(url, payload, headers)
    else:
        body = json.dumps(payload, ensure_ascii=False).encode("utf-8")
        req = urllib.request.Request(url, data=body, headers=headers, method="POST")
        try:
            with urllib.request.urlopen(req, timeout=BOT_TIMEOUT_SECONDS) as resp:
                data = json.loads(resp.read().decode("utf-8"))
        except urllib.error.HTTPError as err:
            detail = ""
            try:
                detail = err.read().decode("utf-8", errors="replace")[:300]
            except Exception:
                pass
            raise external_agents.ExternalAgentError(
                f"Target Hermes bot answered HTTP {err.code}: {detail or err.reason}", 502
            ) from err
        except Exception as err:
            raise external_agents.ExternalAgentError(
                f"Couldn't reach target Hermes bot at {url}: {err}", 502
            ) from err

    choices = data.get("choices") if isinstance(data, dict) else None
    if isinstance(choices, list) and choices:
        msg = choices[0].get("message") if isinstance(choices[0], dict) else None
        if isinstance(msg, dict) and isinstance(msg.get("content"), str):
            return msg["content"].strip()
    raise external_agents.ExternalAgentError("Target Hermes bot returned an empty reply.", 502)


def _find_local_bot(home: Path, target: str) -> Optional[Tuple[Path, str, str]]:
    needle = target.strip().lower()
    if not needle:
        return None
    for sibling in _sibling_homes(home):
        profile = link.profile_name(sibling)
        label = _local_bot_label(sibling, profile)
        if profile.lower() == needle or label.lower() == needle:
            return sibling, profile, label
    return None


def _find_peer(home: Path, target: str) -> Optional[Tuple[str, str, str, Optional[str]]]:
    """Return ``(peer_id, display_name, base_url, sub_profile)`` for a ``bot_peers`` entry."""
    cfg = _read_config(home)
    entries = cfg.get("bot_peers")
    if not isinstance(entries, dict):
        return None
    raw = target.strip()
    peer_key, _, sub = raw.partition("/")
    needle = peer_key.lower()
    for pid, meta in entries.items():
        if not isinstance(pid, str) or not isinstance(meta, dict):
            continue
        name = str(meta.get("name") or pid).strip()
        if pid.lower() == needle or name.lower() == needle:
            url = str(meta.get("url") or "").strip()
            if not url:
                return None
            return pid, (sub or name or pid), url, (sub.strip() or None)
    return None


def ask_any(
    home: Path,
    agent_id: str,
    message: str,
    *,
    context: str = "",
    thread_id: str = "",
    hop_count: int = 0,
    profile: str = "default",
    http_post: Optional[Callable[..., Dict[str, Any]]] = None,
) -> Dict[str, Any]:
    """Dispatch a handoff to an external agent, same-host sibling bot, or cross-host Hermes peer."""
    if hop_count >= external_agents.MAX_HANDOFF_HOPS:
        raise external_agents.ExternalAgentError(
            f"Handoff hop limit ({external_agents.MAX_HANDOFF_HOPS}) reached; refusing loop.", 400
        )

    # 1. Configured external agent (Claude, ChatGPT, Antigravity, MCP, A2A)
    if external_agents.get_agent(db_path(home), agent_id) is not None:
        return external_agents.ask(
            home,
            agent_id,
            message,
            context=context,
            thread_id=thread_id,
            hop_count=hop_count,
            profile=profile,
        )

    # 2. Same-host sibling Hermes bot (e.g. @ops)
    local_match = _find_local_bot(home, agent_id)
    if local_match is not None:
        sibling, sibling_profile, label = local_match
        base_url = _loopback_for_sibling(sibling, sibling_profile)
        auth = link.authorization(sibling) or link.authorization(link.root_home(sibling))
        reply = _post_hermes_completion(
            base_url,
            auth,
            message=message,
            context=context,
            caller_profile=profile,
            hop_count=hop_count,
            http_post=http_post,
        )
        return {"agent": sibling_profile, "name": label, "kind": "bot", "reply": reply}

    # 3. Cross-host Hermes peer (config.yaml bot_peers)
    peer_match = _find_peer(home, agent_id)
    if peer_match is not None:
        peer_id, label, raw_url, sub_profile = peer_match
        base_url = external_agents.validate_url(raw_url)
        if sub_profile:
            base_url = f"{base_url.rstrip('/')}/p/{urllib.parse.quote(sub_profile, safe='')}"
        key = ""
        try:
            lookup = credentials.env_lookup()
            with profile_scope(home):
                key = str(lookup(peers.env_key(peer_id)) or "").strip()
        except ImportError:
            key = ""
        auth = f"Bearer {key}" if key else None
        reply = _post_hermes_completion(
            base_url,
            auth,
            message=message,
            context=context,
            caller_profile=profile,
            hop_count=hop_count,
            http_post=http_post,
        )
        return {"agent": agent_id, "name": label, "kind": "peer", "reply": reply}

    raise external_agents.ExternalAgentError(
        f"No bot, peer or external agent named '{agent_id}'. Call agent_list to see available targets.",
        404,
    )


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
        "List every agent this bot can hand off to: same-host sibling Hermes bots, cross-host "
        "Hermes peers, A2A agents, and configured external agents (Claude, ChatGPT, Antigravity).",
        {},
    ),
    "agent_ask": tools_common.tool_schema(
        "agent_ask",
        "Send a message and optional context summary to a same-host sibling bot (kind 'bot'), "
        "cross-host Hermes peer (kind 'peer'), or external agent (kind 'external') from agent_list "
        "and return its attributed reply. For A2A agents use a2a_call.",
        {
            "agent": {"type": "string", "description": "The agent id from agent_list (e.g. 'ops')."},
            "message": {"type": "string", "description": "The task or question for the target agent."},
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
    global _adapter
    _adapter = adapter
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
        return json.dumps(tool_roster(home), ensure_ascii=False)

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
            result = ask_any(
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
