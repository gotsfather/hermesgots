"""The mode a session records when the start names none: the plugin's own default, Auto.

A start that names a mode still records that one, so the default only answers for a session
nothing chose for.

Run: python3 -m unittest plugin.tests.test_session_mode -v
"""

from __future__ import annotations

import tempfile
import unittest
from pathlib import Path
from types import SimpleNamespace
from unittest import mock

from plugin import sessions
from plugin.store import db_path
from plugin.tests._helpers import stub_projects_db


class SessionModeTest(unittest.TestCase):
    def setUp(self) -> None:
        self.tmp = tempfile.TemporaryDirectory()
        self.home = Path(self.tmp.name)
        self.db = db_path(self.home)
        self.made: list[str] = []
        self.primary = self.folder("gots", primary=True)
        self.project = SimpleNamespace(id="p1", archived=False, folders=[self.primary])
        # _project reads projects.db, and the stub answers only when the file it names exists.
        (self.home / "projects.db").write_bytes(b"")
        for patcher in (
            stub_projects_db([self.project]),
            mock.patch.object(sessions, "_repo_name", lambda root: Path(root).name),
            mock.patch.object(sessions, "_create_worktree", self.make_tree),
        ):
            patcher.start()
            self.addCleanup(patcher.stop)

    def tearDown(self) -> None:
        self.tmp.cleanup()

    def folder(self, name: str, primary: bool = False) -> SimpleNamespace:
        path = self.home / name
        (path / ".git").mkdir(parents=True)
        return SimpleNamespace(path=str(path), is_primary=primary)

    def make_tree(self, root: str, name: str, auth: object = None) -> dict:
        tree = Path(root) / ".worktrees" / name
        tree.mkdir(parents=True)
        self.made.append(root)
        return {"path": str(tree), "branch": f"hermes/{name}"}

    def ensure(self, session_id: str, mode: object = None) -> dict:
        return sessions.ensure(self.db, self.home, session_id, "p1", None, mode)

    def test_a_session_started_with_no_mode_records_auto(self) -> None:
        record = self.ensure("gots-1")
        self.assertEqual(record["mode"], "auto")

    def test_a_start_that_names_a_mode_keeps_it(self) -> None:
        record = self.ensure("gots-1", mode="accept_edits")
        self.assertEqual(record["mode"], "accept_edits")


if __name__ == "__main__":
    unittest.main()
