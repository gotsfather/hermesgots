"""Outbound external agents: Claude, ChatGPT, Antigravity, MCP or A2A endpoints reached from a bot.

Hermes already handles same-host bots (``message_agent``), cross-host Hermes gateways
(``hermes peer``) and A2A v1.0 peers (``a2a_call``). This module covers external agents that are
registered directly on the Gots plugin — remote A2A agents, MCP servers, or direct OpenAI /
Anthropic HTTP endpoints — so a bot can call them through ``agent_ask`` and list everything it can
reach through ``agent_list``.

Secrets never live in ``gots.db``: each agent names an environment variable (``api_key_env``) that
is resolved at call time through Hermes's ``agent.credential_pool.get_env_prefer_dotenv`` (never
``os.environ`` directly, so multi-profile gateways never leak credentials across profiles).

Every outbound call is bounded by a timeout, a reply byte cap, URL validation (HTTPS anywhere,
HTTP on loopback only) and a hop-count ceiling (``MAX_HOPS``) to prevent agent-to-agent loops.
"""

from __future__ import annotations

import ipaddress
import json
import logging
import re
import urllib.error
import urllib.parse
import urllib.request
from pathlib import Path
from typing import Any, Callable, Dict, List, Optional, Tuple

from . import mcp_call
from .store import db_path, get_setting, now_ms, put_setting

logger = logging.getLogger(__name__)

FEATURE = "external_agents"
SETTING = "external_agents"

KINDS = frozenset({"a2a", "mcp", "openai", "anthropic"})
AGENT_ID = re.compile(r"\A[a-z0-9][a-z0-9._-]{0,63}\Z")
ENV_VAR = re.compile(r"\A[A-Z_][A-Z0-9_]{0,127}\Z")

DEFAULT_TIMEOUT_S = 60
MIN_TIMEOUT_S = 5
MAX_TIMEOUT_S = 300
MAX_HOPS = 3
MAX_REPLY_BYTES = 1024 * 1024  # 1 MiB
MAX_AGENTS = 50

DEFAULT_URLS: Dict[str, str] = {
    "openai": "https://api.openai.com/v1/chat/completions",
    "anthropic": "https://api.anthropic.com/v1/messages",
}
DEFAULT_MODELS: Dict[str, str] = {
    "openai": "gpt-4o",
    "anthropic": "claude-sonnet-4-5",
}


class ExternalAgentError(Exception):
    """A refused configuration or failed external agent call, with an HTTP status for routes."""

    def __init__(self, message: str, status: int = 400) -> None:
        super().__init__(message)
        self.status = status


def _read_secret(key: str) -> Optional[str]:
    """Read a profile-scoped secret via Hermes's credential pool — never ``os.environ`` directly."""
    if not key:
        return None
    try:
        from agent.credential_pool import get_env_prefer_dotenv  # type: ignore[import-not-found]
    except Exception:
        return None
    try:
        value = get_env_prefer_dotenv(key)
    except Exception:
        return None
    return value.strip() if isinstance(value, str) and value.strip() else None


def _is_loopback_host(host: str) -> bool:
    cleaned = host.strip().lower().strip("[]")
    if cleaned == "localhost":
        return True
    try:
        return ipaddress.ip_address(cleaned).is_loopback
    except ValueError:
        return False


def validate_url(url: str) -> str:
    """HTTPS anywhere, HTTP on loopback only. Refuses credentials embedded in the URL."""
    cleaned = url.strip()
    parsed = urllib.parse.urlparse(cleaned)
    if parsed.scheme not in ("https", "http"):
        raise ExternalAgentError("Agent URL must start with https:// (or http:// on localhost).", 400)
    if not parsed.hostname:
        raise ExternalAgentError("Agent URL must include a hostname.", 400)
    if parsed.username or parsed.password:
        raise ExternalAgentError("Agent URL must not embed credentials; use api_key_env instead.", 400)
    if parsed.scheme == "http" and not _is_loopback_host(parsed.hostname):
        raise ExternalAgentError("Plain http:// is only allowed for loopback hosts; use https://.", 400)
    return cleaned


def _load_map(path: Path) -> Dict[str, Dict[str, Any]]:
    raw = get_setting(path, SETTING)
    if not isinstance(raw, dict):
        return {}
    out: Dict[str, Dict[str, Any]] = {}
    for key, value in raw.items():
        if isinstance(key, str) and isinstance(value, dict):
            out[key] = dict(value)
    return out


