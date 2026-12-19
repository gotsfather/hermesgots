"""A session's pull requests are GitHub's answer for its branch, whoever opened them.

The host records nothing about a pull request it did not open itself: a run that shipped through
``gh``, or that pushed and had GitHub make one, is read back by the same lookup the tool's own ships
are. So the read asks for the branch and for nothing about who opened it, and it lists every state,
because a merged one is still the session's history (ADR 0292).
"""

import unittest
import urllib.parse
from pathlib import Path
from unittest.mock import patch

from plugin import github


def pr_row(number, title="Add the library tab"):
    """A pulls-list row as GitHub answers one, with nothing in it naming a tool."""
    return {
        "number": number,
        "title": title,
        "html_url": f"https://github.com/mock-user/gots/pull/{number}",
        "state": "open",
        "draft": False,
        "merged_at": None,
        "head": {"sha": f"sha{number}", "label": "hermes/x"},
    }


class PrAttributionTests(unittest.TestCase):
    def setUp(self):
        github._pr_cache.clear()
        github._pr_failed.clear()
        self.addCleanup(github._pr_cache.clear)
        self.addCleanup(github._pr_failed.clear)
        for one in (
            patch.object(github, "origin_repo", return_value="mock-user/gots"),
            patch.object(github, "token", return_value=(None, None)),
        ):
            one.start()
            self.addCleanup(one.stop)

    def _serve(self, rows, asked):
        """``_get`` answering a branch's pulls and their checks, and recording each path asked for."""

        def get(path, auth):
            asked.append(path)
            if "/check-runs" in path or path.endswith("/status"):
                return {"check_runs": [], "total_count": 0}
            return rows

        return patch.object(github, "_get", get)

    def test_the_read_asks_github_for_the_branch_alone(self):
        asked = []
        with self._serve([], asked):
            github.pull_requests(Path("/fake/home"), "/repo", "hermes/x")
        self.assertTrue(asked, "the read asks GitHub rather than a record of its own")
        query = urllib.parse.parse_qs(urllib.parse.urlsplit("https://api.github.com" + asked[0]).query)
        self.assertEqual(query["head"], ["mock-user:hermes/x"], "the session's branch, and its owner")
        self.assertEqual(
            set(query),
            {"head", "state", "per_page"},
            "no author, no label, no mark: nothing may narrow the read to what the tool opened",
        )
        self.assertEqual(query["state"], ["all"], "a merged pull request is still the session's history")

    def test_a_pull_request_the_host_never_recorded_is_the_sessions(self):
        asked = []
        with self._serve([pr_row(31)], asked):
            found = github.pull_requests(Path("/fake/home"), "/repo", "hermes/x")
        self.assertEqual([pr["number"] for pr in found], [31], "GitHub's list is the session's list")
        self.assertEqual(found[0]["url"], "https://github.com/mock-user/gots/pull/31")
        self.assertEqual(found[0]["state"], "open")
