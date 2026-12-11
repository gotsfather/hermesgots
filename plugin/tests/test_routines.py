"""A routine's settings, changed from the app: the plugin's write route, the five fields it takes,
and the sentences it refuses the rest in.

Hermes's API server answers every CORS preflight with GET, POST, DELETE and OPTIONS, so no browser
can send the ``PATCH /api/jobs/{id}`` that would write a routine; the update takes this route
instead and reaches the same store the PATCH would have written.

Run: python3 -m unittest plugin.tests.test_routines -v
"""

from __future__ import annotations

import asyncio
import sys
import unittest
from contextlib import contextmanager
from types import ModuleType
from typing import Any, Dict, Iterator, List, Optional, Tuple
from unittest import mock

import plugin
from plugin import routines
from plugin.tests._helpers import FakeWeb, RouteAdapter, route, temp_hermes_home, wire

JOB_ID = "a1b2c3d4e5f6"
# The record the store holds: a job's ``schedule`` is the object Hermes parsed from the expression
# the app sent, and the answer to a write is that record.
JOB = {
    "id": JOB_ID,
    "name": "Morning briefing",
    "prompt": "Say what is on today.",
    "schedule": {"kind": "cron", "expr": "0 8 * * *", "display": "Every day at 08:00"},
    "deliver": "gots",
    "skills": [],
}
# What the app's form sends: the expression as the field shows it, never the parsed object.
BODY = {
    "name": "Morning briefing",
    "prompt": "Say what is on today.",
    "schedule": "0 8 * * *",
    "deliver": "gots",
    "skills": [],
}


class Store:
    """Hermes's cron job store as a write reaches it: the records it was handed, and the job it
    answers — the record it now holds, with a schedule string parsed into the object it stores.
    ``None`` is a job it doesn't have; ``error`` is the ``ValueError`` it raises instead."""

    def __init__(self, job: Optional[Dict[str, Any]] = JOB, error: Optional[Exception] = None) -> None:
        self.job = job
        self.error = error
        self.writes: List[Tuple[str, Dict[str, Any]]] = []
        self.answer: Optional[Dict[str, Any]] = None

    def update_job(self, job_id: str, updates: Dict[str, Any]) -> Optional[Dict[str, Any]]:
        self.writes.append((job_id, dict(updates)))
        if self.error is not None:
            raise self.error
        if self.job is None:
            return None
        written = dict(updates)
        if isinstance(written.get("schedule"), str):
            written["schedule"] = {"kind": "cron", "expr": written["schedule"]}
        self.answer = {**self.job, **written}
        return self.answer


class Scheduler:
    """The provider a job write nudges, counting the nudges."""

    def __init__(self) -> None:
        self.nudges = 0

    def on_jobs_changed(self) -> None:
        self.nudges += 1


@contextmanager
def cron_modules(store: Store) -> Iterator[Scheduler]:
    """Hermes's cron package as the write reaches it: the store's own writer, and the scheduler
    provider every job write nudges — the API server's own two calls, and nothing else."""
    scheduler = Scheduler()
    entries = ModuleType("cron.jobs")
    entries.update_job = store.update_job  # type: ignore[attr-defined]
    provider = ModuleType("cron.scheduler_provider")
    provider.resolve_cron_scheduler = lambda: scheduler  # type: ignore[attr-defined]
    package = ModuleType("cron")
    package.jobs = entries  # type: ignore[attr-defined]
    package.scheduler_provider = provider  # type: ignore[attr-defined]
    with mock.patch.dict(
        sys.modules,
        {"cron": package, "cron.jobs": entries, "cron.scheduler_provider": provider},
    ):
        yield scheduler


