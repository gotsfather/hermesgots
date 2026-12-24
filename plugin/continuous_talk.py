"""A profile-scoped Continuous Talk conversation and its independently owned work.

No call can approve protected actions or grant a Code session Auto mode. A call has its own normal
chat; its short foreground turns create ordinary chats/Code sessions/research missions. The host
outbox owns the background turns, so hanging up or losing the client cannot stop them.
"""
from __future__ import annotations

import asyncio
import hashlib
import json
import logging
import threading
import time
import uuid
from pathlib import Path
from typing import Any, Optional

from . import chats, dictation, link, new_chats, outbox, prompt_builder, research, sessions, tools_common
from .store import current_path, get_setting, home_of, put_setting

logger = logging.getLogger(__name__)
FEATURE = "continuous_talk"
TOOL = "talk_work"
CALL_PREFIX = "continuous-talk:"
MAX_WORK = 24
MAX_AGE = 2 * 60 * 60
_LOCK = threading.RLock()
_adapter: Any = None
_registered = False
INSTRUCTIONS = """You are in a live conversation with the user. Keep spoken replies brief, natural and factual.
For work that will take more than a short conversational answer, if the user requests it, use talk_work to
start a separate chat, Code session, or research mission. Do not execute long work in this voice turn.
Use projects to identify the project; ask if ambiguous. Use status to read actual background state before
reporting progress; use follow_up to queue further instructions, or steer only when the user explicitly wants
to redirect the named running chat or Code session. Never invent
a started task or a status. Research starts at its ordinary brief; the user reviews its scope in Research.
Never answer approvals, merge, deploy, install software, share data, or grant broader permission on the
user's behalf merely because they are speaking. A request to install software means plan or code work unless
the user explicitly authorizes a particular installation under normal permissions. Ask the user to open
the relevant session if it needs an approval. Finishing the call never cancels background work."""
SCHEMA = tools_common.tool_schema(
    TOOL,
    "Created or checked background work in the user's Continuous Talk call. Only for explicit user requests; "
    "answers permission and status from the host, never waits for the task to finish.",
    {
        "action": {"type": "string", "enum": ["projects", "start_chat", "start_code", "start_research", "status", "follow_up", "steer"]},
        "title": {"type": "string", "description": "Short session title for a new task."},
        "message": {"type": "string", "description": "User-authorized request, with necessary context."},
        "project_id": {"type": "string", "description": "Exact id from projects; required for start_code."},
        "research_type": {"type": "string", "enum": ["learn", "compare", "verify", "review", "visit"]},
        "work_id": {"type": "string", "description": "Exact id returned by a previous start/status."},
    },
    ["action"],
)


class TalkError(ValueError):
    pass


def _key(session_id: str) -> str:
    return CALL_PREFIX + session_id


def _read(path: Path, session_id: Any, *, active: bool = False) -> dict:
    if not isinstance(session_id, str) or not session_id.startswith("gots-") or len(session_id) > 100:
        raise TalkError("Unknown call.")
    rec = get_setting(path, _key(session_id))
    if not isinstance(rec, dict):
        raise TalkError("Unknown call.")
    if active and (rec.get("ended") or time.time() - rec.get("started", 0) > MAX_AGE):
        raise TalkError("This call ended. Start a new call.")
    return rec


def _scope(path: Path, *ids: Any) -> Optional[str]:
    """The original session (or its own compression tip), and never a different chat's id."""
    for original in ids:
        at = original
        for _ in range(12):
            if not isinstance(at, str) or not at:
                break
            try:
                _read(path, at, active=True)
                return at
            except TalkError:
                at = sessions._parent_of(home_of(path), at)
    return None


