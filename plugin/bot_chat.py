"""A Bot Chat's turn, published onto the run the app follows.

A bot's Main is its host's Bot Chat (ADR 0160): a local session the gateway's session authority
owns, so a ``POST /v1/runs`` bound to it is **delivered** to that session's FIFO instead of run on
the request (``gateway/platforms/api_server_bot_chat.py``). The run keeps its id, its stop route and
its receipt, and the API server drives it from that receipt alone
(``api_server_runs._execute_run_via_live_owner``): no deltas, no tool frames, and — the part a reader
cannot work around — no ``approval.request`` and no ``clarify.request``. A Main therefore never shows
what its turn waits on, and its prompts are answerable from the Desktop and the TUI only.

The owner runs that turn in this same process, so this module reads it where it lives: the live
session's pending controls for its prompts, and its event stream for the writing and the calls. What
it reads, it publishes onto the run the app is following, in the shapes the app already reads from
any other run (``app/src/lib/hermes.ts``), so nothing in the app changes.

Answers come back through the routes the app already posts to. An approval is settled by Hermes's own
``POST /v1/runs/{id}/approval``: that route resolves the key ``_run_approval_sessions`` holds for the
run, and a delivered turn's key is the Bot Chat's own (``run_turn_runner`` registers the approval
queue under ``ctx.session_key``), so this module points the run at it. A question is answered by the
plugin's own clarify route (``answer``), which Hermes's run route cannot serve for a turn it never
ran.
"""

from __future__ import annotations

import asyncio
import logging
import threading
import time
import uuid
from typing import Any, Dict, List, Optional, Tuple

logger = logging.getLogger(__name__)

# How often the sweep looks for a delivered run it does not project yet, and for a prompt that
# opened or closed since its last look. A prompt's own hook wakes it sooner where the host has one
# (``on_session_prompt``), so this is the floor a host without it still lands on.
TICK_SECONDS = 1.0

# The states a delivered run is still under way in. Anything else ends its projection.
LIVE = frozenset({"queued", "running", "waiting_for_approval", "stopping"})
ENDED = frozenset({"completed", "failed", "cancelled", "interrupted", "stopped"})

# How many prompts one run remembers, so a prompt id is published once and a settled one is
# announced once. A turn holds one prompt at a time in practice.
SEEN_MAX = 32

PROMPTS = frozenset({"approval", "clarify"})


class Projection:
    """One delivered run: the live session behind it, and what was published onto it."""

    __slots__ = ("adapter", "run_id", "session_id", "authority", "live", "loop", "seen", "open",
                 "observer", "stopped")

    def __init__(self, adapter: Any, run_id: str, session_id: str, authority: Any, live: Any,
                 loop: Any) -> None:
        self.adapter = adapter
        self.run_id = run_id
        self.session_id = session_id
        self.authority = authority
        self.live = live
        self.loop = loop
        # Prompt ids this run has published, oldest first.
        self.seen: List[str] = []
        # Each prompt still open on the run, by id, as the session's controls read it.
        self.open: Dict[str, Dict[str, Any]] = {}
        self.observer = None
        self.stopped = False

    def adapter_status(self) -> Optional[str]:
        """The run's own status as the host holds it now."""
        status = statuses(self.adapter).get(self.run_id)
        return status.get("status") if isinstance(status, dict) else None


_lock = threading.Lock()
# Every projection this process holds, by run id.
_live: Dict[str, Projection] = {}
# Why a run could not be projected, by run id, so a host this module cannot read is logged once.
_failed: Dict[str, str] = {}

_loop: Optional[asyncio.AbstractEventLoop] = None
_wake: Optional[asyncio.Event] = None


def wake() -> None:
    """Asks the loop to sweep now rather than at its next tick (a prompt's hook calls this)."""
    loop, event = _loop, _wake
    if loop is None or event is None:
        return
    try:
        loop.call_soon_threadsafe(event.set)
    except RuntimeError:
        # The loop has closed; its sweep is gone.
        pass


def on_prompt(**_kwargs: Any) -> None:
    """``on_session_prompt`` / ``on_session_prompt_settled``: a prompt opened or closed, on some
    session's viewers — which may be one of this module's runs."""
    wake()


async def run(adapter: Any) -> None:
    """Sweeps until the process stops: the loop beside the plugin's others (``__init__``)."""
    global _loop, _wake
    _loop = asyncio.get_running_loop()
    _wake = asyncio.Event()
    while True:
        try:
            # On the loop: the session authority is the loop's own, which a worker thread does not
            # see (the same reason `runs/live` reads its prompts here). A sweep touches no store.
            sweep(adapter)
        except Exception:
            logger.debug("gots: the Bot Chat projection's sweep failed", exc_info=True)
        try:
            await asyncio.wait_for(_wake.wait(), timeout=TICK_SECONDS)
        except asyncio.TimeoutError:
            pass
        _wake.clear()