def _save_map(path: Path, data: Dict[str, Dict[str, Any]]) -> None:
    put_setting(path, SETTING, data)


def _public_record(record: Dict[str, Any]) -> Dict[str, Any]:
    return {
        "id": record["id"],
        "name": record["name"],
        "kind": record["kind"],
        "url": record.get("url") or "",
        "mcp_tool": record.get("mcp_tool") or "",
        "model": record.get("model") or "",
        "api_key_env": record.get("api_key_env") or "",
        "description": record.get("description") or "",
        "timeout": int(record.get("timeout") or DEFAULT_TIMEOUT_S),
        "enabled": bool(record.get("enabled", True)),
        "updated_at": int(record.get("updated_at") or 0),
    }


def list_agents(path: Path) -> List[Dict[str, Any]]:
    """Every configured external agent on this profile, sorted by name."""
    items = [_public_record(rec) for rec in _load_map(path).values()]
    items.sort(key=lambda r: (r["name"].lower(), r["id"]))
    return items


def get_agent(path: Path, agent_id: str) -> Optional[Dict[str, Any]]:
    rec = _load_map(path).get(agent_id)
    return _public_record(rec) if rec is not None else None


def upsert_agent(path: Path, payload: Dict[str, Any]) -> Dict[str, Any]:
    """Validate and save one external agent record."""
    if not isinstance(payload, dict):
        raise ExternalAgentError("Expected a JSON object.", 400)
    agent_id = str(payload.get("id") or "").strip().lower()
    if not AGENT_ID.match(agent_id):
        raise ExternalAgentError(
            "Agent id must be 1–64 lowercase letters, digits, '.', '_' or '-', starting with a letter or digit.",
            400,
        )
    name = str(payload.get("name") or agent_id).strip()[:80]
    if not name:
        raise ExternalAgentError("Agent name cannot be empty.", 400)
    kind = str(payload.get("kind") or "").strip().lower()
    if kind not in KINDS:
        raise ExternalAgentError(f"Agent kind must be one of: {', '.join(sorted(KINDS))}.", 400)

    url_raw = str(payload.get("url") or "").strip()
    mcp_tool = str(payload.get("mcp_tool") or "").strip()
    if kind == "mcp":
        if not url_raw and not mcp_tool:
            raise ExternalAgentError("An MCP agent needs either a remote url or a local mcp_tool (<server>.<tool>).", 400)
        if mcp_tool:
            try:
                mcp_call.split(mcp_tool)
            except Exception as err:
                raise ExternalAgentError(str(err), 400) from err
        url = validate_url(url_raw) if url_raw else ""
    elif kind == "a2a":
        if not url_raw:
            raise ExternalAgentError("An A2A agent requires a url.", 400)
        url = validate_url(url_raw)
    else:
        url = validate_url(url_raw) if url_raw else DEFAULT_URLS[kind]

    api_key_env = str(payload.get("api_key_env") or "").strip()
    if api_key_env and not ENV_VAR.match(api_key_env):
        raise ExternalAgentError("api_key_env must be an uppercase environment variable name (e.g. ANTHROPIC_API_KEY).", 400)

    model = str(payload.get("model") or "").strip()[:120]
    if not model and kind in DEFAULT_MODELS:
        model = DEFAULT_MODELS[kind]

    description = str(payload.get("description") or "").strip()[:240]
    raw_timeout = payload.get("timeout", DEFAULT_TIMEOUT_S)
    try:
        timeout = int(raw_timeout)
    except (TypeError, ValueError) as err:
        raise ExternalAgentError("timeout must be a whole number of seconds.", 400) from err
    if timeout < MIN_TIMEOUT_S or timeout > MAX_TIMEOUT_S:
        raise ExternalAgentError(f"timeout must be between {MIN_TIMEOUT_S} and {MAX_TIMEOUT_S} seconds.", 400)

    enabled = bool(payload.get("enabled", True))
    current = _load_map(path)
    if agent_id not in current and len(current) >= MAX_AGENTS:
        raise ExternalAgentError(f"At most {MAX_AGENTS} external agents can be configured per profile.", 400)

    record = {
        "id": agent_id,
        "name": name,
        "kind": kind,
        "url": url,
        "mcp_tool": mcp_tool,
        "model": model,
        "api_key_env": api_key_env,
        "description": description,
        "timeout": timeout,
        "enabled": enabled,
        "updated_at": now_ms(),
    }
    current[agent_id] = record
    _save_map(path, current)
    return _public_record(record)