def open_call(path: Path, bot_id: str, call_id: str, mode: str = "chained") -> dict:
    try:
        call_id = str(uuid.UUID(call_id))
    except (ValueError, TypeError, AttributeError):
        raise TalkError("A valid call id is required.") from None
    with _LOCK:
        session = f"gots-{call_id}"
        existing = get_setting(path, _key(session))
        if existing:
            return _read(path, session, active=True)
        chat, session = new_chats.open_thread(path, bot_id, title="Continuous Talk", chat_id=call_id)
        rec = {"chat_id": chat, "session_id": session, "bot_id": bot_id, "started": time.time(), "work": [], "mode": mode}
        put_setting(path, _key(session), rec)
        return rec


def end_call(path: Path, session: str) -> dict:
    with _LOCK:
        rec = _read(path, session)
        rec["ended"] = True
        put_setting(path, _key(session), rec)
    return rec


def _text(value: Any, name: str, limit: int) -> str:
    if not isinstance(value, str) or not value.strip() or len(value) > limit:
        raise TalkError(f"{name} must be a nonempty string of at most {limit} characters.")
    return value.strip()


def _job_status(path: Path, row: dict) -> dict:
    result = dict(row)
    if row["kind"] == "research":
        mission = research.mission(path, row["id"])
        result["status"] = ("working" if mission.get("busy") else "needs_you" if mission.get("stage") in ("brief", "scope") else mission.get("stage", "unknown")) if mission else "unknown"
        result["detail"] = str(mission.get("title", "")) if mission else ""
        return result
    session = row["session_id"]
    queue = outbox.read(path, session)
    waiting = queue.get("items") or []
    runs = outbox.session_runs(_adapter, {session}) if _adapter is not None else []
    latest = max(runs, key=lambda x: float(x.get("created_at") or 0), default=None)
    if waiting and any(item.get("error") for item in waiting):
        result["status"] = "failed"
        result["detail"] = next(str(item["error"]) for item in waiting if item.get("error"))
    elif latest:
        result["status"] = str(latest.get("status", "unknown"))
        # Only the actual most recent host turn; bounded for spoken status.
        if isinstance(latest.get("output"), str):
            result["detail"] = latest["output"][:2000]
        if latest.get("pending_controls") or latest.get("approval") or latest.get("clarify"):
            result["status"] = "needs_you"
    elif waiting:
        result["status"] = "queued"
    else:
        # The host may have forgotten a finished run; never invent completion.
        result["status"] = "unknown"
        from .talk import last_reply
        try:
            last = last_reply(home_of(path), session, 0)
        except Exception:
            last = None
        result["detail"] = (last[:2000] if isinstance(last, str) and last else
                            "Open the session for its latest transcript.")
    if chats.by_session(path, session) is None:
        result["status"] = "closed"
    return result


def work(path: Path, session: str) -> list:
    rec = _read(path, session)
    return [_job_status(path, row) for row in rec.get("work", []) if isinstance(row, dict)]


def _new_job(path: Path, rec: dict, args: dict) -> dict:
    if len(rec["work"]) >= MAX_WORK:
        raise TalkError("This conversation has reached its background work limit.")
    action = args["action"]
    message = _text(args.get("message"), "Request", 12000)
    title = new_chats.one_line(args.get("title"), 100) or new_chats.one_line(message, 100)
    home = home_of(path)
    profile = link.profile_name(home)
    if action == "start_research":
        reason = research.available()
        if reason:
            raise TalkError(reason)
        mission = research.create(path, profile, message, args.get("research_type", "learn"))
        research.spawn(path, mission["id"], profile)
        return {"id": mission["id"], "kind": "research", "title": title}
    project = None
    record = None
    chat_id = str(uuid.uuid4())
    session = f"gots-{chat_id}"
    if action == "start_code":
        project = _text(args.get("project_id"), "Project", 128)
        selected = sessions.projects(home).get(project)
        if selected is None or getattr(selected, "archived", False):
            raise TalkError("Choose an existing active project.")
        # Same worktree and permission mode as a normal Code start. No automatic approvals.
        record = sessions.ensure(path, home, session, project, message, "accept_edits")
        sessions.apply_cwd(session, record["path"])
    new_chats.open_thread(path, rec["bot_id"], title=title, opener=message,
                          opener_at=int(time.time()*1000), chat_id=chat_id)
    if project:
        entry = chats.one(path, chat_id)
        value = {**entry["value"], "projectId": project, "mode": "accept_edits"}
        stamp = max(int(time.time()*1000), int(entry["at"])+1)
        chats.merge(path, {chat_id: {"at": stamp, "value": value}})
    instructions = prompt_builder.run_instructions(record) + "\nKeep the existing approval policy; do not merge or deploy without explicit permission."
    body = outbox.turn_body(session, message, None, instructions)
    item = new_chats.queue_first_turn(path, profile, chat_id, session, message, [], body)
    outbox.watch(session, profile, path, link.authorization(home))
    return {"id": chat_id, "kind": "code" if project else "chat", "title": title,
            "session_id": session, "queue_id": item["id"]}