class SaveTest(unittest.TestCase):
    def setUp(self) -> None:
        self.home = temp_hermes_home(self)
        self.app = wire(self, RouteAdapter())

    def post(self, body: Any, job_id: str = JOB_ID, unreadable: bool = False) -> Dict[str, Any]:
        request = FakeWeb.Request()
        request.match_info, request.headers, request.query = {"job_id": job_id}, {}, {}
        request.json = (
            mock.AsyncMock(side_effect=ValueError("Expecting value"))
            if unreadable
            else mock.AsyncMock(return_value=body)
        )
        handler = route(self.app, plugin.PREFIX + "/cron/jobs/{job_id}", "POST")
        return asyncio.run(handler(request))

    def save(self, body: Any, store: Optional[Store] = None) -> Tuple[Dict[str, Any], Store, Scheduler]:
        store = store or Store()
        with cron_modules(store) as scheduler:
            answered = self.post(body)
        return answered, store, scheduler

    def test_the_five_fields_reach_the_store_as_exactly_those_fields(self) -> None:
        answered, store, scheduler = self.save(BODY)
        self.assertEqual(answered["status"], 200)
        self.assertEqual(store.writes, [(JOB_ID, BODY)])
        self.assertEqual(set(store.writes[0][1]), set(routines.FIELDS))
        # The answer is the job the store now holds — the expression parsed into the record, not
        # the body echoed back — which is what the app re-bases its draft from.
        self.assertEqual(answered["payload"]["job"], store.answer)
        self.assertEqual(
            answered["payload"]["job"]["schedule"], {"kind": "cron", "expr": "0 8 * * *"}
        )
        self.assertEqual(scheduler.nudges, 1)

    def test_a_save_writes_only_the_fields_it_carries(self) -> None:
        answered, store, _ = self.save({"prompt": "Say what is on, briefly."})
        self.assertEqual(answered["status"], 200)
        self.assertEqual(store.writes, [(JOB_ID, {"prompt": "Say what is on, briefly."})])

    def test_an_empty_list_of_skills_clears_them(self) -> None:
        answered, store, _ = self.save({"skills": []})
        self.assertEqual(answered["status"], 200)
        self.assertEqual(store.writes, [(JOB_ID, {"skills": []})])

    def test_a_name_is_stored_stripped(self) -> None:
        answered, store, _ = self.save({"name": "  Evening wrap  "})
        self.assertEqual(answered["status"], 200)
        self.assertEqual(store.writes, [(JOB_ID, {"name": "Evening wrap"})])

    def test_an_unknown_key_is_a_400_and_writes_nothing(self) -> None:
        answered, store, scheduler = self.save({**BODY, "colour": "green"})
        self.assertEqual(answered["status"], 400)
        self.assertIn("colour", answered["payload"]["error"]["message"])
        self.assertEqual(store.writes, [])
        self.assertEqual(scheduler.nudges, 0)

    def test_a_blank_name_is_a_400(self) -> None:
        for name in ("", "   ", None, 7):
            answered, store, _ = self.save({"name": name})
            self.assertEqual(answered["status"], 400, repr(name))
            self.assertEqual(store.writes, [], repr(name))

    def test_a_name_over_the_hosts_bound_is_a_400(self) -> None:
        answered, store, _ = self.save({"name": "n" * (routines.MAX_NAME + 1)})
        self.assertEqual(answered["status"], 400)
        self.assertEqual(store.writes, [])
        self.assertEqual(self.save({"name": "n" * routines.MAX_NAME})[0]["status"], 200)

    def test_a_prompt_over_the_hosts_bound_is_a_400(self) -> None:
        answered, store, _ = self.save({"prompt": "p" * (routines.MAX_PROMPT + 1)})
        self.assertEqual(answered["status"], 400)
        self.assertEqual(store.writes, [])
        self.assertEqual(self.save({"prompt": "p" * routines.MAX_PROMPT})[0]["status"], 200)

    def test_a_body_that_names_no_field_is_a_400(self) -> None:
        for body in ({}, None, [], "0 8 * * *"):
            answered, store, _ = self.save(body)
            self.assertEqual(answered["status"], 400, repr(body))
            self.assertEqual(store.writes, [], repr(body))

    def test_a_body_that_isnt_json_is_a_400(self) -> None:
        with cron_modules(Store()) as scheduler:
            answered = self.post(None, unreadable=True)
        self.assertEqual(answered["status"], 400)
        self.assertEqual(scheduler.nudges, 0)

    def test_a_job_the_store_does_not_hold_is_a_404(self) -> None:
        answered, store, scheduler = self.save(BODY, Store(job=None))
        self.assertEqual(answered["status"], 404)
        self.assertEqual(len(store.writes), 1)
        self.assertEqual(scheduler.nudges, 0)

    def test_a_refusal_from_the_store_is_a_400_carrying_its_sentence(self) -> None:
        sentence = "Requested one-shot time 2020-01-01T00:00:00 is in the past and cannot be scheduled."
        answered, store, scheduler = self.save({"schedule": "2020-01-01T00:00:00"}, Store(error=ValueError(sentence)))
        self.assertEqual(answered["status"], 400)
        self.assertEqual(answered["payload"]["error"]["message"], sentence)
        self.assertEqual(scheduler.nudges, 0)

    def test_a_host_with_no_cron_store_offers_no_write(self) -> None:
        with mock.patch.dict(sys.modules, {"cron": None, "cron.jobs": None}):
            answered = self.post(BODY)
        self.assertEqual(answered["status"], 501)

    def test_the_feature_is_advertised(self) -> None:
        request = FakeWeb.Request()
        request.match_info, request.headers, request.query = {}, {}, {}
        info = asyncio.run(route(self.app, plugin.PREFIX + "/info", "GET")(request))
        self.assertIn(routines.FEATURE, info["payload"]["features"])


