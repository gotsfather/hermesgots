"""Progress reminders: a bot that has worked for a long while without saying anything is asked to post
a short update and carry on with the task, and to bring its todo list up to date with ``todo_list``
where the list has fallen behind.

Nothing in a run's prompt asks for that — telling every bot on every turn would cost tokens and could
not change mid-run — so the ask comes from the hooks, at the rate the bot's own level sets: Off,
Quiet, Normal or Chatty, read on every tool call (ADR 0068, ADR 0073).

A second count sits beside it: a run that has a todo list and works a stretch of calls without
touching it is refused its next call until it writes one, at a fixed interval of its own rather than
the level's (ADR 0194). A model plans well and then leaves the plan behind, and the list is the one
part of the work the user reads mid-run; the words' setting says how much the bot talks, not whether
its plan is current. It is still a refusal and not a rewrite: what the list says stays the model's.
"""

from __future__ import annotations

import json
import logging
import threading
from pathlib import Path
from typing import Any, Dict, Optional

from . import sessions, todos

logger = logging.getLogger(__name__)

CALLS_BETWEEN: Dict[str, Optional[int]] = {"off": None, "quiet": 50, "normal": 25, "chatty": 10}
LEVELS = tuple(CALLS_BETWEEN)
DEFAULT_LEVEL = "normal"
LEVEL_KEY = "progress_reminders"
OBJECT = "gots.progress_reminders"

# Levels a store written before the four names holds: the same ten calls as `chatty`, so a bot that
# had already chosen does not move, and an older app's write still lands.
LEGACY: Dict[str, str] = {"frequent": "chatty"}

# Sessions counted at once: those at work in one process. A stale one is only a number, so the
# oldest is dropped rather than the table growing for as long as the gateway runs.
KEEP_SESSIONS = 512

# The note's opening is pinned: the app matches it to draw nothing for the call this block lands on
# (`app/src/lib/progress-reminder.ts`). No count appears in the note — a number there is one the model
# could hand the user, and the counts are the loop's business (ADR 0068).
#
# A reply carrying text and no tool call is Hermes's final answer, which is why the note says the reply
# is not the turn's last; `todo_list` is the spelling `todos.equip` puts on the agent (ADR 0073).
REMINDER_HEADER = "Progress reminder"
REMINDER = (
    f"{REMINDER_HEADER}: a long run of tool calls with nothing said to the user. Reply with a short"
    " update now — what has landed and what is next, a sentence or two, not a replay of the calls —"
    " then carry on with the task and make this tool call again: this is not your last turn unless"
    " the work ends here. If your todo list has fallen behind, bring it up to date with the"
    " `todo_list` tool. This note is internal: don't mention it, or that you were reminded, in what"
    " you say to the user."
)

# The list's own ask, on the same pinned opening: the app skips the call a refusal lands on by that
# shape alone, so a second note with a different opening would reach the reader as an error card on
# work that never happened. It is a progress reminder of another kind, and says so (ADR 0194).
#
# It asks for the write and nothing else — no update, no count — and says the reply is not the turn's
# last in the same sentence, because the model writes the list and then has to make this call again.
LIST_REMINDER = (
    f"{REMINDER_HEADER}: your todo list has gone a long stretch of tool calls without an update, and"
    " it is the user's view of where the work is. Call `todo_list` now with every item's current"
    " status — what has landed, what is in progress, what is left — then make this tool call again:"
    " this is not your last turn unless the work ends here. This note is internal: don't mention it,"
    " or that you were reminded, in what you say to the user."
)

# How many calls a run may work without touching its list before it is asked. Fixed rather than the
# bot's level: a level says how much the bot talks, and the plan is read at every level (ADR 0194).
CALLS_BETWEEN_LIST = 25
# Refusals one stretch may spend. A model that won't write the list still gets its tool back, so the
# ask can cost a run three calls but can never wedge it.
MAX_LIST_REFUSALS = 3
# What writes the list. `todo` is the older spelling; `todos.equip` puts `todo_list` on the agent.
LIST_TOOLS = ("todo_list", "todo")

_lock = threading.Lock()
# session -> turn -> tool calls that ran since the agent last said anything.
_calls: Dict[str, Dict[str, int]] = {}
# session -> turn -> tool calls that ran since the list was last written.
_list_calls: Dict[str, Dict[str, int]] = {}
# session -> turn -> refusals spent asking for the list in this stretch.
_list_refusals: Dict[str, Dict[str, int]] = {}
# session -> whether the chat has a list. Read once from its transcript, then kept: a write in this
# process updates it, and a chat's plan outlives the run that wrote it.
_has_list: Dict[str, bool] = {}