def remove_agent(path: Path, agent_id: str) -> bool:
    """Remove an external agent by id. Returns True if it existed."""
    current = _load_map(path)
    if agent_id not in current:
        return False
    del current[agent_id]
    _save_map(path, current)
    return True


HttpPost = Callable[[str, Dict[str, str], bytes, float], Tuple[int, bytes]]


def _default_http_post(url: str, headers: Dict[str, str], body: bytes, timeout: float) -> Tuple[int, bytes]:
    req = urllib.request.Request(url, data=body, headers=headers, method="POST")
    try:
        with urllib.request.urlopen(req, timeout=timeout) as resp:
            return int(resp.status), resp.read(MAX_REPLY_BYTES)
    except urllib.error.HTTPError as err:
        data = err.read(MAX_REPLY_BYTES) if err.fp else b""
        return int(err.code), data
    except urllib.error.URLError as err:
        raise ExternalAgentError(f"Could not reach {url}: {err.reason}", 502) from err
    except TimeoutError as err:
        raise ExternalAgentError(f"External agent timed out after {timeout:.0f}s.", 504) from err


def _extract_a2a_text(data: Dict[str, Any]) -> str:
    result = data.get("result")
    if isinstance(result, dict):
        # A2A v1.0 SendMessage returns a Task or Message with parts[].text
        for container in (result, result.get("status", {}).get("message"), result.get("message")):
            if isinstance(container, dict) and isinstance(container.get("parts"), list):
                texts = [
                    str(part.get("text"))
                    for part in container["parts"]
                    if isinstance(part, dict) and isinstance(part.get("text"), str)
                ]
                if texts:
                    return "\n".join(texts).strip()
        artifacts = result.get("artifacts")
        if isinstance(artifacts, list):
            texts: List[str] = []
            for art in artifacts:
                if isinstance(art, dict) and isinstance(art.get("parts"), list):
                    for part in art["parts"]:
                        if isinstance(part, dict) and isinstance(part.get("text"), str):
                            texts.append(part["text"])
            if texts:
                return "\n".join(texts).strip()
    if isinstance(data.get("error"), dict):
        msg = data["error"].get("message") or "A2A error"
        raise ExternalAgentError(f"A2A agent returned an error: {msg}", 502)
    return json.dumps(result if result is not None else data, ensure_ascii=False)


def _extract_mcp_text(data: Dict[str, Any]) -> str:
    if isinstance(data.get("error"), dict):
        msg = data["error"].get("message") or "MCP error"
        raise ExternalAgentError(f"MCP agent returned an error: {msg}", 502)
    result = data.get("result")
    if isinstance(result, dict) and isinstance(result.get("content"), list):
        texts = [
            str(item.get("text"))
            for item in result["content"]
            if isinstance(item, dict) and isinstance(item.get("text"), str)
        ]
        if texts:
            return "\n".join(texts).strip()
    return json.dumps(result if result is not None else data, ensure_ascii=False)