def dispatch(path: Path, session: str, args: dict) -> dict:
    action = args.get("action")
    with _LOCK:
        rec = _read(path, session, active=True)
        if action == "projects":
            return {"projects": [{"id": key, "name": obj.name} for key, obj in sessions.projects(home_of(path)).items()
                                 if not getattr(obj, "archived", False)]}
        if action == "status":
            rows = work(path, session)
            target = args.get("work_id")
            return {"work": [r for r in rows if not target or r["id"] == target]}
        if action in ("start_chat", "start_code", "start_research"):
            # Avoid duplicate start on a repeated identical tool call. A distinct request starts a new job.
            fingerprint = json.dumps([action, args.get("title"), args.get("message"), args.get("project_id"), args.get("research_type")], ensure_ascii=False)
            key = hashlib.sha256(fingerprint.encode()).hexdigest()
            for row in rec["work"]:
                if row.get("request_key") == key:
                    return {"work": [_job_status(path, row)]}
            row = _new_job(path, rec, args)
            row["request_key"] = key
            rec["work"].append(row)
            put_setting(path, _key(session), rec)
            return {"work": [_job_status(path, row)]}
        if action in ("follow_up", "steer"):
            row = next((r for r in rec["work"] if r["id"] == args.get("work_id")), None)
            if not row or row.get("kind") == "research":
                raise TalkError("Choose a chat or Code session started in this call.")
            target = row["session_id"]
            if chats.by_session(path, target) is None:
                raise TalkError("This session is closed.")
            text = _text(args.get("message"), "Request", 12000)
            profile = link.profile_name(home_of(path))
            item = outbox.add(path, target, profile, text, [],
                              outbox.turn_body(target, text, chats.pin(path, target)))
            steered = False
            if action == "steer" and _adapter is not None:
                # Tool handlers are synchronous in Hermes. On an unexpected event-loop thread retain
                # the durable queued message instead of blocking that loop or dropping the request.
                try:
                    asyncio.get_running_loop()
                except RuntimeError:
                    result, _ = asyncio.run(outbox.steer(_adapter, profile, path, target, item["id"],
                                                          link.authorization(home_of(path))))
                    steered = result is not None
            outbox.watch(target, profile, path, link.authorization(home_of(path)))
            return {"steered": steered, "queued": not steered, "work_id": row["id"], "queue_id": item["id"]}
        raise TalkError("Unknown work action.")


def handle(args: dict, task_id=None, session_id=None, **_kwargs) -> str:
    path = current_path()
    session = _scope(path, session_id, task_id)
    if not session:
        return json.dumps({"error": "This tool is only available during an active Continuous Talk call."})
    try:
        return json.dumps(dispatch(path, session, args), ensure_ascii=False)
    except (ValueError, sessions.WorkspaceError, research.ResearchError) as error:
        return json.dumps({"error": str(error)})
    except Exception:
        logger.exception("gots: Continuous Talk work failed")
        return json.dumps({"error": "Couldn't perform that background action. Check the project or session."})