def statuses(adapter: Any) -> Dict[str, Dict[str, Any]]:
    """The adapter's run table, or an empty one on a host that keeps none."""
    found = getattr(adapter, "_run_statuses", None)
    return found if isinstance(found, dict) else {}


def delivered(adapter: Any, run_id: str) -> Optional[Dict[str, Any]]:
    """The run's status where this module projects it, else None.

    Only a run the Bot Chat's owner turns is delivered, and the delivery is what marks it: an
    ordinary API session's turn runs on the request and streams to the app already.
    """
    status = statuses(adapter).get(run_id)
    if not isinstance(status, dict) or not status.get("delivery_id"):
        return None
    return status


def sweep(adapter: Any) -> None:
    """Projects every delivered run in flight, and lets go of the ones that ended."""
    table = statuses(adapter)
    with _lock:
        held = dict(_live)
    for run_id, projection in held.items():
        status = table.get(run_id)
        if not isinstance(status, dict) or status.get("status") in ENDED:
            _release(projection)
            continue
        try:
            _advance(projection)
        except Exception:
            logger.debug("gots: couldn't project run %s", run_id, exc_info=True)
    for run_id in list(table):
        if run_id in held:
            continue
        status = delivered(adapter, run_id)
        if status is None or status.get("status") not in LIVE:
            continue
        try:
            _start(adapter, run_id, status)
        except Exception as error:
            _note_failure(run_id, error)


def _note_failure(run_id: str, error: Exception) -> None:
    """Logs a host this module cannot read once per run, not on every tick."""
    reason = f"{type(error).__name__}: {error}"
    if _failed.get(run_id) == reason:
        return
    _failed[run_id] = reason
    logger.debug("gots: couldn't project the Bot Chat's run %s (%s)", run_id, reason, exc_info=True)


def _start(adapter: Any, run_id: str, status: Dict[str, Any]) -> None:
    """Finds the live session behind a delivered run and begins projecting it."""
    session_id = status.get("session_id")
    if not isinstance(session_id, str) or not session_id:
        return
    found = serving(adapter, session_id)
    if found is None:
        # No live owner in this process (a Desktop holds the chat, or nothing has resumed it yet):
        # that surface serves the prompts, and there is no stream here to read.
        return
    authority, live = found
    loop = getattr(adapter, "_loop", None) or _loop
    if loop is None:
        return
    projection = Projection(adapter, run_id, session_id, authority, live, loop)
    projection.observer = _observer(projection)
    with live.event_stream.lock:
        live.event_stream.observers.add(projection.observer)
    with _lock:
        _live[run_id] = projection
    _advance(projection)


def serving(adapter: Any, session_id: str) -> Optional[Tuple[Any, Any]]:
    """The authority that serves this session and its live entry, or None where none does."""
    try:
        from gateway.session_authorities import authority_for_home
    except ImportError:
        return None
    runner = getattr(adapter, "gateway_runner", None)
    if runner is None:
        return None
    from . import link

    for home in link.served_homes(adapter):
        try:
            authority = authority_for_home(runner, home)
        except Exception:
            continue
        live = getattr(authority, "sessions", {}).get(session_id) if authority is not None else None
        if live is not None:
            return authority, live
    return None


def _observer(projection: Projection):
    """The frame sink this projection puts on its session's stream.

    It runs under the publisher's lock on the publishing thread (``SessionEvents.publish``), so it
    does one thing only: hands the frame to the loop, which publishes what the app reads.

    The turn a run follows is the one the session claims next (``message.start``, stamped with the
    claim's generation), which is why the sink learns its generation from there rather than from a
    clock: the Bot Chat's FIFO runs one turn at a time and the delivered turn is at its head. A
    frame of any other generation — a turn before this one, or one a Desktop started while the app
    waited — is dropped here, before anything is scheduled.
    """
    run_id = projection.run_id
    loop = projection.loop
    generation: List[Optional[int]] = [None]

    def observe(frame: Any) -> None:
        params = frame.get("params") if isinstance(frame, dict) else None
        if not isinstance(params, dict):
            return
        mine = params.get("execution_generation")
        if not isinstance(mine, int):
            return
        if params.get("type") == "message.start":
            if generation[0] is None:
                generation[0] = mine
            return
        published = RELAYED.get(params.get("type") if isinstance(params.get("type"), str) else "")
        if published is None or mine != generation[0]:
            return
        event = published(params.get("payload") or {}, run_id)
        if event is None:
            return
        try:
            loop.call_soon_threadsafe(_put, projection, event)
        except RuntimeError:
            # The loop has closed; nobody is listening.
            pass

    return observe