def ask(
    home: Path,
    agent_id: str,
    message: str,
    *,
    context: str = "",
    thread_id: str = "",
    hop_count: int = 0,
    profile: Optional[str] = None,
    http_post: Optional[HttpPost] = None,
    secret_reader: Optional[Callable[[str], Optional[str]]] = None,
) -> Dict[str, Any]:
    """Send a handoff message to a configured external agent and return its attributed reply."""
    if hop_count >= MAX_HOPS:
        raise ExternalAgentError(
            f"Handoff stopped: hop limit ({MAX_HOPS}) reached to prevent agent-to-agent loops.",
            429,
        )
    text = (message or "").strip()
    if not text:
        raise ExternalAgentError("Message cannot be empty.", 400)

    agent = get_agent(db_path(home), agent_id.strip().lower())
    if agent is None:
        raise ExternalAgentError(f"No external agent named {agent_id!r}.", 404)
    if not agent["enabled"]:
        raise ExternalAgentError(f"External agent {agent['name']!r} is disabled.", 409)

    read_secret = secret_reader or _read_secret
    post = http_post or _default_http_post
    timeout = float(agent["timeout"])
    kind = agent["kind"]
    prompt = f"{context.strip()}\n\n{text}" if context.strip() else text

    key = read_secret(agent["api_key_env"]) if agent["api_key_env"] else None
    if agent["api_key_env"] and not key:
        raise ExternalAgentError(
            f"External agent {agent['name']!r} needs {agent['api_key_env']} set in this profile's environment.",
            400,
        )

    if kind == "mcp" and agent["mcp_tool"] and not agent["url"]:
        args: Dict[str, Any] = {"message": prompt}
        if thread_id:
            args["thread_id"] = thread_id
        try:
            raw = mcp_call.call(profile, agent["mcp_tool"], args, timeout=timeout)
        except Exception as err:
            raise ExternalAgentError(f"MCP call to {agent['name']!r} failed: {err}", 502) from err
        reply = raw if isinstance(raw, str) else json.dumps(raw, ensure_ascii=False)
        return {"agent": agent["id"], "name": agent["name"], "kind": kind, "reply": reply}

    headers: Dict[str, str] = {
        "Content-Type": "application/json",
        "Accept": "application/json",
        "X-Gots-Hop-Count": str(hop_count + 1),
    }

    if kind == "a2a":
        if key:
            headers["Authorization"] = f"Bearer {key}"
        params: Dict[str, Any] = {
            "message": {
                "role": "ROLE_USER",
                "parts": [{"text": prompt}],
            }
        }
        if thread_id:
            params["message"]["contextId"] = thread_id
        payload = {"jsonrpc": "2.0", "id": 1, "method": "SendMessage", "params": params}
    elif kind == "mcp":
        if key:
            headers["Authorization"] = f"Bearer {key}"
        tool_name = agent["mcp_tool"].split(".", 1)[-1] if agent["mcp_tool"] else "bot_ask"
        tool_args: Dict[str, Any] = {"message": prompt}
        if thread_id:
            tool_args["thread_id"] = thread_id
        payload = {
            "jsonrpc": "2.0",
            "id": 1,
            "method": "tools/call",
            "params": {"name": tool_name, "arguments": tool_args},
        }
    elif kind == "openai":
        if key:
            headers["Authorization"] = f"Bearer {key}"
        messages: List[Dict[str, str]] = []
        if context.strip():
            messages.append({"role": "system", "content": context.strip()})
        messages.append({"role": "user", "content": text})
        payload = {"model": agent["model"] or DEFAULT_MODELS["openai"], "messages": messages}
    else:  # anthropic
        if key:
            headers["x-api-key"] = key
        headers["anthropic-version"] = "2023-06-01"
        payload = {
            "model": agent["model"] or DEFAULT_MODELS["anthropic"],
            "max_tokens": 4096,
            "messages": [{"role": "user", "content": text}],
        }
        if context.strip():
            payload["system"] = context.strip()

    status, raw_bytes = post(agent["url"], headers, json.dumps(payload).encode("utf-8"), timeout)
    if status >= 400:
        snippet = raw_bytes.decode("utf-8", errors="replace")[:300].strip()
        raise ExternalAgentError(f"{agent['name']} returned HTTP {status}: {snippet or 'request failed'}", 502)

    try:
        data = json.loads(raw_bytes.decode("utf-8"))
    except Exception as err:
        raise ExternalAgentError(f"{agent['name']} returned invalid JSON.", 502) from err

    if kind == "a2a":
        reply = _extract_a2a_text(data)
    elif kind == "mcp":
        reply = _extract_mcp_text(data)
    elif kind == "openai":
        choices = data.get("choices")
        if isinstance(choices, list) and choices and isinstance(choices[0], dict):
            msg = choices[0].get("message") or {}
            reply = str(msg.get("content") or "").strip()
        elif isinstance(data.get("output_text"), str):
            reply = data["output_text"].strip()
        else:
            reply = json.dumps(data, ensure_ascii=False)
    else:  # anthropic
        content = data.get("content")
        if isinstance(content, list):
            parts = [
                str(block.get("text"))
                for block in content
                if isinstance(block, dict) and block.get("type") == "text" and isinstance(block.get("text"), str)
            ]
            reply = "\n".join(parts).strip()
        else:
            reply = json.dumps(data, ensure_ascii=False)

    return {"agent": agent["id"], "name": agent["name"], "kind": kind, "reply": reply}
