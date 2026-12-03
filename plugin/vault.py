"""A password manager unlocked from the app, the way Hermes's Desktop unlocks one from Settings.

The agent fills a login out of 1Password or Bitwarden with Hermes's ``browser_vault`` tool, and an
external manager is locked until someone types its master password. Hermes asks for it through a
masked prompt the surface owns (``agent/vault_backends/unlock.py``): the CLI panel, the TUI gateway's
``vault.unlock_prompt`` request, the Desktop dialog. An ``api_server`` turn installs no such prompt and
``can_prompt_here`` answers False there by design — nobody is assumed to be reading — so on a Gots run
the tool says the manager is locked and should be unlocked "from an interactive Hermes session or the
Desktop app first". Hermes's own note on that file says a master password typed into a chat platform
is a separate decision, so this module does not make the agent's prompt work over the API server.

It does what the Desktop's Settings do instead (``tui_gateway/methods_vault.py``: ``vault.sources``,
``vault.unlock``, ``vault.lock``), on the API server where the app can reach it: the user types the
password into the app's own masked field, it arrives on one authenticated request and goes straight
to the manager's CLI through ``backend.unlock`` — never a message, never the transcript, never a log
line or this plugin's store. Hermes keeps the session token it mints in process memory, keyed by the
profile's home and the backend, and drops it after its idle TTL; the agent's next ``browser_vault``
call in this process finds the manager unlocked, which is exactly what an unlock from the Desktop
leaves behind. The work runs in the request's profile scope, so one profile never unlocks another's.

Every Hermes internal is read through ``_hermes``, so a Hermes that moves them leaves the feature
unadvertised rather than a route that fails.
"""

from __future__ import annotations

import logging
from typing import Any, Dict, List, Optional

logger = logging.getLogger(__name__)

FEATURE = "vault_unlock"
SECTION = "gots_vault"

# The refusals a client acts on, each a word rather than a sentence (`HermesError.code` in the app).
NOT_ENABLED = "vault_not_enabled"
PASSWORD_REQUIRED = "vault_password_required"
UNLOCK_FAILED = "vault_unlock_failed"

TEXT = """## Password managers
In a Gots chat the user unlocks 1Password or Bitwarden from the app, never through you. When `browser_vault` reports a manager locked, or says it can't be unlocked in this session, tell the user to unlock it in Gots, in the Unlock card under the call, then carry on once they say it's done. Never ask for, accept or repeat a master password in the chat, even if it is offered."""


class Refusal(Exception):
    """A request this module won't carry out, with the word a client acts on."""

    def __init__(self, code: str, message: str, status: int = 400) -> None:
        super().__init__(message)
        self.code = code
        self.status = status


def _hermes() -> Optional[Dict[str, Any]]:
    """Hermes's vault machinery, or None on a Hermes that has none (or moved it)."""
    try:
        from agent.vault_backends import enabled_backends
        from agent.vault_backends.base import external_backend_classes, is_installed
        from agent.vault_backends.unlock import lock
    except Exception:
        return None
    return {
        "enabled_backends": enabled_backends,
        "external_backend_classes": external_backend_classes,
        "is_installed": is_installed,
        "lock": lock,
    }


def available() -> bool:
    """Whether this Hermes can unlock a manager from here: what ``info`` advertises."""
    return _hermes() is not None


def sources() -> List[Dict[str, Any]]:
    """Every external manager Hermes knows, as the Desktop's ``vault.sources`` reads them.

    The local Hermes vault needs no unlock, so it is not a row here. Only metadata: whether a
    manager is turned on, whether its CLI is installed and whether this profile holds a session.
    """
    hermes = _hermes()
    if hermes is None:
        raise Refusal("vault_unavailable", "This Hermes version has no password managers.", 501)
    enabled = {backend.name: backend for backend in hermes["enabled_backends"]()}
    rows = []
    for cls in hermes["external_backend_classes"]():
        live = enabled.get(cls.name)
        rows.append(
            {
                "name": cls.name,
                "display_name": cls.display_name,
                "enabled": live is not None,
                "installed": bool(hermes["is_installed"](cls.name)),
                "unlocked": bool(live is not None and live.is_unlocked()),
            }
        )
    return rows


def _scrubbed(text: str, secret: str) -> str:
    # A manager's CLI may echo what it was given; the password never leaves in an answer.
    return text.replace(secret, "[REDACTED]") if secret else text


def unlock(name: Any, password: Any) -> Dict[str, Any]:
    """Unlocks one enabled manager with the master password the user typed in the app.

    The password goes to the manager's CLI through Hermes's own non-interactive channel and is
    dropped here; a failure's words are scrubbed of it before they can reach an answer or a log.
    """
    hermes = _hermes()
    if hermes is None:
        raise Refusal("vault_unavailable", "This Hermes version has no password managers.", 501)
    name = str(name or "")
    backend = next(
        (b for b in hermes["enabled_backends"]() if b.name == name and b.needs_unlock), None
    )
    if backend is None:
        raise Refusal(NOT_ENABLED, f"{name or 'That'} is not a password manager turned on for this bot.")
    secret = password if isinstance(password, str) else ""
    if not secret:
        raise Refusal(PASSWORD_REQUIRED, "Type the master password to unlock it.")
    try:
        backend.unlock(secret)
    except Exception as error:
        # The CLI's own words (wrong password, not logged in) are what the user can act on.
        raise Refusal(UNLOCK_FAILED, _scrubbed(str(error), secret)[:300] or "The unlock failed.") from None
    finally:
        del secret
    return {"name": backend.name, "display_name": backend.display_name, "unlocked": True}


def lock(name: Any = None) -> None:
    """Forgets this profile's session for one manager, or for every one when no name is given."""
    hermes = _hermes()
    if hermes is None:
        raise Refusal("vault_unavailable", "This Hermes version has no password managers.", 501)
    hermes["lock"](str(name) if name else None)


def content(_session: Any = None) -> str:
    return TEXT


def register_section(ctx: Any) -> bool:
    """Tells a new session where a locked manager is unlocked, on a host that can unlock one here.

    The tool's own words point at the Desktop app, which a Gots user may not have; without the
    section the agent relays that and the user is left with no way in.
    """
    if not available():
        return False
    register = getattr(ctx, "register_system_prompt_section", None)
    if not callable(register):
        return False
    try:
        register(SECTION, content, position="after_memory")
    except Exception:
        logger.warning("gots: couldn't tell the model where a password manager is unlocked", exc_info=True)
        return False
    return True
