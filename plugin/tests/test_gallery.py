"""The Gallery: the store's index read and trusted only as far as it vouches (gallery.py)."""

from __future__ import annotations

import hashlib
import json
import threading
import unittest
from unittest import mock

from plugin import canvas_transfer, canvases, gallery
from plugin.tests import test_canvases as base

ROOT = "https://store.test/raw"
COMMIT = "a" * 40
VERSION = "9.9.9"


def package(**over) -> dict:
    found = {
        "kind": "gots-canvas",
        "format": 1,
        "requires": {"plugin": "0.129.0"},
        "canvas": {"title": "Habit tracker"},
        "page": {"html": base.DOCUMENT, "tools": []},
        "memory": "Keep it calm.",
        "tests": [],
    }
    found.update(over)
    return found


def entry(raw: bytes, **over) -> dict:
    found = {
        "slug": "habit-tracker",
        "path": f"canvases/habit-tracker/package{canvas_transfer.SUFFIX}",
        "sha256": hashlib.sha256(raw).hexdigest(),
        "size": len(raw),
        "version": "1.0.0",
        "title": "Habit tracker",
        "summary": "Tick off a day.",
        "category": "Personal",
    }
    found.update(over)
    return found


class GalleryTest(unittest.TestCase):
    def setUp(self) -> None:
        base.route_home(self)
        gallery.forget()
        self.addCleanup(gallery.forget)
        self.files: dict = {}
        self.asked: list = []
        patcher = mock.patch.object(gallery, "_get", self.get)
        patcher.start()
        self.addCleanup(patcher.stop)
        rooted = mock.patch.object(gallery, "root", lambda: ROOT)
        rooted.start()
        self.addCleanup(rooted.stop)

    def get(self, url: str, cap: int) -> bytes:
        self.asked.append(url)
        if url not in self.files:
            raise canvases.CanvasError("The Gallery doesn't have that file any more.", 404)
        return self.files[url]

    def publish(self, raw: bytes, **over) -> dict:
        row = entry(raw, **over)
        self.files[f"{ROOT}/main/index.json"] = json.dumps(
            {"format": 1, "commit": COMMIT, "canvases": [row]}
        ).encode()
        self.files[f"{ROOT}/{COMMIT}/{row['path']}"] = raw
        return row

    def test_the_index_keeps_only_entries_whose_path_hash_and_size_it_can_trust(self) -> None:
        good = entry(b"{}")
        rows = [
            good,
            {**good, "slug": "../etc"},
            {**good, "slug": "other", "path": "elsewhere.json"},
            {**good, "slug": "short", "path": "canvases/short/package.gots-canvas.json", "sha256": "x"},
            {**good, "slug": "big", "path": "canvases/big/package.gots-canvas.json", "size": 10**9},
            good,
        ]
        found = gallery.parse_index(
            json.dumps({"format": 1, "commit": COMMIT, "canvases": rows}).encode()
        )
        self.assertEqual([one["slug"] for one in found["canvases"]], ["habit-tracker"])
        self.assertEqual(list(found["pins"]), ["habit-tracker"])

    def test_the_pin_and_the_path_stay_on_the_host(self) -> None:
        self.publish(json.dumps(package()).encode())
        listed = gallery.listing(VERSION)["canvases"][0]
        self.assertNotIn("sha256", listed)
        self.assertNotIn("path", listed)

    def test_a_picture_or_mark_the_store_would_refuse_is_not_listed(self) -> None:
        raw = json.dumps(package()).encode()
        for over in (
            {"image": "data:image/png;base64," + "A" * (canvases.IMAGE_CHARS + 1)},
            {"image": "data:image/svg+xml,<svg/>"},
            {"mark": "x" * (canvases.MARK_CHARS + 1)},
        ):
            gallery.forget()
            self.publish(raw, **over)
            listed = gallery.listing(VERSION)["canvases"][0]
            self.assertIsNone(listed["image"] if "image" in over else listed["mark"])

    def test_a_picture_the_store_takes_is_listed_whole(self) -> None:
        picture = "data:image/png;base64,AAAA"
        self.publish(json.dumps(package()).encode(), image=picture, mark="sprout")
        listed = gallery.listing(VERSION)["canvases"][0]
        self.assertEqual((listed["image"], listed["mark"]), (picture, "sprout"))

    def test_an_index_with_no_pinned_commit_is_refused(self) -> None:
        with self.assertRaises(canvases.CanvasError):
            gallery.parse_index(json.dumps({"format": 1, "canvases": []}).encode())

    def test_the_index_is_read_once_an_hour(self) -> None:
        self.publish(json.dumps(package()).encode())
        gallery.listing(VERSION)
        gallery.listing(VERSION)
        self.assertEqual(len(self.asked), 1)

    def test_an_entry_needing_a_newer_plugin_is_listed_with_what_it_needs_and_refused(self) -> None:
        self.publish(json.dumps(package()).encode(), requires={"plugin": "99.0.0"})
        self.assertEqual(gallery.listing(VERSION)["canvases"][0]["needs"], "99.0.0")
        with self.assertRaises(canvases.CanvasError) as caught:
            gallery.install(self.path, bot_id="bot-1", slug="habit-tracker", plugin_version=VERSION)
        self.assertIn("99.0.0", str(caught.exception))
        self.assertEqual(canvases.listing(self.path), [])

    def test_an_installable_entry_names_no_need(self) -> None:
        self.publish(json.dumps(package()).encode())
        self.assertNotIn("needs", gallery.listing(VERSION)["canvases"][0])

    def test_a_store_that_failed_is_not_asked_again_for_a_while(self) -> None:
        for _ in range(3):
            with self.assertRaises(canvases.CanvasError):
                gallery.listing(VERSION)
        self.assertEqual(len(self.asked), 1)

    def test_callers_meeting_a_cold_cache_share_one_read(self) -> None:
        self.publish(json.dumps(package()).encode())
        threads = [threading.Thread(target=gallery.listing, args=(VERSION,)) for _ in range(5)]
        for one in threads:
            one.start()
        for one in threads:
            one.join()
        self.assertEqual(len(self.asked), 1)

    def test_an_install_makes_a_foreign_canvas_from_the_pinned_bytes(self) -> None:
        self.publish(json.dumps(package()).encode())
        found = gallery.install(self.path, bot_id="bot-1", slug="habit-tracker", plugin_version=VERSION)
        self.assertTrue(found["foreign"])
        self.assertEqual(found["title"], "Habit tracker")
        self.assertIn(f"{ROOT}/{COMMIT}/canvases/habit-tracker/package.gots-canvas.json", self.asked)

    def test_bytes_the_hash_doesnt_vouch_for_install_nothing(self) -> None:
        row = self.publish(json.dumps(package()).encode())
        self.files[f"{ROOT}/{COMMIT}/{row['path']}"] = json.dumps(package(memory="swapped")).encode()
        with self.assertRaises(canvases.CanvasError) as caught:
            gallery.install(self.path, bot_id="bot-1", slug="habit-tracker", plugin_version=VERSION)
        self.assertIn("doesn't match", str(caught.exception))
        self.assertEqual(canvases.listing(self.path), [])

    def test_a_store_canvas_with_data_or_tools_is_refused(self) -> None:
        for over in ({"data": [{"collection": "a", "id": "b", "doc": 1}]},
                     {"page": {"html": base.DOCUMENT, "tools": ["notion.search"]}}):
            gallery.forget()
            self.publish(json.dumps(package(**over)).encode())
            with self.assertRaises(canvases.CanvasError):
                gallery.install(self.path, bot_id="bot-1", slug="habit-tracker", plugin_version=VERSION)

    def test_an_install_reads_the_index_afresh_and_the_package_once(self) -> None:
        self.publish(json.dumps(package()).encode())
        gallery.listing(VERSION)
        gallery.install(self.path, bot_id="bot-1", slug="habit-tracker", plugin_version=VERSION)
        self.assertEqual(len(self.asked), 3)

    def test_a_slug_the_index_doesnt_name_is_a_404(self) -> None:
        self.publish(json.dumps(package()).encode())
        with self.assertRaises(canvases.CanvasError) as caught:
            gallery.install(self.path, bot_id="bot-1", slug="nope", plugin_version=VERSION)
        self.assertEqual(caught.exception.status, 404)

    def test_a_file_that_isnt_a_canvas_is_refused_by_the_import(self) -> None:
        self.publish(json.dumps({"kind": "other"}).encode())
        with self.assertRaises(canvases.CanvasError) as caught:
            gallery.install(self.path, bot_id="bot-1", slug="habit-tracker", plugin_version=VERSION)
        self.assertIn("isn't a Gots canvas", str(caught.exception))


if __name__ == "__main__":
    unittest.main()