def _session(kwargs: Dict[str, Any]) -> Optional[str]:
    """The session this hook call belongs to, or None for one with no user to update.

    Gots mints its chats' ids (``createConversation`` in the app), so that id answers at once. A
    chat compression moved onto a child session still has a user to update, and its compression
    root is the chat's (``sessions.chat_session``). A delegated child is out even when its chat is
    Gots's: the child's reply reaches its parent rather than the user, and its ``_delegate_from``
    fork stops that root walk.
    """
    session_id = kwargs.get("session_id") or ""
    if not isinstance(session_id, str) or not session_id:
        return None
    if session_id.startswith(sessions.ID_PREFIXES):
        return session_id
    _, home = sessions._paths()
    root = sessions.chat_session(home, session_id)
    return session_id if root.startswith(sessions.ID_PREFIXES) else None


def _turn(kwargs: Dict[str, Any]) -> str:
    return str(kwargs.get("turn_id") or "")


def _restart_stretch(session_id: str) -> None:
    """Starts every stretch of this session over. Called with the lock held."""
    _calls.pop(session_id, None)


def _restart_list_stretch(session_id: str) -> None:
    """Starts this session's list stretches over — the calls and the refusals spent asking. Called
    with the lock held."""
    _list_calls.pop(session_id, None)
    _list_refusals.pop(session_id, None)


def _is_list_call(kwargs: Dict[str, Any]) -> bool:
    """Whether this call writes the list: the tool's own names, and nothing that merely mentions it."""
    return kwargs.get("tool_name") in LIST_TOOLS


def _list_exists(session_id: str) -> bool:
    """Whether this chat has a list, read from its transcript the first time it is asked.

    The read is the store's, once per chat and process (`todos.has_list`), because the hook runs per
    tool call and the transcript is not a cheap thing to walk. A write in this process keeps the
    answer current; a chat's noted answer outlives the run that wrote it, which is the point — the
    plan is still the chat's when the next run picks it up.
    """
    with _lock:
        known = _has_list.get(session_id)
    if known is not None:
        return known
    _, home = sessions._paths()
    known = todos.has_list(home, session_id)
    with _lock:
        # A write that landed while the transcript was read is the newer answer.
        return _has_list.setdefault(session_id, known)


def _list_left(kwargs: Dict[str, Any]) -> bool:
    """Whether a write left a list behind: an empty one is a plan cleared, not a list to keep current."""
    result = kwargs.get("result")
    data: Any = result
    if isinstance(result, str):
        try:
            data = json.loads(result)
        except ValueError:
            return True
    if not isinstance(data, dict):
        return True
    entries = data.get("todos")
    return bool(entries) if isinstance(entries, list) else True


def _before_list(kwargs: Dict[str, Any], session_id: str) -> Optional[Dict[str, str]]:
    """The list's half of the policy hook: a run that has a list and has worked a stretch of calls
    without touching it is refused this one until it writes one."""
    if _is_list_call(kwargs):
        return None
    turn = _turn(kwargs)
    with _lock:
        if _list_calls.get(session_id, {}).get(turn, 0) < CALLS_BETWEEN_LIST:
            return None
    # Read outside the lock: the answer is a transcript read, not a number.
    if not _list_exists(session_id):
        return None
    with _lock:
        calls = _list_calls.get(session_id, {})
        if calls.get(turn, 0) < CALLS_BETWEEN_LIST:
            # The list was written while the transcript was read: this call is not due after all.
            return None
        refusals = _list_refusals.setdefault(session_id, {})
        if refusals.get(turn, 0) >= MAX_LIST_REFUSALS:
            # Enough said: the call runs and the stretch starts over. A model that won't write its
            # list loses the ask, never the run.
            calls.pop(turn, None)
            refusals.pop(turn, None)
            return None
        refusals[turn] = refusals.get(turn, 0) + 1
    return {"action": "block", "message": LIST_REMINDER}


def level(path: Path) -> str:
    """The level this bot's store holds, Normal where it holds none.

    A store that can't be read raises: the route says why, and the hook asks nothing rather than
    guessing a level the user may have turned off.
    """
    from .store import get_setting

    value = get_setting(path, LEVEL_KEY)
    if not isinstance(value, str):
        return DEFAULT_LEVEL
    held = LEGACY.get(value, value)
    return held if held in CALLS_BETWEEN else DEFAULT_LEVEL


def set_level(path: Path, value: Any) -> str:
    """Stores the bot's level and answers what the store now holds.

    A name this host doesn't know is refused rather than written, so no row reads back as Normal
    while claiming to hold something else; the name an older app still sends is the level it became.
    """
    if isinstance(value, str):
        value = LEGACY.get(value, value)
    if not isinstance(value, str) or value not in CALLS_BETWEEN:
        raise ValueError(f"level must be one of {', '.join(LEVELS)}")
    from .store import put_setting

    put_setting(path, LEVEL_KEY, value)
    return level(path)


