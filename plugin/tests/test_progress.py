"""A long silent tool loop is asked for an update at its bot's own level, and what does and does not
restart the stretch of calls. A run that has a todo list is asked to write it after a stretch of its
own, whatever the bot's level.

Run: python3 -m unittest plugin.tests.test_progress -v
"""

from __future__ import annotations

import json
import sqlite3
import unittest
from pathlib import Path
from typing import Any, Dict, List, Optional

from plugin import progress
from plugin.store import db_path, put_setting
from plugin.tests._helpers import Context, js_constant, temp_hermes_home

SESSION = "gots-abc"
TURN = "turn-1"
AFK_SESSION = "gots-afk-1a2b3c4d5e6f"
CHILD_SESSION = "sess_c0ffee"
FIXTURE = (
    Path(__file__).resolve().parents[2] / "app" / "scripts" / "progress-reminder-fixture.ts"
)

A_LIST = [
    {"id": "1", "content": "Read the code", "status": "completed"},
    {"id": "2", "content": "Change it", "status": "in_progress"},
]


class ProgressTest(unittest.TestCase):
    def setUp(self) -> None:
        progress._calls.clear()
        self.addCleanup(progress._calls.clear)
        self.home = temp_hermes_home(self)
        self.store = db_path(self.home)

    def at(self, level: str) -> None:
        progress.set_level(self.store, level)

    def call(
        self, session: str = SESSION, turn: str = TURN, status: Optional[str] = None
    ) -> Optional[Dict[str, str]]:
        """One tool call as Hermes runs it: the policy hook before it, then the observer with the
        call's status — blocked when this hook refused it, else whatever the caller asked for.
        Hermes sends no status for a call that simply ran."""
        blocked = progress.before_tool(
            tool_name="read_file", args={}, task_id=session, session_id=session, turn_id=turn
        )
        progress.after_tool(
            tool_name="read_file", args={}, task_id=session, session_id=session, turn_id=turn,
            status="blocked" if blocked else status,
        )
        return blocked

    def calls(self, count: int, session: str = SESSION) -> List[Optional[Dict[str, Any]]]:
        return [self.call(session=session) for _ in range(count)]

    def model_call(self, chars: Any, session: str = SESSION, turn: str = TURN) -> None:
        progress.after_model_call(
            session_id=session, task_id=session, turn_id=turn, assistant_content_chars=chars
        )

    def lineage(self, rows: List[tuple]) -> None:
        """Hermes's own store, with the parent links compression and a delegation leave behind."""
        conn = sqlite3.connect(self.home / "state.db")
        conn.execute(
            "CREATE TABLE sessions (id TEXT PRIMARY KEY, parent_session_id TEXT, end_reason TEXT,"
            " model_config TEXT, source TEXT)"
        )
        conn.executemany(
            "INSERT INTO sessions (id, parent_session_id, end_reason, model_config, source)"
            " VALUES (?, ?, ?, ?, ?)",
            rows,
        )
        conn.commit()
        conn.close()

    # The bot's level -------------------------------------------------------

    def test_a_bot_that_chose_nothing_is_asked_at_normal(self) -> None:
        self.assertEqual(progress.level(self.store), progress.DEFAULT_LEVEL)
        self.assertEqual(self.calls(progress.CALLS_BETWEEN["normal"]), [None] * progress.CALLS_BETWEEN["normal"])
        self.assertIsNotNone(self.call())

    def test_a_chatty_bot_is_asked_sooner(self) -> None:
        self.at("chatty")
        sooner = progress.CALLS_BETWEEN["chatty"]
        self.assertEqual(self.calls(sooner), [None] * sooner)
        self.assertIsNotNone(self.call())

    def test_a_quiet_bot_is_asked_later(self) -> None:
        self.at("quiet")
        later = progress.CALLS_BETWEEN["quiet"]
        self.assertEqual(self.calls(later), [None] * later)
        self.assertIsNotNone(self.call())

    def test_the_four_levels_ask_at_the_counts_they_name(self) -> None:
        self.assertEqual(
            progress.CALLS_BETWEEN, {"off": None, "quiet": 50, "normal": 25, "chatty": 10}
        )
        self.assertEqual(progress.LEVELS, ("off", "quiet", "normal", "chatty"))
        self.assertEqual(progress.DEFAULT_LEVEL, "normal")

    def test_an_off_bot_is_never_asked(self) -> None:
        self.at("off")
        self.assertEqual(self.calls(100), [None] * 100)

    def test_a_stretch_spent_while_off_is_answered_once_turned_on(self) -> None:
        # The count runs whether or not anyone is asked, so a bot turned back on mid-run hears about
        # the silence already spent rather than waiting out a fresh twenty.
        self.at("off")
        spent = progress.CALLS_BETWEEN["normal"] + 5
        self.assertEqual(self.calls(spent), [None] * spent)
        self.at("normal")
        self.assertIsNotNone(self.call())

    def test_a_level_changed_mid_stretch_lands_on_the_next_call(self) -> None:
        # Chatty asks after fewer calls than the stretch has already run.
        self.calls(progress.CALLS_BETWEEN["chatty"])
        self.at("chatty")
        self.assertIsNotNone(self.call())
        self.at("quiet")
        self.assertIsNone(self.call())
        self.at("off")
        self.assertIsNone(self.call())

    def test_a_store_from_before_the_four_names_reads_as_chatty(self) -> None:
        # The same ten calls, so a bot that chose Frequent goes on behaving exactly as it did.
        put_setting(self.store, progress.LEVEL_KEY, "frequent")
        self.assertEqual(progress.level(self.store), "chatty")
        self.calls(progress.CALLS_BETWEEN["chatty"])
        self.assertIsNotNone(self.call())

    def test_a_level_an_older_app_sends_is_stored_as_chatty(self) -> None:
        # A second device on a cached build still sends the old name: the same ten calls, so it is
        # accepted and written under the name this host holds rather than refused mid-update.
        self.assertEqual(progress.set_level(self.store, "frequent"), "chatty")
        self.assertEqual(progress.level(self.store), "chatty")

    def test_a_value_the_host_does_not_know_reads_as_normal(self) -> None:
        put_setting(self.store, progress.LEVEL_KEY, "loud")
        self.assertEqual(progress.level(self.store), progress.DEFAULT_LEVEL)

    def test_an_unreadable_store_asks_nothing(self) -> None:
        # The path a store is opened at, holding a directory: the read raises, and the route says so
        # while the hook asks nothing — a failed read must not cost a tool call.
        self.calls(progress.CALLS_BETWEEN["normal"])
        broken = db_path(self.home)
        broken.parent.mkdir(parents=True, exist_ok=True)
        broken.mkdir()
        with self.assertRaises(Exception):
            progress.level(broken)
        self.assertIsNone(self.call())

    def test_an_unknown_level_is_refused_rather_than_stored(self) -> None:
        with self.assertRaises(ValueError):
            progress.set_level(self.store, "shouty")
        self.assertEqual(progress.level(self.store), progress.DEFAULT_LEVEL)

    def test_two_bots_keep_their_own(self) -> None:
        other = temp_hermes_home(self)
        self.at("off")
        progress.set_level(db_path(other), "chatty")
        self.assertEqual(progress.level(self.store), "off")
        self.assertEqual(progress.level(db_path(other)), "chatty")

    def test_the_record_names_the_level(self) -> None:
        self.assertEqual(
            progress.record("chatty"), {"object": progress.OBJECT, "level": "chatty"}
        )

    # The count ------------------------------------------------------------

    def test_the_reminder_asks_for_an_update_without_a_count(self) -> None:
        self.calls(progress.CALLS_BETWEEN["normal"])
        blocked = self.call()
        self.assertEqual(blocked["action"], "block")
        self.assertIn("update", blocked["message"])
        self.assertNotIn(str(progress.CALLS_BETWEEN["normal"]), blocked["message"])

    def test_the_reminder_asks_for_the_todo_list_by_name(self) -> None:
        # A bot told to bring its list up to date without the tool's name goes looking for one.
        self.assertIn("`todo_list`", progress.REMINDER)
        self.assertIn("has fallen behind", progress.REMINDER)

    def test_the_reminder_says_the_reply_is_not_the_turns_last(self) -> None:
        # Text and no tool call is Hermes's final answer; the ordering is the fix (ADR 0073).
        note = progress.REMINDER
        self.assertIn("this is not your last turn", note)
        self.assertLess(note.index("this is not your last turn"), note.index("todo_list"))

    def test_the_reminder_says_it_is_internal(self) -> None:
        # The note is the host talking to the model, so the model is told not to mention it: a bot
        # that announces "I was asked to update you" hands the reader the machinery, not the work.
        self.assertIn("internal", progress.REMINDER)
        self.assertIn("don't mention it", progress.REMINDER)

    def test_the_reminder_opens_with_the_pinned_header(self) -> None:
        # The app recognises the call it lands on by this opening and draws nothing for it, so the
        # header is a shape the plugin owns: one line, colon after it, the app's reader matching it.
        self.assertTrue(progress.REMINDER.startswith(f"{progress.REMINDER_HEADER}:"))
        self.assertNotIn("\n", progress.REMINDER)

    def test_a_model_ignoring_the_reminder_gets_its_tool_back(self) -> None:
        self.calls(progress.CALLS_BETWEEN["normal"])
        self.assertIsNotNone(self.call())
        self.assertIsNone(self.call())

    def test_asking_again_takes_another_full_stretch(self) -> None:
        stretch = progress.CALLS_BETWEEN["normal"]
        self.calls(stretch + 1)
        self.assertEqual(self.calls(stretch), [None] * stretch)
        self.assertIsNotNone(self.call())

    def test_a_call_a_policy_blocked_is_not_counted(self) -> None:
        spent = [self.call(status="blocked") for _ in range(progress.CALLS_BETWEEN["normal"] + 5)]
        self.assertEqual(spent, [None] * len(spent))

    def test_a_reply_with_text_starts_a_new_stretch(self) -> None:
        stretch = progress.CALLS_BETWEEN["normal"]
        self.calls(stretch)
        self.model_call(120)
        self.assertEqual(self.calls(stretch), [None] * stretch)

    def test_a_reply_of_tool_calls_alone_does_not(self) -> None:
        self.calls(progress.CALLS_BETWEEN["normal"])
        self.model_call(0)
        self.assertIsNotNone(self.call())

    def test_a_new_turn_starts_at_zero(self) -> None:
        self.calls(progress.CALLS_BETWEEN["normal"])
        progress.turn_started(session_id=SESSION, turn_id="turn-2")
        self.assertIsNone(self.call(turn="turn-2"))

    def test_a_repeat_turn_start_leaves_a_counted_turn_alone(self) -> None:
        # The reset does not depend on the turn hook firing exactly once: a repeat for a turn that
        # has already counted clears nothing, so the stretch survives it.
        self.calls(progress.CALLS_BETWEEN["normal"])
        progress.turn_started(session_id=SESSION, turn_id=TURN)
        self.assertIsNotNone(self.call())

    def test_two_sessions_are_counted_apart(self) -> None:
        self.calls(progress.CALLS_BETWEEN["normal"])
        self.assertIsNone(self.call(session="gots-other"))

    def test_an_afk_run_follows_the_same_level(self) -> None:
        self.calls(progress.CALLS_BETWEEN["normal"], session=AFK_SESSION)
        self.assertIsNotNone(self.call(session=AFK_SESSION))

    def test_a_session_that_is_not_gots_is_left_alone(self) -> None:
        spent = progress.CALLS_BETWEEN["normal"] + 1
        for session in ("20261029_101500_ab12cd", "sa-k3j9"):
            self.assertEqual(self.calls(spent, session=session), [None] * spent)

    def test_a_compressed_chats_child_is_still_asked_for_an_update(self) -> None:
        # Compression moves a chat onto a child session that carries no prefix: its tool calls
        # are still the chat's, so the chat's user is still owed the update.
        self.lineage([
            ("gots-abc", None, "compression", None, None),
            ("sess_c0ffee", "gots-abc", None, None, None),
        ])
        spent = progress.CALLS_BETWEEN["normal"]
        self.assertEqual(self.calls(spent, session="sess_c0ffee"), [None] * spent)
        self.assertIsNotNone(self.call(session="sess_c0ffee"))

    def test_a_subagents_session_is_left_alone(self) -> None:
        # A delegated child's reply reaches its parent rather than the user, so no reminder,
        # even though the chat that started it is Gots's (its `_delegate_from` stops the walk).
        self.lineage([
            ("gots-abc", None, "compression", None, None),
            ("sess_de1e", "gots-abc", None, '{"_delegate_from": "gots-abc"}', "subagent"),
        ])
        spent = progress.CALLS_BETWEEN["normal"] + 1
        self.assertEqual(self.calls(spent, session="sess_de1e"), [None] * spent)

    def test_the_table_does_not_grow_without_bound(self) -> None:
        for index in range(progress.KEEP_SESSIONS + 10):
            self.call(session=f"gots-{index}")
        self.assertLessEqual(len(progress._calls), progress.KEEP_SESSIONS)

    def test_the_reminder_is_registered_ahead_of_plan_modes_block(self) -> None:
        # Hermes resolves a pre-tool call by the first block a hook returns, so the reminder has to
        # be asked before plan mode's own block or it is never read (the call is refused either way).
        from plugin import register, sessions

        context = Context()
        register(context)
        asked = context.hooks["pre_tool_call"]
        self.assertLess(asked.index(progress.before_tool), asked.index(sessions.before_tool))
        self.assertIn(progress.after_tool, context.hooks["post_tool_call"])