def register(ctx: Any) -> bool:
    global _registered
    _registered = tools_common.register_tools(ctx, {TOOL: SCHEMA}, lambda _name: handle, "🎙️")
    return _registered


def _is_call(session: Any) -> bool:
    try:
        return bool(_scope(current_path(), session))
    except (ImportError, OSError, ValueError):
        return False


def wire(adapter: Any) -> bool:
    global _adapter
    _adapter = adapter
    return tools_common.wire_tool(adapter, TOOL, SCHEMA, "talk_work",
                                  when=_is_call)


def capability() -> dict:
    # Provider discovery is profile scoped and secret-free. Chained mode is available on older
    # supported Hermes installations; prefer the configured GPT-Live when the upstream helper exists.
    try:
        from speech.voice.live_engines import resolve_voice_live_status
        live = resolve_voice_live_status()
        mode = live.get("mode") if live.get("available") else "chained"
    except Exception:
        mode = "chained"
    try:
        info = dictation.info()
    except Exception:
        info = {"ready": False, "reason": "Could not read the host speech configuration."}
    # The read-aloud route uses Hermes's own speech provider. Its absence is explicit.
    try:
        from tools.tts_tool import text_to_speech_tool
        voice = callable(text_to_speech_tool)
    except ImportError:
        voice = False
    realtime = mode in ("gpt-live", "grok-live", "gemini-live", "elevenlabs-live")
    return {"ready": bool(_registered and (realtime or (info.get("ready") and voice))),
            "mode": mode if realtime else "chained",
            "streaming": bool(info.get("live")), "provider": (info.get("provider") or {}).get("name"),
            "reason": (info.get("reason") or "This host has no configured voice.") if not voice or not info.get("ready") else None,
            "configured_mode": mode}


def live_session(path: Path, session: str, sdp: str) -> dict:
    with _LOCK:
        rec = _read(path, session, active=True)
        mode = rec.get("mode")
        if mode not in ("gpt-live", "grok-live", "gemini-live", "elevenlabs-live") or capability()["mode"] != mode:
            raise TalkError("The configured live voice changed. Start another call.")
        if rec.get("live_opening"):
            raise TalkError("This call already has a live voice.")
        if mode == "gpt-live" and (not isinstance(sdp, str) or not sdp.strip() or len(sdp) > 200000):
            raise TalkError("A valid WebRTC offer is required.")
        rec["live_opening"] = True
        put_setting(path, _key(session), rec)
    from speech.voice.live_engines import LiveSessionRequest, create_live_session, release_live_session
    response = create_live_session(LiveSessionRequest(engine=mode, sdp=sdp or "", no_search=True))
    with _LOCK:
        rec = _read(path, session)
        if rec.get("ended"):
            if response.get("release_id"):
                release_live_session(mode, response["release_id"])
            raise TalkError("The call ended while connecting.")
        if response.get("release_id"):
            rec["release_id"] = response["release_id"]
            put_setting(path, _key(session), rec)
    if mode == "gpt-live":
        sdp_answer = (response.get("transport") or {}).get("sdp")
        if not isinstance(sdp_answer, str) or not sdp_answer:
            raise TalkError("The live voice provider did not return an audio connection.")
        return {"sdp": sdp_answer, "greeting": response.get("greeting", ""), "protocol": response.get("protocol", "live"),
                "fallback": bool(response.get("auth_fallback")), "engine": mode}
    # These are short-lived provider-minted client secrets, not the profile's vendor API keys.
    allowed = ("token", "expires_at", "url", "ws_url", "model", "voice", "session_update", "greeting")
    return {"engine": mode, **{k: response[k] for k in allowed if k in response}, "fallback": bool(response.get("auth_fallback"))}


def release(path: Path, session: str) -> None:
    with _LOCK:
        rec = end_call(path, session)
        release_id = rec.pop("release_id", None)
        put_setting(path, _key(session), rec)
    if release_id:
        try:
            from speech.voice.live_engines import release_live_session
            release_live_session(rec.get("mode", "gpt-live"), release_id)
        except Exception:
            logger.warning("gots: couldn't release Continuous Talk voice session", exc_info=True)