def _put(projection: Projection, event: Dict[str, Any]) -> None:
    """Puts one run event on the stream the app follows."""
    if projection.stopped:
        return
    streams = getattr(projection.adapter, "_run_streams", None)
    stream = streams.get(projection.run_id) if isinstance(streams, dict) else None
    if stream is None:
        return
    try:
        stream.put_nowait(event)
    except Exception:
        logger.debug("gots: couldn't publish to run %s", projection.run_id, exc_info=True)


def _delta(payload: Dict[str, Any], run_id: str) -> Optional[Dict[str, Any]]:
    text = payload.get("text")
    return _event(run_id, "message.delta", delta=text) if isinstance(text, str) and text else None


def _interim(payload: Dict[str, Any], run_id: str) -> Optional[Dict[str, Any]]:
    text = payload.get("text")
    if not isinstance(text, str) or not text.strip():
        return None
    return _event(run_id, "message.interim", text=text,
                  already_streamed=bool(payload.get("already_streamed")))


def _tool_start(payload: Dict[str, Any], run_id: str) -> Optional[Dict[str, Any]]:
    tool = payload.get("name") or payload.get("tool_name") or "tool"
    preview = payload.get("context")
    return _event(run_id, "tool.started", tool=str(tool),
                  **({"preview": str(preview)} if preview else {}))


def _tool_complete(payload: Dict[str, Any], run_id: str) -> Optional[Dict[str, Any]]:
    tool = payload.get("name") or payload.get("tool_name") or "tool"
    fields: Dict[str, Any] = {"tool": str(tool)}
    result = payload.get("result")
    if isinstance(result, str) and result:
        # A run's own stream previews a finished call to 500 characters, and so does this one.
        fields["preview"] = result[:500]
    if payload.get("is_error"):
        fields["error"] = True
    return _event(run_id, "tool.completed", **fields)


def _event(run_id: str, name: str, **fields: Any) -> Dict[str, Any]:
    """One run event, in the shape every run's stream carries (key order is the wire format)."""
    return {"event": name, "run_id": run_id, "timestamp": time.time(), **fields}


# The session frames a run relays, and the run event each one becomes. A frame not named here is the
# session's own (its notice chrome, its usage, its todos, its thinking) and reaches no run.
RELAYED = {
    "message.delta": _delta,
    "message.interim": _interim,
    "tool.start": _tool_start,
    "tool.complete": _tool_complete,
}


def _advance(projection: Projection) -> None:
    """Publishes the prompts this run has opened or closed since the last look."""
    live = projection.live
    generation = getattr(live, "execution_generation", None)
    running = getattr(live, "execution_state", None) == "running"
    if not isinstance(generation, int) or not running:
        _settle(projection, list(projection.open))
        return
    found: Dict[str, Dict[str, Any]] = {}
    for prompt in live.controls.snapshot(projection.session_id, generation):
        if not isinstance(prompt, dict):
            continue
        prompt_id, kind = prompt.get("prompt_id"), prompt.get("kind")
        if isinstance(prompt_id, str) and prompt_id and kind in PROMPTS:
            found[prompt_id] = prompt
    _settle(projection, [prompt_id for prompt_id in projection.open if prompt_id not in found])
    for prompt_id, prompt in found.items():
        if prompt_id not in projection.open:
            _raise(projection, prompt_id, prompt)


def _raise(projection: Projection, prompt_id: str, prompt: Dict[str, Any]) -> None:
    """Publishes one open prompt onto its run, and points the run's answer route at its queue."""
    adapter = projection.adapter
    if prompt["kind"] == "approval":
        event = _approval_event(projection.run_id, prompt_id, prompt)
        route = own_route(projection, prompt_id)
        if route:
            # Hermes's own approval route answers this key for the run; the Bot Chat's queue is the
            # one its owner waits on, so the app's answer lands there rather than nowhere.
            sessions_map = getattr(adapter, "_run_approval_sessions", None)
            if isinstance(sessions_map, dict):
                sessions_map[projection.run_id] = route
        _set_status(adapter, projection.run_id, "waiting_for_approval",
                    last_event="approval.request", approval=event)
    else:
        event = _clarify_event(projection.run_id, prompt_id, prompt)
        # A question never lands on Hermes's own run status. Here the run has no other account of
        # it, so the status carries the field the app reads off a waiting run anyway.
        _set_status(adapter, projection.run_id, "waiting_for_approval",
                    last_event="clarify.request", clarify=event)
    projection.open[prompt_id] = prompt
    if prompt_id not in projection.seen:
        projection.seen.append(prompt_id)
        del projection.seen[:-SEEN_MAX]
    _put(projection, event)


