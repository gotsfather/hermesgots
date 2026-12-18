"""A routine's answer written into a chat as the bot's own message, once, and held while it is busy."""

import tempfile
import unittest
from pathlib import Path

from plugin import routine_row
from plugin.store import connect, db_path

JOB = "job-1"
RUN = "local-run-1"
SESSION = "local-main"
TEXT = "The tide turns at 06:40."


class FakeHost:
    """Hermes's session store at the boundary the write uses: one transcript, and the lease guard.

    ``refuse`` is a chat whose turn lease is held: core's writer raises rather than writing into a
    transcript a turn is appending to.
    """

    def __init__(self) -> None:
        self.rows = []
        self.refuse = False
        self.sessions = []

    def get_messages(self, session_id, include_ancestors=False):
        return list(self.rows)

    def append_message(self, session_id, role, content=None, display_kind=None,
                       display_metadata=None, **kwargs):
        if self.refuse:
            raise RuntimeError("turn lease held")
        self.sessions.append(session_id)
        self.rows.append({"session_id": session_id, "role": role, "content": content,
                          "display_kind": display_kind, "display_metadata": display_metadata})
        return len(self.rows)


class Row(unittest.TestCase):
    def setUp(self) -> None:
        self.tmp = tempfile.TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)
        self.home = Path(self.tmp.name)
        self.path = db_path(self.home)
        connect(self.path).close()
        self.host = FakeHost()

    def _write(self):
        return routine_row.write(SESSION, TEXT, JOB, RUN, self.host)

    def test_the_write_adds_an_assistant_row_marked_as_a_routines(self) -> None:
        self.assertEqual(self._write(), routine_row.WRITTEN)
        self.assertEqual(len(self.host.rows), 1)
        row = self.host.rows[0]
        self.assertEqual(row["session_id"], SESSION)
        self.assertEqual(row["role"], "assistant", "the bot's own message, not the user's")
        self.assertEqual(row["display_kind"], routine_row.DISPLAY_KIND)
        self.assertEqual(row["content"], TEXT)
        self.assertEqual(row["display_metadata"]["routine"], routine_row.key_of(JOB, RUN))

    def test_a_second_write_of_one_execution_adds_no_second_row(self) -> None:
        self.assertEqual(self._write(), routine_row.WRITTEN)
        self.assertEqual(self._write(), routine_row.EXISTS)
        self.assertEqual(len(self.host.rows), 1)

    def test_a_chat_whose_turn_is_live_holds_the_row(self) -> None:
        self.host.refuse = True
        self.assertEqual(self._write(), routine_row.HELD)
        self.assertEqual(self.host.rows, [])
        routine_row.hold(self.path, SESSION, TEXT, JOB, RUN)
        self.assertEqual([row["key"] for row in routine_row.held(self.path)],
                         [routine_row.key_of(JOB, RUN)])
        # The turn ends, and the tick writes what was held.
        self.host.refuse = False
        self.assertEqual(routine_row.drain(self.path, self.host), 1)
        self.assertEqual(len(self.host.rows), 1)
        self.assertEqual(routine_row.held(self.path), [], "the queue is empty once it landed")

    def test_a_row_the_chat_never_takes_is_dropped_after_its_attempts(self) -> None:
        self.host.refuse = True
        routine_row.hold(self.path, SESSION, TEXT, JOB, RUN)
        for _ in range(routine_row.MAX_ATTEMPTS):
            routine_row.drain(self.path, self.host)
        self.assertEqual(routine_row.held(self.path), [], "a row nothing can take is not kept for ever")

    def test_a_transcript_that_already_holds_the_row_is_left_alone(self) -> None:
        self.host.rows = [{"display_kind": routine_row.DISPLAY_KIND,
                           "display_metadata": {"routine": routine_row.key_of(JOB, RUN)}}]
        self.assertEqual(self._write(), routine_row.EXISTS)
        self.assertEqual(len(self.host.rows), 1)


if __name__ == "__main__":
    unittest.main()