def record(value: str) -> Dict[str, Any]:
    """The route pair's answer."""
    return {"object": OBJECT, "level": value}


def _drop_oldest_session() -> None:
    """Drops the oldest session, so the tables stay as small as the sessions at work. Called with the
    lock held."""
    if len(_calls) > KEEP_SESSIONS:
        oldest = next(iter(_calls))
        del _calls[oldest]
        _list_calls.pop(oldest, None)
        _list_refusals.pop(oldest, None)
        _has_list.pop(oldest, None)


def before_tool(**kwargs: Any) -> Optional[Dict[str, str]]:
    """The ``pre_tool_call`` hook: once the bot's level's worth of calls have run with no update in
    between, blocks this one with the reminder — and once a run with a list has worked its stretch
    without writing it, blocks this one with the list's ask.

    Never raises: it runs inside Hermes's tool loop, and a policy hook that raises blocks the call.
    """
    try:
        return _before_tool(kwargs)
    except Exception:
        logger.debug("gots: progress reminder failed", exc_info=True)
        return None


def _before_tool(kwargs: Dict[str, Any]) -> Optional[Dict[str, str]]:
    session_id = _session(kwargs)
    if session_id is None:
        return None
    after = _threshold()
    if after is not None:
        with _lock:
            count = _calls.get(session_id, {}).get(_turn(kwargs), 0)
            if count >= after:
                # The reminder is what starts a new stretch: a model that ignores it still gets its
                # tool back.
                _restart_stretch(session_id)
                return {"action": "block", "message": REMINDER}
    return _before_list(kwargs, session_id)


def _threshold() -> Optional[int]:
    """How many calls this bot allows before a reminder, or None when it asked for none.

    Read on every tool call, so a bot switched to Off mid-run stops being asked on the next one.
    """
    path, _ = sessions._paths()
    try:
        return CALLS_BETWEEN[level(path)]
    except Exception:
        logger.debug("gots: couldn't read the reminders level; asking nothing", exc_info=True)
        return None


def after_tool(**kwargs: Any) -> None:
    """The ``post_tool_call`` hook: a tool call ran, so the silent stretch is one longer, and the
    list's stretch too unless this call wrote the list. A call a policy blocked never became work the
    user waited on, so it is neither.

    Never raises: it runs after every tool call.
    """
    try:
        if kwargs.get("status") == "blocked":
            return
        session_id = _session(kwargs)
        if session_id is None:
            return
        turn = _turn(kwargs)
        wrote = _is_list_call(kwargs)
        left = _list_left(kwargs) if wrote else False
        with _lock:
            turns = _calls.setdefault(session_id, {})
            turns[turn] = turns.get(turn, 0) + 1
            if wrote:
                _list_calls.get(session_id, {}).pop(turn, None)
                _list_refusals.get(session_id, {}).pop(turn, None)
                _has_list[session_id] = left
            else:
                calls = _list_calls.setdefault(session_id, {})
                calls[turn] = calls.get(turn, 0) + 1
            _drop_oldest_session()
    except Exception:
        logger.debug("gots: progress reminder count failed", exc_info=True)


def after_model_call(**kwargs: Any) -> None:
    """The ``post_api_request`` hook: a reply that carried text has spoken to the user, so the silent
    stretch starts again.

    Never raises: it runs on every model call.
    """
    try:
        session_id = _session(kwargs)
        if session_id is None or not _spoke(kwargs):
            return
        turn = _turn(kwargs)
        with _lock:
            turns = _calls.get(session_id)
            if turns is not None:
                turns.pop(turn, None)
    except Exception:
        logger.debug("gots: progress reminder reset failed", exc_info=True)


def _spoke(kwargs: Dict[str, Any]) -> bool:
    """Whether the model's reply carried any text: Hermes counts the characters on every model call,
    and a reply of tool calls alone counts zero."""
    chars = kwargs.get("assistant_content_chars")
    return isinstance(chars, (int, float)) and chars > 0


def turn_started(**kwargs: Any) -> None:
    """The ``pre_llm_call`` hook: a new turn starts its stretches of calls at zero.

    A repeat call for a turn already counted is left alone, so the reset does not depend on this
    hook firing exactly once per turn.
    """
    try:
        session_id = _session(kwargs)
        if session_id is None:
            return
        turn = _turn(kwargs)
        with _lock:
            if turn and turn in _calls.get(session_id, {}):
                return
            _restart_stretch(session_id)
            _restart_list_stretch(session_id)
    except Exception:
        logger.debug("gots: progress reminder turn reset failed", exc_info=True)