class RoutineRunSessions(unittest.TestCase):
    def test_attach_sessions_matches_unified_and_legacy_runs(self) -> None:
        executions = [
            {
                "id": "exec-unified-1",
                "job_id": JOB_ID,
                "status": "completed",
                "claimed_at": "2026-11-08T07:00:00Z",
                "started_at": "2026-11-08T07:00:01Z",
                "finished_at": "2026-11-08T07:00:12Z",
            },
            {
                "id": "exec-legacy-1",
                "job_id": JOB_ID,
                "status": "completed",
                "claimed_at": "2026-11-08T06:00:00Z",
                "started_at": "2026-11-08T06:00:01Z",
                "finished_at": "2026-11-08T06:00:10Z",
            },
            {
                "id": "exec-missed-1",
                "job_id": JOB_ID,
                "status": "missed",
                "claimed_at": "2026-11-08T06:00:02Z",
                "started_at": None,
                "finished_at": "2026-11-08T06:00:02Z",
            },
            {
                "id": "exec-no-session",
                "job_id": JOB_ID,
                "status": "failed",
                "claimed_at": "2026-11-08T05:00:00Z",
                "started_at": "2026-11-08T05:00:00Z",
                "finished_at": "2026-11-08T05:00:01Z",
            },
        ]
        legacy_ts = routines._iso_epoch("2026-11-08T06:00:02Z")
        sessions = [
            {"id": "local-abc123", "cron_execution_id": "exec-unified-1", "started_at": legacy_ts},
            {"id": f"cron_{JOB_ID}_20261108_060002", "cron_execution_id": None, "started_at": legacy_ts},
        ]
        attached = routines.attach_sessions(executions, sessions)
        self.assertEqual(
            [(row["id"], row["session_id"]) for row in attached],
            [
                ("exec-unified-1", "local-abc123"),
                ("exec-legacy-1", f"cron_{JOB_ID}_20261108_060002"),
                ("exec-missed-1", None),
                ("exec-no-session", None),
            ],
        )

    def test_open_run_sessions_reads_persistence_assembly(self) -> None:
        class Entry:
            def __init__(self, row: dict) -> None:
                self._row = row

            def as_cron_row(self) -> dict:
                return dict(self._row)

        class FakeSessions:
            def list_cron_job_runs(self, job_id: str, window: object) -> list:
                return [Entry({"id": f"local-{job_id}", "cron_execution_id": "exec-1"})]

        class FakeStore:
            sessions = FakeSessions()

        @contextmanager
        def reader(_scope: object):
            yield FakeStore()

        pa = ModuleType("persistence_assembly")
        setattr(pa, "open_persistence_reader", reader)
        setattr(pa, "profile_scope", lambda: "default")
        p_sess = ModuleType("persistence.conversation.sessions")
        setattr(p_sess, "SessionWindow", lambda limit=20: {"limit": limit})
        p_conv = ModuleType("persistence.conversation")
        setattr(p_conv, "sessions", p_sess)
        p_root = ModuleType("persistence")
        setattr(p_root, "conversation", p_conv)

        modules = {
            "persistence_assembly": pa,
            "persistence": p_root,
            "persistence.conversation": p_conv,
            "persistence.conversation.sessions": p_sess,
        }
        with mock.patch.dict(sys.modules, modules):
            with routines.open_run_sessions() as list_sessions:
                rows = list_sessions(JOB_ID, 20)
        self.assertEqual(rows, [{"id": f"local-{JOB_ID}", "cron_execution_id": "exec-1"}])

    def test_cron_runs_route_attaches_session_id(self) -> None:
        temp_hermes_home(self)
        app = wire(self, RouteAdapter())

        jobs_mod = ModuleType("cron.jobs")
        setattr(jobs_mod, "list_jobs", lambda include_disabled=False: [{"id": JOB_ID}])
        exec_mod = ModuleType("cron.executions")
        setattr(
            exec_mod,
            "list_executions",
            lambda job_id=None, limit=24: [
                {
                    "id": "exec-uuid-42",
                    "job_id": JOB_ID,
                    "source": "scheduler",
                    "status": "completed",
                    "claimed_at": "2026-11-08T07:00:00Z",
                    "started_at": "2026-11-08T07:00:01Z",
                    "finished_at": "2026-11-08T07:00:12Z",
                    "error": None,
                    "delivery_outcome": "delivered",
                }
            ],
        )
        cron_pkg = ModuleType("cron")
        setattr(cron_pkg, "jobs", jobs_mod)
        setattr(cron_pkg, "executions", exec_mod)

        @contextmanager
        def fake_sessions():
            yield lambda jid, limit: [
                {"id": "local-session-42", "cron_execution_id": "exec-uuid-42"}
            ]

        request = FakeWeb.Request()
        request.match_info, request.headers, request.query = {}, {}, {"per_job": "24"}
        with (
            mock.patch.dict(sys.modules, {"cron": cron_pkg, "cron.jobs": jobs_mod, "cron.executions": exec_mod}),
            mock.patch.object(routines, "open_run_sessions", fake_sessions),
        ):
            answered = asyncio.run(route(app, plugin.PREFIX + "/cron/runs", "GET")(request))
        self.assertEqual(answered["status"], 200)
        runs = answered["payload"]["jobs"][JOB_ID]
        self.assertEqual(len(runs), 1)
        self.assertEqual(runs[0]["id"], "exec-uuid-42")
        self.assertEqual(runs[0]["session_id"], "local-session-42")


if __name__ == "__main__":
    unittest.main()