def _approval_event(run_id: str, prompt_id: str, prompt: Dict[str, Any]) -> Dict[str, Any]:
    """One approval, as the app's card reads it: the command, what it is, and the choices."""
    fields: Dict[str, Any] = {}
    for name in ("command", "description"):
        value = prompt.get(name)
        if isinstance(value, str) and value:
            fields[name] = value
    choices = [choice for choice in (prompt.get("choices") or []) if isinstance(choice, str)]
    return _event(run_id, "approval.request", request_id=prompt_id,
                  choices=choices or ["once", "deny"], **fields)


def _clarify_event(run_id: str, prompt_id: str, prompt: Dict[str, Any]) -> Dict[str, Any]:
    """One question of a call, as the app's form reads it.

    Hermes asks a call's questions one prompt at a time (``clarify_answers``'s own account of it),
    and the app draws a set, so a prompt is published as the one-question set it is.
    """
    question: Dict[str, Any] = {"id": prompt_id}
    for name in ("question", "choices"):
        value = prompt.get(name)
        if value:
            question[name] = value
    if prompt.get("multi_select"):
        question["multi_select"] = True
    return _event(run_id, "clarify.request", clarify_id=prompt_id, questions=[question])


def own_route(projection: Projection, prompt_id: str) -> Optional[str]:
    """The key the Bot Chat's own approval queue holds this prompt under.

    ``PendingControls.register`` keeps the route it was registered with — the turn's session key —
    beside the prompt, and that is the key Hermes's ``resolve_gateway_approval`` answers by.
    """
    pending = getattr(projection.live.controls, "pending", None)
    held = pending.get(prompt_id) if hasattr(pending, "get") else None
    route = held[0] if isinstance(held, tuple) and held else None
    return route if isinstance(route, str) and route else None


def _settle(projection: Projection, gone: List[str]) -> None:
    """Publishes what each closed prompt became, and lets the run read as working again."""
    closed = [prompt_id for prompt_id in gone if prompt_id in projection.open]
    if not closed:
        return
    for prompt_id in closed:
        kind = projection.open.pop(prompt_id).get("kind")
        if kind == "approval":
            _put(projection, _event(projection.run_id, "approval.responded", choice="expired"))
        else:
            _put(projection, _event(projection.run_id, "clarify.responded",
                                    clarify_id=prompt_id, outcome="settled"))
    if not projection.open and projection.adapter_status() == "waiting_for_approval":
        # Back to running, with neither of the two fields a status uses to name a wait left behind.
        _set_status(projection.adapter, projection.run_id, "running",
                    last_event="approval.settled", clarify=None)


def _set_status(adapter: Any, run_id: str, status: str, **fields: Any) -> None:
    """The run's own status, as Hermes sets it: the app reads a wait from here as well.

    A run that has ended keeps its ending: the terminal status is the host's, and a projection that
    finished a moment after it must never put a finished run back to work.
    """
    current = statuses(adapter).get(run_id)
    if isinstance(current, dict) and current.get("status") in ENDED:
        return
    setter = getattr(adapter, "_set_run_status", None)
    if not callable(setter):
        return
    try:
        setter(run_id, status, **fields)
    except Exception:
        logger.debug("gots: couldn't set run %s to %s", run_id, status, exc_info=True)


def _release(projection: Projection) -> None:
    """Stops projecting a run, and takes the frame sink off its session's stream."""
    projection.stopped = True
    event_stream = getattr(projection.live, "event_stream", None)
    if event_stream is not None and projection.observer is not None:
        try:
            with event_stream.lock:
                event_stream.observers.discard(projection.observer)
        except Exception:
            logger.debug("gots: couldn't detach a projection", exc_info=True)
    with _lock:
        _live.pop(projection.run_id, None)
    _failed.pop(projection.run_id, None)