class TodoListTest(unittest.TestCase):
    """A run that has a list is refused its next call once a stretch of calls has gone by without
    writing it, and only until it writes one (ADR 0194)."""

    def setUp(self) -> None:
        for table in (progress._calls, progress._list_calls, progress._list_refusals, progress._has_list):
            table.clear()
            self.addCleanup(table.clear)
        self.home = temp_hermes_home(self)
        self.store = db_path(self.home)
        # Off, so the words' ask never lands in these cases; the two mechanisms are told apart in
        # their own case at Normal.
        progress.set_level(self.store, "off")

    # The chat's own plan ---------------------------------------------------

    def tables(self) -> sqlite3.Connection:
        conn = sqlite3.connect(self.home / "state.db")
        conn.execute(
            "CREATE TABLE IF NOT EXISTS sessions (id TEXT PRIMARY KEY, parent_session_id TEXT,"
            " end_reason TEXT, model_config TEXT, source TEXT)"
        )
        conn.execute(
            "CREATE TABLE IF NOT EXISTS messages (id INTEGER PRIMARY KEY AUTOINCREMENT,"
            " session_id TEXT, role TEXT, content TEXT, tool_name TEXT)"
        )
        return conn

    def plant(self, session: str = SESSION, todos: Optional[List[Dict[str, Any]]] = None) -> None:
        """A chat that already has a list: the row Hermes writes for a todo call."""
        conn = self.tables()
        conn.execute("INSERT OR IGNORE INTO sessions (id) VALUES (?)", (session,))
        conn.execute(
            "INSERT INTO messages (session_id, role, content, tool_name)"
            " VALUES (?, 'tool', ?, 'todo_list')",
            (session, json.dumps({"revision": 1, "todos": A_LIST if todos is None else todos})),
        )
        conn.commit()
        conn.close()

    def compress(self, parent: str, child: str) -> None:
        conn = self.tables()
        conn.execute(
            "INSERT OR REPLACE INTO sessions (id, end_reason) VALUES (?, 'compression')", (parent,)
        )
        conn.execute(
            "INSERT OR REPLACE INTO sessions (id, parent_session_id) VALUES (?, ?)", (child, parent)
        )
        conn.commit()
        conn.close()

    # One call --------------------------------------------------------------

    def call(
        self, tool: str = "read_file", session: str = SESSION, turn: str = TURN,
        result: Any = None, status: Optional[str] = None,
    ) -> Optional[Dict[str, str]]:
        blocked = progress.before_tool(
            tool_name=tool, args={}, task_id=session, session_id=session, turn_id=turn
        )
        progress.after_tool(
            tool_name=tool, args={}, result="{}" if result is None else result, task_id=session,
            session_id=session, turn_id=turn, status="blocked" if blocked else status,
        )
        return blocked

    def spend(self, count: int = progress.CALLS_BETWEEN_LIST, session: str = SESSION,
              turn: str = TURN) -> None:
        for _ in range(count):
            self.assertIsNone(self.call(session=session, turn=turn))

    def write(self, todos: List[Dict[str, Any]] = A_LIST, session: str = SESSION,
              turn: str = TURN) -> Optional[Dict[str, str]]:
        return self.call(
            tool="todo_list", session=session, turn=turn,
            result=json.dumps({"revision": 2, "todos": todos}),
        )

    # The stretch -----------------------------------------------------------

    def test_a_run_with_a_list_is_asked_to_write_it_after_the_interval(self) -> None:
        self.plant()
        self.spend()
        blocked = self.call()
        self.assertEqual(blocked, {"action": "block", "message": progress.LIST_REMINDER})
        self.assertIn("`todo_list`", blocked["message"])

    def test_a_run_with_no_list_is_never_asked(self) -> None:
        # Nothing to keep current: an unplanned run is not told to invent a plan.
        for _ in range(progress.CALLS_BETWEEN_LIST + 10):
            self.assertIsNone(self.call())

    def test_writing_the_list_starts_the_stretch_over(self) -> None:
        self.plant()
        self.spend()
        self.assertIsNotNone(self.call())
        self.assertIsNone(self.write())
        self.spend()
        self.assertIsNotNone(self.call())

    def test_a_list_written_during_the_run_counts_without_the_store(self) -> None:
        # The write in this process is the answer, whether or not the chat had one before it.
        self.assertIsNone(self.write())
        self.spend()
        self.assertIsNotNone(self.call())

    def test_clearing_the_list_stops_the_ask(self) -> None:
        # An empty write is a plan cleared, not a list to keep current.
        self.plant()
        self.assertIsNone(self.write(todos=[]))
        for _ in range(progress.CALLS_BETWEEN_LIST + 10):
            self.assertIsNone(self.call())

    def test_the_ask_gives_the_tool_back_after_three_refusals(self) -> None:
        # A model that won't write its list loses the ask, never the run.
        self.plant()
        self.spend()
        for _ in range(progress.MAX_LIST_REFUSALS):
            self.assertIsNotNone(self.call())
        self.assertIsNone(self.call())
        # The stretch started over on the call that was let through: it is the first of the new one.
        self.assertEqual(progress._list_calls[SESSION][TURN], 1)
        self.spend(progress.CALLS_BETWEEN_LIST - 1)
        self.assertIsNotNone(self.call())

    def test_a_blocked_call_is_not_counted(self) -> None:
        # A refusal is not work: the stretch stands still while it is asked.
        self.plant()
        self.spend()
        for _ in range(progress.MAX_LIST_REFUSALS):
            self.assertIsNotNone(self.call())
        self.assertEqual(progress._list_calls[SESSION][TURN], progress.CALLS_BETWEEN_LIST)

    def test_the_list_call_itself_is_never_refused(self) -> None:
        self.plant()
        self.spend()
        self.assertIsNone(self.write())

    def test_a_new_turn_starts_at_zero(self) -> None:
        self.plant()
        self.spend()
        progress.turn_started(session_id=SESSION, turn_id="turn-2")
        self.assertIsNone(self.call(turn="turn-2"))

    def test_a_repeat_turn_start_leaves_a_spent_stretch_alone(self) -> None:
        self.plant()
        self.spend()
        progress.turn_started(session_id=SESSION, turn_id=TURN)
        self.assertIsNotNone(self.call())

    def test_two_sessions_are_counted_apart(self) -> None:
        self.plant()
        self.spend()
        self.assertIsNone(self.call(session="gots-other"))

    def test_an_afk_run_follows_the_same_rule(self) -> None:
        self.plant(session=AFK_SESSION)
        self.spend(session=AFK_SESSION)
        self.assertIsNotNone(self.call(session=AFK_SESSION))

    def test_a_session_that_is_not_gots_is_left_alone(self) -> None:
        self.plant(session="20261029_101500_ab12cd")
        for _ in range(progress.CALLS_BETWEEN_LIST + 1):
            self.assertIsNone(self.call(session="20261029_101500_ab12cd"))

    def test_a_compressed_chats_list_is_found_through_its_ancestor(self) -> None:
        # Compression moves the chat onto a child session; the plan written before it is still the
        # chat's.
        self.plant()
        self.compress(SESSION, CHILD_SESSION)
        self.spend(session=CHILD_SESSION)
        self.assertIsNotNone(self.call(session=CHILD_SESSION))

    def test_an_unreadable_store_asks_nothing(self) -> None:
        (self.home / "state.db").mkdir()
        for _ in range(progress.CALLS_BETWEEN_LIST + 5):
            self.assertIsNone(self.call())

    def test_a_quiet_bot_is_still_asked_for_its_list(self) -> None:
        # The level says how much the bot talks; the plan is read at every level (ADR 0194).
        progress.set_level(self.store, "quiet")
        self.plant()
        self.spend()
        self.assertIsNotNone(self.call())

    def test_at_normal_the_words_ask_comes_before_the_lists(self) -> None:
        # Two counts land on the same call; the first block wins, and the list's ask is next.
        progress.set_level(self.store, "normal")
        self.plant()
        self.spend()
        self.assertEqual(self.call(), {"action": "block", "message": progress.REMINDER})
        self.assertEqual(self.call(), {"action": "block", "message": progress.LIST_REMINDER})

    # The note --------------------------------------------------------------

    def test_the_list_note_opens_with_the_pinned_header(self) -> None:
        # The app draws nothing for the call a reminder refuses by this opening alone, so the list's
        # note wears it too (ADR 0194).
        self.assertTrue(progress.LIST_REMINDER.startswith(f"{progress.REMINDER_HEADER}:"))
        self.assertNotIn("\n", progress.LIST_REMINDER)

    def test_the_list_note_names_the_tool_and_the_turn(self) -> None:
        note = progress.LIST_REMINDER
        self.assertIn("`todo_list`", note)
        self.assertIn("then make this tool call again", note)
        self.assertIn("this is not your last turn", note)
        self.assertIn("internal", note)
        self.assertIn("don't mention it", note)

    def test_the_list_note_carries_no_count(self) -> None:
        self.assertNotIn(str(progress.CALLS_BETWEEN_LIST), progress.LIST_REMINDER)

    def test_the_interval_is_the_hosts_and_fixed(self) -> None:
        # Not a setting: the level is about words, and the list is read at every level.
        self.assertEqual(progress.CALLS_BETWEEN_LIST, 25)
        self.assertEqual(progress.MAX_LIST_REFUSALS, 3)


class FixtureTest(unittest.TestCase):
    """The app's own copy of the note, held to the plugin's."""

    def test_the_fixture_holds_the_note_word_for_word(self) -> None:
        # The device's developer view draws this note and nine app assertions compare against it, so a
        # stale copy proves round-tripping of text no host writes.
        self.assertEqual(js_constant(FIXTURE.read_text(), "NOTE"), progress.REMINDER)


if __name__ == "__main__":
    unittest.main()
