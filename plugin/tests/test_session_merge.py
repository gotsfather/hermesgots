"""A person's Merge from a project's board: the same gates as the run's own merge, answered in words
for the person rather than the run."""

import asyncio
import sys
import unittest
from pathlib import Path
from types import ModuleType
from unittest import mock

from plugin import ship
from plugin.tests._helpers import App, Context, FakeWeb


class Adapter:
    def __init__(self):
        self._run_statuses = {}

    def _check_auth(self, request):
        return None


RECORD = {"session_id": "s1", "repos": [{"name": "app", "repo_root": "/repo", "branch": "hermes/x"}]}


class SessionMergeTests(unittest.TestCase):
    def setUp(self):
        import plugin

        self.plugin = plugin
        aiohttp = ModuleType("aiohttp")
        aiohttp.web = FakeWeb()
        constants = ModuleType("hermes_constants")
        constants.get_hermes_home = lambda: "/home"
        wiring = mock.patch.dict(
            sys.modules,
            {"aiohttp": aiohttp, "aiohttp.web": aiohttp.web, "hermes_constants": constants},
        )
        wiring.start()
        self.addCleanup(wiring.stop)
        for one in (
            mock.patch.object(plugin, "current_path", return_value=Path("/store")),
            mock.patch.object(plugin.sessions, "record_for", return_value=RECORD),
        ):
            one.start()
            self.addCleanup(one.stop)
        self.app, self.adapter = App(), Adapter()
        context = Context()
        plugin.register(context)
        context.platforms["api_server"](self.app, self.adapter)

    def route(self):
        for method, registered, handler in self.app.router.added:
            if registered == self.plugin.PREFIX + "/sessions/{session_id}/merge":
                self.assertEqual(method, "POST")
                return handler
        raise AssertionError("the plugin registered no merge for a session")

    def post(self, body=None):
        request = FakeWeb.Request()
        request.match_info = {"session_id": "s1"}
        request.headers = {}
        request.json = mock.AsyncMock(return_value={} if body is None else body)
        return asyncio.run(self.route()(request))

    def merged(self, results):
        return mock.patch.object(ship, "merge", return_value=results)

    def test_a_merged_pull_request_is_answered_with_its_results(self):
        results = [{"name": "app", "pr": {"number": 7, "state": "open"}, "merged": True}]
        with self.merged(results) as merge:
            answer = self.post()
        self.assertEqual(answer["status"], 200)
        self.assertEqual(answer["payload"], {"object": "gots.merged", "results": results})
        self.assertIs(merge.call_args.args[1], RECORD)
        self.assertIsNone(merge.call_args.args[2], "no method asked for leaves ship's default")

    def test_a_method_asked_for_is_passed_on(self):
        results = [{"name": "app", "pr": {"number": 7}, "merged": True}]
        with self.merged(results) as merge:
            self.post({"merge_method": "rebase"})
        self.assertEqual(merge.call_args.args[2], "rebase")

    def test_failed_checks_are_refused_in_words_for_the_person(self):
        results = [{
            "name": "app",
            "pr": {"number": 7, "state": "open", "checks": "failure"},
            "merged": False,
            "error": "Its checks failed ... call 'ship' again, then 'merge'.",
        }]
        with self.merged(results):
            answer = self.post()
        self.assertEqual(answer["status"], 409)
        message = answer["payload"]["error"]["message"]
        self.assertEqual(message, "Checks failed on #7, so it isn't ready to merge.")
        self.assertNotIn("call", message, "the run's next step is no instruction for a person")

    def test_a_draft_and_running_checks_say_so(self):
        for pr, words in (
            ({"number": 7, "state": "draft"}, "#7 is still a draft, so GitHub won't merge it."),
            ({"number": 7, "state": "open", "checks": "pending"}, "Checks are still running on #7. Try again once they pass."),
        ):
            with self.merged([{"name": "app", "pr": pr, "merged": False, "error": "x"}]):
                answer = self.post()
            self.assertEqual(answer["payload"]["error"]["message"], words)

    def test_githubs_own_refusal_is_passed_on(self):
        results = [{
            "name": "app",
            "pr": {"number": 7, "state": "open", "checks": "success"},
            "merged": False,
            "error": "GitHub won't merge o/r#7: Pull Request is not mergeable.",
        }]
        with self.merged(results):
            answer = self.post()
        self.assertEqual(answer["status"], 409)
        self.assertIn("not mergeable", answer["payload"]["error"]["message"])

    def test_no_open_pull_request_is_ships_own_words(self):
        refusal = ship.ShipError("No open pull request on this session's branch to merge.", 409)
        with mock.patch.object(ship, "merge", side_effect=refusal):
            answer = self.post()
        self.assertEqual(answer["status"], 409)
        self.assertIn("No open pull request", answer["payload"]["error"]["message"])

    def test_an_unknown_method_is_a_bad_request(self):
        with mock.patch.object(ship, "merge", side_effect=ValueError("merge_method must be one of x.")):
            answer = self.post({"merge_method": "nope"})
        self.assertEqual(answer["status"], 400)

    def test_a_session_this_host_does_not_know_merges_nothing(self):
        with mock.patch.object(self.plugin.sessions, "record_for", return_value=None), mock.patch.object(
            ship, "merge"
        ) as merge:
            answer = self.post()
        merge.assert_not_called()
        self.assertEqual(answer["status"], 409)

    def test_info_offers_session_merge(self):
        self.assertIn('"session_merge"', Path(self.plugin.__file__).read_text())


if __name__ == "__main__":
    unittest.main()