def register_routes(app: Any, prefix: str, adapter: Any, unauthorized, store_path, bot_for, request_profile) -> None:
    """Use the same profile-scoped bearer protection as every other Gots API route."""
    from aiohttp import web

    def error(message: str, status: int = 400):
        return web.json_response({"error": {"message": message}}, status=status)

    async def status(request):
        denied = unauthorized(request)
        if denied is not None:
            return denied
        return web.json_response(await asyncio.to_thread(capability))

    async def start(request):
        denied = unauthorized(request)
        if denied is not None:
            return denied
        bot, refused = await bot_for(request)
        if refused is not None:
            return refused
        try:
            body = await request.json()
            if not isinstance(body, dict):
                return error("A call request must be an object.")
            path = store_path()
            ready = await asyncio.to_thread(capability)
            if not ready["ready"]:
                return error(ready["reason"] or "Continuous Talk is unavailable.", 503)
            rec = await asyncio.to_thread(open_call, path, bot, body.get("call_id"), ready["mode"])
            return web.json_response({"chat_id": rec["chat_id"], "session_id": rec["session_id"], **ready})
        except (ValueError, TypeError) as exc:
            return error(str(exc))

    async def turn(request):
        denied = unauthorized(request)
        if denied is not None:
            return denied
        path, profile = store_path(), request_profile()
        session = request.match_info["session"]
        try:
            await asyncio.to_thread(_read, path, session, active=True)
            body = await request.json()
            text = _text(body.get("text"), "Message", 12000)
            key = str(uuid.UUID(body.get("request_id")))
            started = await outbox.post(adapter, profile, "/v1/runs",
                outbox.turn_body(session, text, chats.pin(path, session), INSTRUCTIONS),
                authorization=request.headers.get("Authorization"), idempotency_key=f"talk-{session}-{key}")
            if not isinstance(started.get("run_id"), str):
                return error("The host didn't start the turn.", 502)
            return web.json_response({"run_id": started["run_id"]}, status=202)
        except (ValueError, TypeError, AttributeError) as exc:
            return error(str(exc))
        except outbox.StartError as exc:
            return error(str(exc), 409 if exc.permanent else 502)

    async def items(request):
        denied = unauthorized(request)
        if denied is not None:
            return denied
        try:
            rows = await asyncio.to_thread(work, store_path(), request.match_info["session"])
            for row in rows:
                row.pop("request_key", None)
                row.pop("queue_id", None)
            return web.json_response({"work": rows})
        except TalkError as exc:
            return error(str(exc), 404)

    async def rtc(request):
        denied = unauthorized(request)
        if denied is not None:
            return denied
        try:
            body = await request.json()
            return web.json_response(await asyncio.to_thread(live_session, store_path(), request.match_info["session"], body.get("sdp")))
        except (ValueError, TypeError, AttributeError) as exc:
            return error(str(exc))
        except Exception:
            logger.warning("gots: live Continuous Talk could not connect")
            return error("The configured live voice could not connect.", 502)

    async def end(request):
        denied = unauthorized(request)
        if denied is not None:
            return denied
        try:
            await asyncio.to_thread(release, store_path(), request.match_info["session"])
            return web.json_response({"ended": True})
        except TalkError as exc:
            return error(str(exc), 404)

    app.router.add_get(f"{prefix}/continuous-talk/status", status)
    app.router.add_post(f"{prefix}/continuous-talk", start)
    app.router.add_post(f"{prefix}/continuous-talk/{{session}}/turn", turn)
    app.router.add_get(f"{prefix}/continuous-talk/{{session}}/work", items)
    app.router.add_post(f"{prefix}/continuous-talk/{{session}}/live", rtc)
    app.router.add_post(f"{prefix}/continuous-talk/{{session}}/end", end)
