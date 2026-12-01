"""A routine's settings, written from the app through Hermes's own cron store.

Hermes's API server answers every CORS preflight with GET, POST, DELETE and OPTIONS, so no browser
can send the ``PATCH /api/jobs/{id}`` that would change a routine. This module is the write behind
the plugin's own POST route, which is the door the app reaches: it takes exactly the five fields
the routine's form shows — a name, a prompt, when it runs, where it delivers and the skills it may
use — and refuses a body it doesn't understand rather than dropping a field on the floor, since a
dropped field is a change the reader made that silently didn't happen.

The values are Hermes's own: the store parses a schedule, judges a cron expression and refuses a
one-shot already in the past, so this module checks only what the form promises — a name that isn't
blank, a prompt inside the bound its count is drawn against — and lets the store's ``ValueError``
be the route's 400. Nothing is written before the whole body has passed, so a refusal leaves the
routine exactly as it was.
"""

from __future__ import annotations

import contextlib
from typing import Any, Dict, List, Optional

FEATURE = "routine_edit"

# What a save may change, and nothing else. These are the fields Hermes's own job update writes
# back; the dashboard's advanced ones (provider, model, base-URL override, script, ``no_agent``,
# workdir, continuity, context-from ids, toolsets) aren't accepted there, so they aren't offered
# here either — a field the form cannot show must never be rewritten or nulled.
FIELDS = ("name", "prompt", "schedule", "deliver", "skills")

# Hermes's own bounds on a job's name and prompt (the API server's cron routes hold the same two),
# kept here so the app's count in the prompt field and this refusal agree to the character.
MAX_NAME = 200
MAX_PROMPT = 5000


def update(job_id: str, body: Any) -> Optional[Dict[str, Any]]:
    """Writes a routine's settings and answers the job the store now holds.

    ``None`` is a job the store doesn't have, which the route answers as a 404. ``ValueError`` is
    the caller's 400 — this module's sentence, or the store's, which is how a schedule the host
    won't parse is judged. ``ImportError`` is a host with no cron store to write to.
    """
    updates = _checked(body)
    from cron.jobs import update_job

    job = update_job(job_id, updates)
    if job is None:
        return None
    _nudge()
    return job


def _checked(body: Any) -> Dict[str, Any]:
    """The update a body asks for, or ``ValueError`` naming the rule the body breaks."""
    if not isinstance(body, dict):
        raise ValueError("A routine's settings must be an object.")
    unknown = sorted(set(body) - set(FIELDS))
    if unknown:
        raise ValueError(f"A routine takes exactly {', '.join(FIELDS)}; not {', '.join(unknown)}.")
    if not body:
        raise ValueError("Nothing to change.")

    updates: Dict[str, Any] = {}
    if "name" in body:
        name = body["name"]
        if not isinstance(name, str) or not name.strip():
            raise ValueError("Name the routine.")
        if len(name.strip()) > MAX_NAME:
            raise ValueError(f"Name the routine in {MAX_NAME} characters or fewer.")
        updates["name"] = name.strip()
    if "prompt" in body:
        prompt = body["prompt"]
        if not isinstance(prompt, str):
            raise ValueError("A prompt must be text.")
        if len(prompt) > MAX_PROMPT:
            raise ValueError(f"A prompt can be at most {MAX_PROMPT:,} characters.")
        updates["prompt"] = prompt
    if "schedule" in body:
        schedule = body["schedule"]
        if not isinstance(schedule, str) or not schedule.strip():
            raise ValueError("Say when the routine runs.")
        # The store parses the expression itself, and stores what it parsed; the trimmed string is
        # what it is handed, since whitespace around it is not part of the schedule.
        updates["schedule"] = schedule.strip()
    if "deliver" in body:
        deliver = body["deliver"]
        if not isinstance(deliver, str):
            raise ValueError("Say where the routine delivers.")
        updates["deliver"] = deliver
    if "skills" in body:
        updates["skills"] = _skills(body["skills"])
    return updates


def _skills(value: Any) -> List[str]:
    """A skills write: the names it carries. An empty list is a routine that uses none, and clears
    whatever it had."""
    if not isinstance(value, list):
        raise ValueError("Skills must be a list of names.")
    names: List[str] = []
    for name in value:
        if not isinstance(name, str) or not name.strip():
            raise ValueError("A skill's name can't be blank.")
        names.append(name.strip())
    return names


def _nudge() -> None:
    """Tells the scheduler provider the jobs changed, the way the API server's own job writes do.

    Best effort, and only once a write has landed: an external provider keeps its own copy of the
    registry and the built-in one answers nothing here, and a provider that fails must not turn a
    saved routine into an error the reader sees.
    """
    with contextlib.suppress(Exception):
        from cron.scheduler_provider import resolve_cron_scheduler

        resolve_cron_scheduler().on_jobs_changed()
