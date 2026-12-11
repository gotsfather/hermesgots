"""A read status kept on the host that holds the item: the table, the batch route's merge rule, and
the chat list's copy of a chat's read.

Run: python3 -m unittest plugin.tests.test_reads -v
"""

from __future__ import annotations

import tempfile
import unittest
from pathlib import Path

from plugin import chats, reads
from plugin.store import db_path


class ReadTable(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)
        self.path = db_path(Path(self.tmp.name))

    def test_a_moment_only_moves_forward(self):
        reads.merge(self.path, [{"id": "chat-1", "kind": "chat", "at": 200}])
        reads.merge(self.path, [{"id": "chat-1", "kind": "chat", "at": 100}])
        self.assertEqual(reads.read(self.path)["reads"][0]["at"], 200)

    def test_a_batch_keeps_every_item_and_answers_what_it_took(self):
        took = reads.merge(
            self.path,
            [
                {"id": "chat-1", "kind": "chat", "at": 200},
                {"id": "mission-1", "kind": "mission", "at": 300},
            ],
        )
        self.assertEqual({row["id"] for row in took}, {"chat-1", "mission-1"})
        kept = {row["id"]: row for row in reads.read(self.path)["reads"]}
        self.assertEqual(kept["mission-1"]["kind"], "mission")
        self.assertEqual(kept["mission-1"]["at"], 300)

    def test_a_batch_with_nothing_later_writes_nothing(self):
        reads.merge(self.path, [{"id": "chat-1", "kind": "chat", "at": 200}])
        cursor = reads.read(self.path)["next"]
        self.assertEqual(reads.merge(self.path, [{"id": "chat-1", "kind": "chat", "at": 200}]), [])
        self.assertEqual(reads.read(self.path, cursor)["reads"], [])

    def test_since_answers_a_row_written_later_whatever_its_moment(self):
        # A device handing over the statuses it held writes an old moment after this host has
        # already answered a newer one. The cursor follows the write, not the moment, or the row
        # would be invisible to every device that had pulled past it.
        reads.merge(self.path, [{"id": "chat-2", "kind": "chat", "at": 900}])
        cursor = reads.read(self.path)["next"]
        reads.merge(self.path, [{"id": "chat-1", "kind": "chat", "at": 50}])
        pulled = reads.read(self.path, cursor)["reads"]
        self.assertEqual([row["id"] for row in pulled], ["chat-1"])

    def test_a_batch_naming_an_unusable_id_is_refused_whole(self):
        with self.assertRaises(reads.InvalidReads):
            reads.merge(
                self.path,
                [
                    {"id": "chat-1", "kind": "chat", "at": 200},
                    {"id": "", "kind": "chat", "at": 300},
                ],
            )
        self.assertEqual(reads.read(self.path)["reads"], [])

    def test_a_kind_the_plugin_does_not_know_is_kept(self):
        # The app ships ahead of a plugin, so a kind this build has never heard of is stored rather
        # than refused, and the row still answers its moment.
        reads.merge(self.path, [{"id": "thing-1", "kind": "later_kind", "at": 10}])
        self.assertEqual(reads.read(self.path)["reads"][0]["kind"], "later_kind")


class ChatsCarryTheirRead(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)
        self.path = db_path(Path(self.tmp.name))

    def test_the_list_answers_a_chats_read(self):
        records = chats.merge(self.path, {"chat-1": {"at": 5, "value": {"title": "One"}}})
        reads.merge(self.path, [{"id": "chat-1", "kind": "chat", "at": 700}])
        laid = chats.carrying_reads(records, {"chat-1": 700})
        self.assertEqual(laid["chat-1"]["value"]["readAt"], 700)
        self.assertEqual(laid["chat-1"]["value"]["title"], "One")

    def test_a_chat_never_read_carries_no_field(self):
        records = chats.merge(self.path, {"chat-1": {"at": 5, "value": {"title": "One"}}})
        laid = chats.carrying_reads(records, {})
        self.assertNotIn("readAt", laid["chat-1"]["value"])

    def test_the_later_of_the_record_and_the_table_stands(self):
        records = chats.merge(self.path, {"chat-1": {"at": 5, "value": {"readAt": 900}}})
        laid = chats.carrying_reads(records, {"chat-1": 700})
        self.assertEqual(laid["chat-1"]["value"]["readAt"], 900)

    def test_a_record_is_not_rewritten_by_the_projection(self):
        # The field is laid over an answer, never into the store: the store's record is what a device
        # merges back, and a read belongs to the table.
        chats.merge(self.path, {"chat-1": {"at": 5, "value": {"title": "One"}}})
        reads.merge(self.path, [{"id": "chat-1", "kind": "chat", "at": 700}])
        laid = chats.carrying_reads(chats.read(self.path), {"chat-1": 700})
        self.assertNotIn("readAt", chats.read(self.path)["chat-1"]["value"])
        self.assertEqual(laid["chat-1"]["value"]["readAt"], 700)
