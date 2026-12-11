"""Links a Hermes profile to a Gots account, so it shows up in the app as a bot by itself.

``hermes gots link <code> --site <app URL>`` claims a link code the app minted, which gives this
profile a host token. The profile's bot record (name, URL, API key) is sealed to the account's inbox
key before it leaves (ECIES on P-256, the same scheme as ``openFromInbox`` in the app's ``vault.ts``),
so the registry passes it along without being able to read it. The gateway then re-publishes the
record when it changes and checks in every 10 minutes (``run``). Everything is best effort: a
registry that can't be reached only means the app's copy is a little stale.

State lives in ``$HERMES_HOME/plugin-data/gots/link.json`` (0600), per profile.
"""

from __future__ import annotations

import asyncio
import base64
import hashlib
import json
import logging
import os
import re
import socket
import urllib.error
import urllib.parse
import urllib.request
from pathlib import Path
from typing import Any, Dict, List, Optional, Tuple

from . import migrate, store, ticker

logger = logging.getLogger(__name__)

HEARTBEAT_SECONDS = 600
TIMEOUT_SECONDS = 15
CROCKFORD = "0123456789ABCDEFGHJKMNPQRSTVWXYZ"
CODE = re.compile(r"^MK_([0-9A-Z]{8})-([0-9A-Z]{16})-([0-9A-Z]{13})$")
INFO = b"gots-inbox-v1"
DEFAULT_PORT = 8642
# What a second profile home needs to be the same host's bot: the account's own record, and the
# token it publishes and checks in with. A link that is copied must not carry `published`, `botId`
# or `url`, which are the profile's own.
HOST_KEYS = ("token", "site", "userId", "hostId", "inbox", "origins")
LINK_SYNC_FEATURE = "link_sync"

# `wake` pokes the loop, so Sync now runs the next pass at once (ADR 0248).
_ticker = ticker.Ticker("link")
_running = False


class LinkError(Exception):
    def __init__(self, message: str, status: int | None = None):
        super().__init__(message)
        self.status = status


# Codes and keys