def projection_of(run_id: str) -> Optional[Dict[str, Any]]:
    """A delivered run, in the shape ``run_projection`` answers with.

    That function reads a run's admission through the store, which a delivered turn has none of, so
    the two callers that ask a run what it holds (``sessions.prompts``, ``clarify_answers``) read
    this instead where nothing else answers. ``None`` where this module projects no such run.
    """
    with _lock:
        held = _live.get(run_id)
        if held is None:
            return None
        controls = [dict(prompt) for prompt in held.open.values()]
        session_id = held.session_id
    return {
        "run_id": run_id,
        "session_id": session_id,
        "status": "waiting_for_approval" if controls else "running",
        "pending_controls": controls,
    }


def prompts(session_id: str) -> Optional[Dict[str, Any]]:
    """What this module's runs of *session_id* hold open, in ``sessions.prompts``' reason shape.

    ``None`` where this module projects no run of that session, so a caller can tell "nothing open"
    from "not this module's to answer".
    """
    with _lock:
        held = [one for one in _live.values() if one.session_id == session_id]
        prompts = [dict(prompt) for one in held for prompt in one.open.values()]
    if not held:
        return None
    asked = sum(1 for prompt in prompts if prompt.get("kind") == "clarify")
    command = next((prompt["command"] for prompt in prompts
                    if prompt.get("kind") == "approval" and isinstance(prompt.get("command"), str)
                    and prompt["command"].strip()), None)
    if command:
        return {"kind": "approval", "command": command.strip()}
    if asked:
        return {"kind": "question", "count": asked}
    return None


async def answer(adapter: Any, run_id: str, prompt_id: str, value: Any, kind: str = "clarify") -> bool:
    """Answers a delivered turn's prompt in this process, as its owner's viewers do.

    False where this module holds no such prompt, so a caller can fall through to the routes it
    knew before (the plugin's own holds, Hermes's own run routes).
    """
    with _lock:
        projection = _live.get(run_id)
    if projection is None or prompt_id not in projection.open:
        return False
    return await _respond(projection, prompt_id, value, kind)


async def answer_body(
    adapter: Any, run_id: str, clarify_id: Any, answers: Any, outcome: Any
) -> Optional[str]:
    """Answers a delivered run's open question from the body the app's form posts.

    The app answers a call's whole form at once, keyed by each question's id (``clarify_answers``),
    and Hermes asks one prompt at a time, so the answer taken is the open prompt's own. Answers the
    id of the question it answered, or None where nothing here waits on it.
    """
    with _lock:
        projection = _live.get(run_id)
        if projection is None:
            return None
        open_now = [(prompt_id, prompt) for prompt_id, prompt in projection.open.items()
                    if prompt.get("kind") == "clarify"]
    if not open_now:
        return None
    if isinstance(clarify_id, str) and clarify_id:
        open_now = [(prompt_id, prompt) for prompt_id, prompt in open_now if prompt_id == clarify_id]
        if not open_now:
            return None
    prompt_id = open_now[0][0]
    given = answers if isinstance(answers, dict) else {}
    if outcome == "cancelled":
        value: Any = SKIPPED
    else:
        value = given.get(prompt_id)
        if value is None and len(open_now) == 1:
            # A form answered by question order rather than by id still lands on its one question.
            value = next(iter(given.values()), None)
    if isinstance(value, list):
        value = [str(one).strip() for one in value if str(one).strip()]
    elif value is not None:
        value = str(value).strip()
    if value in (None, "", []):
        value = SKIPPED
    return prompt_id if await _respond(projection, prompt_id, value, "clarify") else None


# Hermes's own value for a question the reader skipped (``approval/clarify_gateway.py``); kept here
# rather than imported, since that module has moved between Hermes versions.
SKIPPED = "\x00skipped"


async def _respond(projection: Projection, prompt_id: str, value: Any, kind: str) -> bool:
    """Settles one prompt through the session authority: the actor a client's own answer uses."""
    generation = getattr(projection.live, "execution_generation", None)
    if not isinstance(generation, int):
        return False
    try:
        from gateway.session_contract import SessionActor, SessionRef
    except ImportError:
        return False

    authority = projection.authority
    ref = SessionRef(authority.profile_id, projection.session_id)
    actor = SessionActor(
        "api",
        authority.profile_id,
        frozenset({"session:read", "session:approve", "session:respond"}),
        "gots-control:" + uuid.uuid4().hex,
    )
    snapshot = await authority.attach(actor, ref, history=False)
    try:
        field = "choice" if kind == "approval" else "answer"
        await authority.respond(actor, ref, generation, prompt_id, {field: value}, kind=kind)
        return True
    finally:
        try:
            await authority.detach(actor, snapshot.subscription_id)
        except Exception:
            logger.debug("gots: couldn't detach from %s", projection.session_id, exc_info=True)