def to_base32(data: bytes, length: int | None = None) -> str:
    """Crockford base32, most significant bit first, like ``toBase32`` in the app."""
    length = length if length is not None else -(-len(data) * 8 // 5)
    bits = value = 0
    out = ""
    for byte in data:
        value = ((value << 8) | byte) & 0xFFFF
        bits += 8
        while bits >= 5 and len(out) < length:
            out += CROCKFORD[(value >> (bits - 5)) & 31]
            bits -= 5
    if bits > 0 and len(out) < length:
        out += CROCKFORD[(value << (5 - bits)) & 31]
    return out


def parse_code(code: str) -> Tuple[str, str, str]:
    """``(code_id, secret, fingerprint)`` from a link code, however it was copied."""
    normalized = code.strip().upper().replace("O", "0").replace("I", "1").replace("L", "1")
    match = CODE.match(normalized)
    if not match:
        raise LinkError("That isn't a Gots link code. Copy the command from the app again.")
    return match.group(1), match.group(2), match.group(3)


def fingerprint(public_key: str) -> bytes:
    return hashlib.sha256(base64.b64decode(public_key)).digest()[:8]


def seal(public_key: str, value: Any, aad: str) -> Dict[str, Any]:
    """Seals ``value`` so only the holder of the inbox's private key can open it."""
    from cryptography.hazmat.primitives import hashes, serialization
    from cryptography.hazmat.primitives.asymmetric import ec
    from cryptography.hazmat.primitives.ciphers.aead import AESGCM
    from cryptography.hazmat.primitives.kdf.hkdf import HKDF

    recipient = serialization.load_der_public_key(base64.b64decode(public_key))
    if not isinstance(recipient, ec.EllipticCurvePublicKey) or recipient.curve.name != "secp256r1":
        raise LinkError("The account's inbox key isn't a P-256 key.")
    ephemeral = ec.generate_private_key(ec.SECP256R1())
    shared = ephemeral.exchange(ec.ECDH(), recipient)
    epk = ephemeral.public_key().public_bytes(
        serialization.Encoding.X962, serialization.PublicFormat.UncompressedPoint
    )
    key = HKDF(algorithm=hashes.SHA256(), length=32, salt=epk, info=INFO).derive(shared)
    iv = os.urandom(12)
    plain = json.dumps(value, separators=(",", ":")).encode()
    ct = AESGCM(key).encrypt(iv, plain, aad.encode())
    b64 = lambda raw: base64.b64encode(raw).decode()  # noqa: E731
    return {"v": 1, "epk": b64(epk), "iv": b64(iv), "ct": b64(ct)}


# The registry


def call(
    site: str,
    method: str,
    route: str,
    *,
    token: str | None = None,
    body: Any = None,
    bot_id: str | None = None,
    function: str = "registry",
) -> Any:
    query = f"route={route}" + (f"&id={bot_id}" if bot_id else "")
    request = urllib.request.Request(
        f"{site.rstrip('/')}/.netlify/functions/{function}?{query}",
        method=method,
        data=None if body is None else json.dumps(body).encode(),
        headers={
            "Content-Type": "application/json",
            "User-Agent": "gots-plugin",
            **({"Authorization": f"Bearer {token}"} if token else {}),
        },
    )
    try:
        with urllib.request.urlopen(request, timeout=TIMEOUT_SECONDS) as response:
            raw = response.read()
    except urllib.error.HTTPError as error:
        try:
            message = json.loads(error.read() or b"{}").get("error")
        except ValueError:
            message = None
        raise LinkError(message or f"Gots answered {error.code}", error.code) from None
    except (urllib.error.URLError, OSError) as error:
        raise LinkError(f"Couldn't reach Gots at {site}: {error}") from None
    return json.loads(raw) if raw else None


# State and the profile


def state_path(home: Path) -> Path:
    return store.data_dir(home) / "link.json"


def load_state(home: Path) -> Dict[str, Any]:
    try:
        value = json.loads(state_path(home).read_text(encoding="utf-8"))
    except (OSError, ValueError):
        return {}
    return value if isinstance(value, dict) else {}


def save_state(home: Path, state: Dict[str, Any]) -> None:
    path = state_path(home)
    path.parent.mkdir(parents=True, exist_ok=True)
    temp = path.with_suffix(".tmp")
    # The host token is a credential: owner-only from the first byte.
    fd = os.open(temp, os.O_WRONLY | os.O_CREAT | os.O_TRUNC, 0o600)
    with os.fdopen(fd, "w", encoding="utf-8") as handle:
        json.dump(state, handle, indent=2)
    os.replace(temp, path)


def profile_name(home: Path) -> str:
    return home.name if home.parent.name == "profiles" else "default"


def root_home(home: Path) -> Path:
    return home.parent.parent if home.parent.name == "profiles" else home


def read_env(home: Path) -> Dict[str, str]:
    """The profile's ``.env``, read directly so it works for any home, not just the active one."""
    values: Dict[str, str] = {}
    try:
        lines = (home / ".env").read_text(encoding="utf-8").splitlines()
    except OSError:
        return values
    for line in lines:
        line = line.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        key, _, value = line.removeprefix("export ").partition("=")
        value = value.strip()
        if len(value) >= 2 and value[0] == value[-1] and value[0] in "'\"":
            value = value[1:-1]
        values[key.strip()] = value
    return values


def env_value(home: Path, key: str, *, process: bool = False) -> str:
    value = read_env(home).get(key, "")
    if not value and process:
        value = os.environ.get(key, "")
    return value


def authorization(home: Path) -> Optional[str]:
    """The key this home's own runs are posted with, or None to let ``outbox`` resolve its own.

    Read from the home's own ``.env``, the same read ``record`` publishes a bot's key from, rather
    than through Hermes's credential helper: the plugin posts runs from the gateway's loop — a wake
    or an AFK run — where no request's profile scope is set, so the helper would answer the launch
    profile's key for every home a multiplexed process serves.
    """
    key = env_value(home, "API_SERVER_KEY")
    return f"Bearer {key}" if key else None


def bot_id(state: Dict[str, Any], profile: str) -> str:
    return hashlib.sha256(f"{state['hostId']}:{profile}".encode()).hexdigest()[:16]


def display_name_of(home: Path) -> str:
    """Presentation name from Hermes's profile metadata, or empty when unset or unreadable."""
    try:
        from hermes_cli.profiles import read_profile_meta  # type: ignore[import-not-found]
    except ImportError:
        return ""
    try:
        meta = read_profile_meta(home)
        if isinstance(meta, dict):
            return str(meta.get("display_name") or "").strip()
    except Exception:
        logger.debug("gots: couldn't read profile display_name for %s", home, exc_info=True)
    return ""


def record(home: Path, state: Dict[str, Any], *, process_env: bool) -> Dict[str, Any] | None:
    """What the app needs to talk to this profile, or None when it has no URL or key yet."""
    from . import VERSION

    profile = profile_name(home)
    api_key = env_value(home, "API_SERVER_KEY", process=process_env)
    url = state.get("url")
    if not api_key or not url:
        return None
    display = display_name_of(home)
    return {
        "name": display or ("Hermes" if profile == "default" else profile),
        "profile": profile,
        "baseUrl": url,
        "apiKey": api_key,
        "pluginVersion": VERSION,
    }


def digest(value: Any, key_id: str) -> str:
    return hashlib.sha256(json.dumps([value, key_id], sort_keys=True).encode()).hexdigest()


def publish(
    home: Path,
    state: Dict[str, Any],
    *,
    process_env: bool,
    force: bool = False,
    adopts: Optional[str] = None,
) -> bool:
    """Seals and uploads the bot record when it changed since the last upload. True when sent."""
    value = record(home, state, process_env=process_env)
    if value is None:
        return False
    inbox = state["inbox"]
    current = digest(value, inbox["keyId"])
    if not force and state.get("published") == current:
        return False
    bot = bot_id(state, value["profile"])
    adopted = str(adopts or state.get("adopts") or "").strip()
    if adopted == bot:
        adopted = ""
    sealed = seal(inbox["publicKey"], value, f"gots:{state['userId']}:bot:{bot}")
    payload: Dict[str, Any] = {"keyId": inbox["keyId"], "sealed": sealed}
    if adopted:
        payload["adopts"] = adopted
    call(
        state["site"],
        "PUT",
        "bots",
        token=state["token"],
        bot_id=bot,
        body=payload,
    )
    state["published"] = current
    state["botId"] = bot
    if adopted:
        state["adopts"] = adopted
    save_state(home, state)
    return True


def unpublish_bot(state: Dict[str, Any]) -> bool:
    """Deletes one bot record from the registry without revoking its host. Best effort."""
    if not live(state):
        return False
    bot = str(state.get("botId") or "").strip()
    site = str(state.get("site") or "").strip()
    if not bot or not site:
        return False
    try:
        call(site, "DELETE", "bots", token=state["token"], bot_id=bot)
        return True
    except LinkError as error:
        if error.status == 404:
            return True
        logger.debug("gots: couldn't unpublish bot %s: %s", bot, error)
        return False


def check_in(home: Path, *, process_env: bool) -> Optional[str]:
    """One heartbeat for a linked profile: re-seal after an inbox change, re-publish what changed or
    went missing. Returns a short status, or None when the profile isn't linked."""
    state = load_state(home)
    if not state.get("token") or state.get("revoked"):
        return None
    try:
        profile = profile_name(home)
        previous_bot_id = state.get("botId")
        previous_state = dict(state)
        url = str(state.get("url") or "")
        adopts: Optional[str] = None
        if profile != "default" and url:
            base, url_profile = split_profile_url(url)
            if url_profile and url_profile != profile:
                state["url"] = address_for(home, base)
                state.pop("published", None)
                adopts = str(state.get("adopts") or previous_bot_id or "").strip() or None
        publish(home, state, process_env=process_env, adopts=adopts)
        bot = state.get("botId")
        if not bot:
            return "no URL or API key yet"
        if previous_bot_id and previous_bot_id != bot:
            unpublish_bot(previous_state)
        from . import VERSION

        answer = call(
            state["site"],
            "POST",
            "seen",
            token=state["token"],
            body={"bots": [bot], "pluginVersion": VERSION},
        )
        key_id = answer.get("keyId")
        if key_id and key_id != state["inbox"]["keyId"]:
            # The account reset its vault; its devices can only open records sealed to the new key.
            fresh = call(state["site"], "GET", "inbox", token=state["token"])
            state["inbox"] = fresh["inbox"]
            save_state(home, state)
            publish(home, state, process_env=process_env, force=True)
        elif (answer.get("bots") or {}).get(bot) is None:
            publish(home, state, process_env=process_env, force=True)
        from . import community

        before = state.get("community")
        community.sync(home, state, call)
        if state.get("community") != before:
            save_state(home, state)
        return "linked"
    except LinkError as error:
        if error.status == 401:
            # Removed from the account in the app: stop until linked again.
            state["revoked"] = True
            save_state(home, state)
            return "removed in Gots"
        logger.debug("gots: check-in failed for %s: %s", home, error)
        return str(error)


def served_homes(adapter: Any = None, *, multiplex: Optional[bool] = None) -> List[Path]:
    """The profile homes this host serves: the process's own, and the multiplexer's answer.

    A gateway passes its own adapter and no ``multiplex``, so its live config decides. A caller with
    no gateway to ask — the link, which runs in one profile's own process — says ``multiplex=True``
    for itself, rather than leaving the intent to a missing argument.
    """
    from hermes_constants import get_hermes_home

    homes = [Path(get_hermes_home())]
    config = getattr(getattr(adapter, "gateway_runner", None), "config", None)
    if multiplex is None:
        multiplex = bool(getattr(config, "multiplex_profiles", False))
    if multiplex:
        try:
            from hermes_cli.profiles import profiles_to_serve

            homes += [Path(home) for _, home in profiles_to_serve(multiplex=True)]
        except Exception:
            logger.debug("gots: couldn't list served profiles", exc_info=True)
    seen: set[Path] = set()
    return [home for home in homes if not (home.resolve() in seen or seen.add(home.resolve()))]


def profile_homes(home: Path) -> List[Path]:
    """Every profile home this host keeps on disk: this one, and the profiles beside it.

    Read where forgetting a link is harmless for a profile the gateway does not serve — an unlink.
    What a host *serves* is Hermes's answer (``served_homes``), never this listing.
    """
    root = root_home(home)
    homes = [home]
    try:
        for path in sorted((root / "profiles").iterdir()):
            if path.is_dir() and (path / "config.yaml").exists():
                if path.resolve() != home.resolve():
                    homes.append(path)
    except OSError:
        pass
    return homes


def linked_homes(home: Path) -> List[Path]:
    """Every profile home a link could be held in: what the host serves, and what it keeps on disk.

    The link walks the multiplexer's list, which a home outside ``root/profiles`` may not appear in.
    Forgetting a link is harmless for a profile that is not served, so the two lists are taken
    together rather than leaving a dead token behind.
    """
    homes = profile_homes(home)
    try:
        homes += served_homes(multiplex=multiplexes(home))
    except Exception:
        logger.debug("gots: couldn't list this host's profiles", exc_info=True)
    seen: set[Path] = set()
    return [path for path in homes if not (path.resolve() in seen or seen.add(path.resolve()))]


def address_for(home: Path, base: str) -> str:
    """Where one profile home is reached, from the host's own address."""
    profile = profile_name(home)
    return base if profile == "default" else f"{base.rstrip('/')}/p/{profile}"


def split_profile_url(url: str) -> tuple[str, Optional[str]]:
    """Splits a trailing ``/p/<profile>`` segment from a profile URL, returning ``(base, profile)``."""
    trimmed = url.rstrip("/")
    match = re.match(r"^(.*)/p/([^/?#]+)$", trimmed)
    if not match:
        return trimmed, None
    return match.group(1), match.group(2)


def host_base(home: Path, url: str) -> str:
    """The host's own address, from the address one of its profiles was given.

    Empty when there is none to spread from: a named profile whose address is not the main gateway's
    ``/p/<name>`` stands on a server of its own, and no sibling is reached through it.
    """
    profile = profile_name(home)
    if profile == "default":
        return url
    base, slug = split_profile_url(url)
    return base if slug == profile else ""


def live(state: Dict[str, Any]) -> bool:
    """Whether a state holds a token this host has not been told is dead.

    The local half of ``is_linked`` and nothing more: that one asks the registry, which is a round
    trip per profile and not something a check-in pass or an adoption may spend.
    """
    return bool(state.get("token")) and not state.get("revoked")


def adopt(home: Path, state: Dict[str, Any], base: str, *, process_env: bool) -> bool:
    """Links one more profile home to the host's own account. True when it was linked.

    A profile holding a live token is left alone: it is linked to this host, or to another account,
    and which one is the user's to change. A profile the user unlinked stays unlinked, whatever its
    siblings did — a link the user took away is not another profile's to give back. A revoked token
    is no link, but it is linked again only into the account it was revoked from, never carried into
    a different one. The token is the host's, so the record it seals is a bot of the same account,
    at the profile's own address.
    """
    held = load_state(home)
    if live(held) or held.get("unlinked"):
        return False
    if held.get("revoked") and str(held.get("site") or "") != str(state.get("site") or ""):
        return False
    fresh = {key: state[key] for key in HOST_KEYS if key in state}
    fresh["url"] = address_for(home, base)
    apply_env(
        home,
        env_changes(home, fresh["url"], state.get("origins") or [], process_env=process_env),
    )
    # `publish` is what saves the state, so a profile with no key or no address to publish keeps no
    # token: it is not linked, and the next pass tries it again rather than leaving a bot the app
    # never saw standing as if it had.
    if not publish(home, fresh, process_env=process_env, force=True):
        return False
    enable_platform(home)
    return True


def holder(homes: List[Path]) -> Optional[Path]:
    """The home holding this host's link: a token the account still honours."""
    for home in homes:
        if live(load_state(home)):
            return home
    return None


def multiplexes(home: Path) -> bool:
    """Whether this host's gateway serves more than one profile, as its own config says.

    Absent means yes: a Hermes new enough to multiplex does so unless a profile is standalone. A
    config this cannot read answers yes too, so a host that keeps its config somewhere unusual still
    brings its profiles across rather than silently linking one.
    """
    try:
        from gateway.run import _load_gateway_config

        config = _load_gateway_config(config_path=root_home(home) / "config.yaml") or {}
        gateway = config.get("gateway") or {}
        return gateway.get("multiplex_profiles") is not False
    except Exception:
        logger.debug("gots: couldn't read whether %s multiplexes", home, exc_info=True)
        return True


def link_host(
    home: Path,
    state: Dict[str, Any],
    *,
    url: str,
    homes: Optional[List[Path]] = None,
    launch: Optional[Path] = None,
) -> List[Path]:
    """Links every other profile home the host serves, from the one that claimed the code.

    Answers the homes it linked, and only those: the caller already holds the one it ran in. A
    sibling is never read through the process environment — that is the launch profile's key, and
    handing it to another home is the cross-profile leak the plugin exists to avoid. The one
    exception is the profile the process runs as (``launch``), whose environment does hold its key.
    """
    adopted: List[Path] = []
    base = host_base(home, url)
    if not base:
        # A profile reached at an address of its own: nothing of this host stands behind it.
        return adopted
    if homes is None:
        try:
            homes = served_homes(multiplex=multiplexes(home))
        except Exception:
            logger.debug("gots: couldn't list this host's profiles", exc_info=True)
            homes = []
    for other in homes:
        if other.resolve() == home.resolve():
            continue
        try:
            own = launch is not None and other.resolve() == launch.resolve()
            if adopt(other, state, base, process_env=own):
                adopted.append(other)
        except Exception:
            # One profile the registry refused leaves the rest of the host linked, and is tried again
            # by the check-in loop.
            logger.debug("gots: couldn't link %s", other, exc_info=True)
    return adopted


async def run(adapter: Any) -> None:
    """The gateway's check-in loop: at start, then every 10 minutes, or sooner when `wake` asks.

    The host is linked once, by whichever profile claimed the code, so the profile holding its token
    is the one the others follow: a profile with no token of its own is adopted here, which is how a
    profile added to the host later arrives in the app with no second ``hermes gots link``.
    """
    global _running
    _running = True
    try:
        await _ticker.run(HEARTBEAT_SECONDS, lambda: _pass(adapter), before=lambda: _pass(adapter))
    finally:
        _running = False


async def _pass(adapter: Any) -> None:
    """One pass of the loop: adopt, publish and check in every profile the host serves."""
    homes = served_homes(adapter)
    first = homes[0] if homes else None
    linked = holder(homes)
    adopted: List[Path] = []
    if linked:
        linked_state = load_state(linked)
        if linked_state.get("url"):
            adopted = await asyncio.to_thread(
                link_host,
                linked,
                linked_state,
                url=linked_state["url"],
                homes=homes,
                launch=first,
            )
    taken = {path.resolve() for path in adopted}
    for home in homes:
        try:
            if home.resolve() in taken:
                continue
            # Only the process's own profile may fall back to the process environment.
            await asyncio.to_thread(check_in, home, process_env=home == first)
        except Exception:
            logger.debug("gots: check-in crashed for %s", home, exc_info=True)


def wake() -> bool:
    """Runs the check-in loop's next pass now, on the gateway's own loop, so it finishes whether or not
    the app that asked stays open. Answers whether a loop was there to wake."""
    if not _running:
        return False
    _ticker.wake()
    return True


# The CLI


def _ask(question: str, default: str, assume: bool) -> str:
    if assume:
        return default
    try:
        answer = input(f"{question} [{default}]: ").strip()
    except EOFError:
        return default
    return answer or default


def _confirm(question: str, assume: bool) -> bool:
    if assume:
        return True
    try:
        return input(f"{question} [Y/n]: ").strip().lower() in ("", "y", "yes")
    except EOFError:
        return False


def default_url(home: Path, state: Dict[str, Any]) -> str:
    """Saved URL, else the dashboard's public URL (Hermes has none for the API server), else the
    host and port. A profile served by the main gateway sits under ``/p/<name>`` of its URL."""
    if state.get("url"):
        return state["url"]
    profile = profile_name(home)
    root = root_home(home)
    if profile != "default":
        main = load_state(root).get("url") or ""
        if main:
            return address_for(home, main)
    public = ""
    try:
        from hermes_cli.dashboard_auth.prefix import resolve_public_url

        public = resolve_public_url()
    except Exception:
        public = env_value(home, "HERMES_DASHBOARD_PUBLIC_URL", process=True)
    if public:
        return public.rstrip("/")
    port = env_value(home, "API_SERVER_PORT", process=True) or str(DEFAULT_PORT)
    return f"http://{socket.gethostname()}:{port}"


def set_env(home: Path, key: str, value: str) -> None:
    """Writes one line into a profile's ``.env``, replacing what the file held for that key.

    The writer linking uses for the lines Gots needs to reach a profile, and the one the platform
    adapter uses for its home channel (`platform_gots.name_channel`).
    """
    try:
        from hermes_cli.config import get_env_path, save_env_value

        if Path(get_env_path()).resolve() == (home / ".env").resolve():
            save_env_value(key, value)
            return
    except Exception:
        pass
    path = home / ".env"
    lines = path.read_text(encoding="utf-8").splitlines() if path.exists() else []
    pattern = re.compile(rf"^\s*(export\s+)?{re.escape(key)}=")
    lines = [line for line in lines if not pattern.match(line)] + [f"{key}={value}"]
    path.write_text("\n".join(lines) + "\n", encoding="utf-8")


def env_changes(
    home: Path, url: str, origins: List[str], *, process_env: bool = True
) -> Dict[str, str]:
    """Lines the profile's ``.env`` still needs for Gots to reach it at ``url``.

    ``process_env`` is the caller's word that this home is the process's own profile, whose key may
    stand in the environment rather than in its ``.env``. A profile the host merely serves is never
    that one: its key is minted here, since the launch profile's key would reach nothing there.
    """
    env = read_env(home)
    changes: Dict[str, str] = {}
    held = env.get("API_SERVER_KEY") or (os.environ.get("API_SERVER_KEY") if process_env else "")
    if not held:
        changes["API_SERVER_KEY"] = os.urandom(32).hex()
    # A profile behind the main gateway's /p/<name> rides that gateway's server and CORS.
    if f"/p/{profile_name(home)}" in url:
        return changes
    if env.get("API_SERVER_ENABLED", "").lower() not in ("true", "1", "yes"):
        changes["API_SERVER_ENABLED"] = "true"
    current = [o.strip() for o in env.get("API_SERVER_CORS_ORIGINS", "").split(",") if o.strip()]
    if "*" not in current:
        missing = [origin for origin in origins if origin not in current]
        if missing:
            changes["API_SERVER_CORS_ORIGINS"] = ",".join(current + missing)
    return changes


def is_linked(state: Dict[str, Any], site: str = "") -> bool:
    """Linked, and the registry still knows this host's token. Linked to another site than `site`
    is not linked here: a state copied over by `migrate` names the site it was claimed at, and
    answering for that one would skip the claim the new site is waiting on."""
    if not state.get("token") or state.get("revoked"):
        return False
    if site and str(state.get("site") or "").rstrip("/") != site:
        return False
    try:
        call(state["site"], "GET", "inbox", token=state["token"])
    except LinkError as error:
        if error.status != 401:
            raise
        return False
    return True


def claim(home: Path, state: Dict[str, Any], code: str, site: str) -> Dict[str, Any]:
    """Claims a link code, checks the account's key against it and saves the host token."""
    code_id, secret, expected = parse_code(code)
    answer = call(site, "POST", "claim", body={"codeId": code_id, "secret": secret})
    inbox = answer["inbox"]
    # The code came from the app, not the registry: a registry that swapped in its own key would
    # get every API key sealed to it.
    if to_base32(fingerprint(inbox["publicKey"]), 13) != expected:
        try:
            call(site, "DELETE", "host", token=answer["token"])
        except LinkError:
            pass
        raise LinkError(
            "The account's key doesn't match the link code, so nothing was sent. "
            "Copy a new command from the app."
        )
    state = {
        "site": site,
        "userId": answer["userId"],
        "hostId": answer["hostId"],
        "token": answer["token"],
        "inbox": inbox,
        "origins": answer.get("origins") or [],
        **({"url": state["url"]} if state.get("url") else {}),
    }
    save_state(home, state)
    return state


def set_url(home: Path, state: Dict[str, Any], url: str) -> str:
    url = url.strip().rstrip("/")
    if not re.match(r"^https?://[^\s/]+", url):
        raise LinkError(f"{url} isn't an http(s) URL.")
    state["url"] = url
    save_state(home, state)
    return url


def apply_env(home: Path, changes: Dict[str, str]) -> None:
    for key, value in changes.items():
        set_env(home, key, value)


# Where a profile turns Gots on as a delivery platform (ADR 0081). Hermes reads it at startup, so a
# write only takes effect after a restart — which is why the link step says so.
PLATFORM_KEY = "platforms.gots.enabled"


def enable_platform(home: Path) -> bool:
    """Turns the Gots platform on in the profile's ``config.yaml``; True when the file changed.

    Without it a routine's delivery fails with Hermes's own "platform 'gots' not configured/enabled"
    rather than arriving in a chat, so linking a bot is when it is turned on. The key is written
    alone, so the rest of the file and its comments stay as the user wrote them; a profile that
    already has it on is left alone and needs no restart for this.
    """
    path = home / "config.yaml"
    try:
        from utils import atomic_roundtrip_yaml_update
    except Exception:
        return False
    held: Dict[str, Any] = {}
    try:
        from gateway.run import _load_gateway_config

        config = _load_gateway_config(config_path=path) or {}
        section = (config.get("platforms") or {}).get("gots")
        held = section if isinstance(section, dict) else {}
    except Exception:
        logger.debug("gots: couldn't read %s", path, exc_info=True)
    if held.get("enabled") is True:
        return False
    try:
        atomic_roundtrip_yaml_update(path, PLATFORM_KEY, True)
        return True
    except Exception:
        logger.warning("gots: couldn't turn the Gots platform on in %s", path, exc_info=True)
        return False


def base_address(value: Any, *, exact: bool = False) -> Optional[str]:
    """A configured address as the place it names: ``scheme://host`` and any path under it.

    Both a bot's Gots site and the ntfy server its pushes are published to are addresses something
    is reached at, so both are read here rather than by a copy each. Only an http or https address
    with a host is one: a bare word, another scheme, a value that isn't a string and a port that
    isn't a number are all no address at all, and answer None rather than raising, so each caller
    refuses in its own words.

    A query and a fragment are dropped, since neither names a place; a user in the address stays,
    since it rides the netloc the place is reached at. ``exact`` refuses all three instead, for a
    caller whose address is the whole of what it means: the site an app was opened at may arrive
    carrying a query, while a server published to may not. The path keeps no trailing slash either
    way.
    """
    if not isinstance(value, str):
        return None
    parts = urllib.parse.urlsplit(value.strip())
    try:
        parts.port
    except ValueError:
        return None
    if parts.scheme not in ("http", "https") or not parts.hostname:
        return None
    if exact and (parts.username or parts.password or parts.query or parts.fragment):
        return None
    return f"{parts.scheme}://{parts.netloc}{parts.path.rstrip('/')}"


def http_warning(url: str) -> Optional[str]:
    if url.startswith("http://") and not re.match(r"^http://(localhost|127\.|\[::1\])", url):
        return "A browser on https won't call an http:// URL. Use https (Tailscale, a tunnel or a proxy)."
    return None


def cmd_link(args: Any) -> int:
    from hermes_constants import get_hermes_home

    home = Path(get_hermes_home())
    state = load_state(home)
    site = (args.site or state.get("site") or "").rstrip("/")
    if not site:
        print("Add --site with the address you open Gots at, as the app's command does.")
        return 2
    assume = bool(args.yes)

    try:
        if is_linked(state, site):
            print("This profile is already linked. To link it to another account, run "
                  "`hermes gots unlink` first.")
        else:
            if not args.code:
                print("Paste the link code from Gots: hermes gots link <code> --site <url>")
                return 2
            state = claim(home, state, args.code, site)

        url = set_url(home, state, args.url or _ask(
            "The URL your phone reaches this profile's API server at", default_url(home, state), assume
        ))

        changes = env_changes(home, url, state.get("origins") or [])
        restart = False
        if changes:
            print(f"Gots needs these lines in {home / '.env'}:")
            for key, value in changes.items():
                print(f"  {key}={shown_env(key, value)}")
            if _confirm("Add them?", assume):
                apply_env(home, changes)
                restart = True
            else:
                print("Skipped. The app can't reach this profile until they're set.")

        if publish(home, state, process_env=True, force=True):
            # Checks in at once, so the app shows it online without waiting for the gateway.
            check_in(home, process_env=True)
            # The host is linked once, so every profile it serves arrives with it (ADR 0246).
            adopted = link_host(home, state, url=state.get("url") or url)
            print(f"Linked {record(home, state, process_env=True)['name']}. It shows up in Gots now.")
            if adopted:
                others = ", ".join(profile_name(path) for path in adopted)
                print(f"This host serves {others} too, so they arrive as bots of their own.")
                # The keys written into their .env are read when a gateway starts.
                restart = True
        else:
            print("Linked, but this profile has no API_SERVER_KEY yet, so the app can't use it.")
        # Gots is a delivery platform now, so a routine made in a chat can answer there (ADR 0081).
        if enable_platform(home):
            restart = True
            print("Turned Gots on as a delivery platform, so a routine's answer can arrive in a chat.")
        if restart:
            print("Restart the gateway to apply the changes: hermes gateway restart")
        warning = http_warning(url)
        if warning:
            print(f"Note: {warning}")
        return 0
    except LinkError as error:
        print(str(error))
        return 1


def shown_env(key: str, value: str) -> str:
    return value if key != "API_SERVER_KEY" else value[:6] + "…"


def unlink(home: Path, homes: Optional[List[Path]] = None) -> Optional[str]:
    """Drops the link, here and at the registry. Returns a problem worth showing, if any.

    Every profile home this host linked forgets it, and keeps a mark saying so: a sibling is still
    linked to this account, so the check-in loop would otherwise hand the link back and seal this
    profile's key into it again.
    """
    state = load_state(home)
    problem = None
    try:
        call(state["site"], "DELETE", "host", token=state["token"])
    except LinkError as error:
        if error.status != 401:
            problem = f"{error} The link is forgotten here anyway; remove the bot in Gots too."
    # The next link to another account reuses the site and the address as its defaults.
    for other in homes if homes is not None else linked_homes(home):
        held = load_state(other)
        same = held.get("token") == state.get("token") or (
            held.get("hostId") and held.get("hostId") == state.get("hostId")
        )
        if held.get("token") and same:
            kept = {key: held[key] for key in ("site", "url") if held.get(key)}
            save_state(other, {**kept, "unlinked": True})
    return problem


def cmd_unlink(args: Any) -> int:
    from hermes_constants import get_hermes_home

    home = Path(get_hermes_home())
    if not load_state(home).get("token"):
        print("This profile isn't linked.")
        return 0
    problem = unlink(home)
    if problem:
        print(problem)
    print("Unlinked. The bot is gone from Gots.")
    return 0


def cmd_status(args: Any) -> int:
    from hermes_constants import get_hermes_home

    home = Path(get_hermes_home())
    state = load_state(home)
    if not state.get("token"):
        print("Not linked. Copy the command from Gots's Link your bots screen.")
        return 1
    if state.get("revoked"):
        print("Removed in Gots. Link again with a new code.")
        return 1
    print(f"Profile {profile_name(home)} is linked to {state['site']}")
    print(f"URL: {state.get('url') or 'not set'}")
    result = check_in(home, process_env=True)
    print(f"Check-in: {result}")
    return 0 if result == "linked" else 1


def setup_cli(parser: Any) -> None:
    commands = parser.add_subparsers(dest="gots_command")
    link = commands.add_parser("link", help="Link this profile to your Gots account")
    link.add_argument("code", nargs="?", help="The link code from the app")
    link.add_argument("--site", help="The address you open Gots at")
    link.add_argument("--url", help="The URL the app reaches this profile's API server at")
    link.add_argument("--yes", "-y", action="store_true", help="Accept the defaults")
    link.set_defaults(func=cmd_link)
    unlink = commands.add_parser("unlink", help="Remove this profile from your Gots account")
    unlink.set_defaults(func=cmd_unlink)
    status = commands.add_parser("status", help="Show whether this profile is linked")
    status.set_defaults(func=cmd_status)
    migrate.setup_cli(commands)
    parser.set_defaults(func=lambda args: (parser.print_help(), 2)[1])
