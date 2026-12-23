"""Canvas widgets: versioned storage, sandbox scan, loopback bridge, host render, and cache routes.

Run: python3 -m unittest plugin.tests.test_canvas_widgets -v
"""

from __future__ import annotations

import asyncio
import contextvars
import hashlib
import json
import sqlite3
import threading
import time
import unittest
import urllib.error
import urllib.request
from pathlib import Path
from types import SimpleNamespace
from unittest import mock

import plugin
from plugin import canvas_checks, canvas_widgets, canvases, chats, page_calls
from plugin.store import SCHEMA_VERSION, connect, db_path
from plugin.tests._helpers import (
    BOT,
    FakeWeb,
    RouteAdapter,
    bot_scope,
    FakePage,
    plant_chromium,
    plant_pages,
    route,
    take_chromium_away,
    temp_hermes_home,
    wire,
)

PROMPT = "A live focus timer canvas with a companion home-screen widget"
BODY = {
    "input": [{"role": "user", "content": PROMPT}],
    "provider": "anthropic",
    "model": "claude-opus-5-5",
}

PAGE = """<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8">
    <title>Focus</title>
    <meta name="viewport" content="width=device-width, initial-scale=1">
  </head>
  <body><h1>Focus</h1></body>
</html>
"""

WIDGET_HTML = """<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8">
    <title>Focus Widget</title>
    <meta name="viewport" content="width=device-width, initial-scale=1">
  </head>
  <body>
    <div id="widget-card">Ready</div>
    <script>
      if (window.canvas && window.canvas.widgetReady) {
        window.canvas.widgetReady();
      }
    </script>
  </body>
</html>
"""

WIDGET_HTML_V2 = WIDGET_HTML.replace(">Ready<", ">Updated<")

PNG_BYTES = b"\x89PNG\r\n\x1a\n" + b"\x00\x00\x00\rIHDRfake-png-payload-bytes"
PNG_BYTES_V2 = b"\x89PNG\r\n\x1a\n" + b"\x00\x00\x00\rIHDRsecond-png-payload"



def _store(case: unittest.TestCase) -> tuple[Path, Path]:
    home = temp_hermes_home(case)
    return db_path(home), home


def _make_canvas(path: Path) -> str:
    return canvases.create(
        path,
        request_profile="default",
        bot_id="bot-1",
        prompt=PROMPT,
        body=BODY,
    )["id"]


def _http_json(
    method: str,
    url: str,
    body: dict | list | bytes | None = None,
    headers: dict[str, str] | None = None,
) -> tuple[int, dict | None, bytes, dict[str, str]]:
    data: bytes | None
    req_headers = dict(headers or {})
    if isinstance(body, (dict, list)):
        data = json.dumps(body).encode("utf-8")
        req_headers.setdefault("Content-Type", "application/json")
    else:
        data = body
    req = urllib.request.Request(url, data=data, headers=req_headers, method=method)
    try:
        with urllib.request.urlopen(req, timeout=5) as resp:
            raw = resp.read()
            parsed = json.loads(raw.decode("utf-8")) if raw.lstrip().startswith(b"{") else None
            return resp.status, parsed, raw, dict(resp.headers)
    except urllib.error.HTTPError as exc:
        raw = exc.read()
        parsed = json.loads(raw.decode("utf-8")) if raw.lstrip().startswith(b"{") else None
        return exc.code, parsed, raw, dict(exc.headers)


class WidgetLayoutTextTest(unittest.TestCase):
    def test_text_limits_match_utf16_renderers(self) -> None:
        from plugin.widget_layout import validate
        import copy
        layout = {"version":1,"title":"😀"*32,"accent":"teal","blocks":[
            {"type":"metric","label":"😀"*24,"suffix":"😀"*6,"value":"😀"*80},
            {"type":"list","label":"Names","collection":"😀"*64,"field":"name","limit":2}]}
        self.assertEqual(validate(layout),layout)
        for block,field in ((None,"title"),(0,"label"),(0,"suffix"),(0,"value"),(1,"collection")):
            bad = copy.deepcopy(layout)
            target = bad if block is None else bad["blocks"][block]
            target[field] += "😀"
            with self.assertRaises(ValueError):
                validate(bad)


class SchemaV94Test(unittest.TestCase):
    def test_fresh_store_creates_v94_widget_columns_and_render_table(self) -> None:
        path, _home = _store(self)
        conn = connect(path)
        try:
            self.assertEqual(conn.execute("PRAGMA user_version").fetchone()[0], SCHEMA_VERSION)
            cols = {row[1] for row in conn.execute("PRAGMA table_info(canvas_versions)")}
            self.assertIn("widget_html", cols)
            self.assertIn("widget_meta", cols)
            render_cols = {
                row[1] for row in conn.execute("PRAGMA table_info(canvas_widget_renders)")
            }
            self.assertEqual(
                render_cols,
                {
                    "canvas_id",
                    "size",
                    "mode",
                    "version",
                    "etag",
                    "rendered_at",
                    "stale",
                    "file_path",
                    "last_error",
                },
            )
        finally:
            conn.close()

    def test_v93_store_upgrades_cleanly_keeping_existing_canvases(self) -> None:
        path, _home = _store(self)
        connect(path).close()

        raw = sqlite3.connect(path)
        try:
            raw.execute("DROP TABLE canvas_widget_renders")
            raw.execute("ALTER TABLE canvas_versions DROP COLUMN widget_html")
            raw.execute("ALTER TABLE canvas_versions DROP COLUMN widget_meta")
            raw.execute(
                "INSERT INTO canvases (id, title, session_id, chat_id, version, at, created_at)"
                " VALUES ('c1', 'Old', 'gots-chat-1', 'chat-1', 1, 10, 10)"
            )
            raw.execute(
                "INSERT INTO canvas_versions (canvas_id, version, html, tools, at)"
                " VALUES ('c1', 1, ?, '[]', 10)",
                (PAGE,),
            )
            raw.execute("PRAGMA user_version = 93")
            raw.commit()
        finally:
            raw.close()

        conn = connect(path)
        try:
            self.assertEqual(conn.execute("PRAGMA user_version").fetchone()[0], SCHEMA_VERSION)
            cols = {row[1] for row in conn.execute("PRAGMA table_info(canvas_versions)")}
            self.assertIn("widget_html", cols)
            self.assertIn("widget_meta", cols)
            tables = {
                row[0]
                for row in conn.execute(
                    "SELECT name FROM sqlite_master WHERE type = 'table'"
                )
            }
            self.assertIn("canvas_widget_renders", tables)
        finally:
            conn.close()

        got = canvases.record(path, "c1")
        self.assertIsNotNone(got)
        assert got is not None
        self.assertFalse(got["has_widget"])
        self.assertIsNone(got["widget"])


class WidgetStorageTest(unittest.TestCase):
    def setUp(self) -> None:
        self.path, self.home = _store(self)
        self.canvas_id = _make_canvas(self.path)

    def test_canvas_without_widget_reports_false_and_none(self) -> None:
        written = canvases.write(self.path, self.canvas_id, PAGE)
        self.assertFalse(written["has_widget"])
        self.assertIsNone(written["widget"])
        self.assertNotIn("widget_html", written)

        rec = canvases.record(self.path, self.canvas_id)
        assert rec is not None
        self.assertFalse(rec["has_widget"])
        self.assertIsNone(rec["widget"])

        listed = canvases.listing(self.path)
        self.assertEqual(len(listed), 1)
        self.assertFalse(listed[0]["has_widget"])
        self.assertIsNone(listed[0]["widget"])
        self.assertIsNone(canvases.widget_source(self.path, self.canvas_id)["widget_html"])

    def test_write_with_widget_exposes_metadata_and_source(self) -> None:
        meta = {"sizes": ["2x2", "4x2"], "default_size": "2x2", "refresh_minutes": 45}
        written = canvases.write(
            self.path,
            self.canvas_id,
            PAGE,
            widget_html=WIDGET_HTML,
            widget_meta=meta,
        )
        self.assertTrue(written["has_widget"])
        self.assertEqual(written["widget"], meta)
        self.assertEqual(written["widget_html"], WIDGET_HTML)
        self.assertEqual(written["widget_meta"], meta)

        rec = canvases.record(self.path, self.canvas_id)
        assert rec is not None
        self.assertTrue(rec["has_widget"])
        self.assertEqual(rec["widget"], meta)

        listed = canvases.listing(self.path)
        self.assertEqual(len(listed), 1)
        self.assertTrue(listed[0]["has_widget"])
        self.assertEqual(listed[0]["widget"], meta)

        src = canvases.widget_source(self.path, self.canvas_id)
        assert src is not None
        self.assertEqual(src["widget_html"], WIDGET_HTML)
        self.assertEqual(src["widget_meta"], meta)
        self.assertEqual(src["version"], written["version"])

    def test_scan_widget_enforces_size_cap_document_completeness_and_sandbox(self) -> None:
        pad = "a" * (canvases.WIDGET_MAX_BYTES + 100)
        oversized = WIDGET_HTML.replace("Ready", pad)
        with self.assertRaises(canvases.CanvasError) as big_err:
            canvases.scan_widget(oversized)
        self.assertEqual(big_err.exception.status, 400)
        self.assertIn("128 KB", str(big_err.exception))

        with self.assertRaises(canvases.CanvasError):
            canvases.scan_widget(WIDGET_HTML.replace("Ready", "ghp_" + "a" * 36))

        with self.assertRaises(canvases.CanvasError):
            canvases.scan_widget("<div>incomplete</div>")

        with self.assertRaises(canvases.CanvasError):
            canvases.scan_widget(
                WIDGET_HTML.replace(
                    "</body>", '<script src="https://evil.example/a.js"></script></body>'
                )
            )

        with self.assertRaises(canvases.CanvasError):
            canvases.scan_widget(
                WIDGET_HTML.replace("</body>", '<iframe src="about:blank"></iframe></body>')
            )

    def test_check_widget_meta_validates_bounds_and_defaults(self) -> None:
        self.assertEqual(
            canvases.check_widget_meta(None),
            {"sizes": ["2x2", "4x2", "4x4"], "default_size": "4x2", "refresh_minutes": 30},
        )
        self.assertEqual(
            canvases.check_widget_meta({"sizes": ["4x4", "4x4"]}),
            {"sizes": ["4x4"], "default_size": "4x4", "refresh_minutes": 30},
        )
        self.assertEqual(
            canvases.check_widget_meta({"refresh_minutes": 0})["refresh_minutes"], 0
        )
        self.assertEqual(
            canvases.check_widget_meta({"refresh_minutes": 15})["refresh_minutes"], 15
        )
        self.assertEqual(
            canvases.check_widget_meta({"refresh_minutes": 1440})["refresh_minutes"], 1440
        )

        for bad in (
            "not-a-dict",
            {"sizes": []},
            {"sizes": ["3x3"]},
            {"sizes": ["2x2"], "default_size": "4x4"},
            {"default_size": "huge"},
            {"refresh_minutes": True},
            {"refresh_minutes": 14},
            {"refresh_minutes": 1441},
            {"refresh_minutes": -5},
        ):
            with self.subTest(bad=bad):
                with self.assertRaises(canvases.CanvasError):
                    canvases.check_widget_meta(bad)

    def test_rejects_widget_fields_smuggling_and_meta_without_document(self) -> None:
        for bad_key in ("widget_html", "widget_meta"):
            with self.assertRaises(canvases.CanvasError):
                canvases.write(
                    self.path,
                    self.canvas_id,
                    PAGE,
                    fields={bad_key: "smuggled"},
                )

        with self.assertRaises(canvases.CanvasError) as meta_err:
            canvases.write(
                self.path,
                self.canvas_id,
                PAGE,
                widget_meta={"sizes": ["2x2"]},
            )
        self.assertIn("widget document", str(meta_err.exception))

    def test_carry_forward_meta_only_update_clear_and_undo_restore(self) -> None:
        # v1: main page + widget
        canvases.write(
            self.path,
            self.canvas_id,
            PAGE,
            widget_html=WIDGET_HTML,
            widget_meta={"sizes": ["2x2", "4x2"], "default_size": "2x2", "refresh_minutes": 15},
        )
        # v2: edit page omitting widget -> carries widget + meta forward
        edited = canvases.edit(
            self.path,
            self.canvas_id,
            [{"find": "<h1>Focus</h1>", "replace": "<h1>Focus 2</h1>"}],
        )
        self.assertTrue(edited["has_widget"])
        self.assertEqual(edited["widget_html"], WIDGET_HTML)
        self.assertEqual(edited["widget"]["refresh_minutes"], 15)

        # v3: edit page updating metadata only -> keeps existing widget_html
        re_meta = canvases.edit(
            self.path,
            self.canvas_id,
            [{"find": "<h1>Focus 2</h1>", "replace": "<h1>Focus 3</h1>"}],
            widget_meta={"sizes": ["4x4"], "default_size": "4x4", "refresh_minutes": 60},
        )
        self.assertTrue(re_meta["has_widget"])
        self.assertEqual(re_meta["widget_html"], WIDGET_HTML)
        self.assertEqual(re_meta["widget"]["sizes"], ["4x4"])
        self.assertEqual(re_meta["widget"]["refresh_minutes"], 60)

        # v4: clear widget with empty string
        cleared = canvases.write(self.path, self.canvas_id, PAGE, widget_html="")
        self.assertFalse(cleared["has_widget"])
        self.assertIsNone(cleared["widget"])
        self.assertNotIn("widget_html", cleared)
        self.assertIsNone(canvases.widget_source(self.path, self.canvas_id)["widget_html"])

        # v5: undo restores v3's widget + meta
        undone = canvases.undo(self.path, self.canvas_id)
        self.assertTrue(undone["has_widget"])
        self.assertEqual(undone["widget_html"], WIDGET_HTML)
        self.assertEqual(undone["widget"]["sizes"], ["4x4"])

        # v6: restore v4 (no widget) clears again
        restored = canvases.restore(self.path, self.canvas_id, 4)
        self.assertFalse(restored["has_widget"])
        self.assertIsNone(restored["widget"])

    def _seed_fresh_render_row(self) -> Path:
        widgets_dir = canvases.folder_of(self.home, self.canvas_id) / canvases.WIDGETS_DIR
        widgets_dir.mkdir(parents=True, exist_ok=True)
        png_file = widgets_dir / "4x2-light.png"
        png_file.write_bytes(PNG_BYTES)
        conn = connect(self.path)
        try:
            ver = canvases.record(self.path, self.canvas_id)["version"]
            conn.execute(
                """INSERT INTO canvas_widget_renders
                   (canvas_id, size, mode, version, etag, rendered_at, stale, file_path, last_error)
                   VALUES (?, '4x2', 'light', ?, 'etag1', ?, 0, ?, NULL)
                   ON CONFLICT(canvas_id, size, mode)
                   DO UPDATE SET stale = 0, version = excluded.version, file_path = excluded.file_path""",
                (self.canvas_id, ver, int(time.time() * 1000), str(png_file)),
            )
        finally:
            conn.close()
        return png_file

    def _is_stale(self) -> int:
        conn = connect(self.path)
        try:
            row = conn.execute(
                "SELECT stale FROM canvas_widget_renders"
                " WHERE canvas_id = ? AND size = '4x2' AND mode = 'light'",
                (self.canvas_id,),
            ).fetchone()
            assert row is not None
            return int(row[0])
        finally:
            conn.close()

    def test_mutations_mark_cached_renders_stale_and_delete_cleans_up(self) -> None:
        canvases.write(
            self.path,
            self.canvas_id,
            PAGE,
            tools=["files.search"],
            widget_html=WIDGET_HTML,
        )
        png_file = self._seed_fresh_render_row()
        # _folder_bytes excludes the widgets cache directory.
        folder = canvases.folder_of(self.home, self.canvas_id)
        self.assertEqual(canvases._folder_bytes(folder, "nothing"), 0)

        canvases.put_doc(self.path, self.canvas_id, "tasks", "t1", {"done": False})
        self.assertEqual(self._is_stale(), 1)

        self._seed_fresh_render_row()
        canvases.put_docs(
            self.path,
            self.canvas_id,
            [("tasks", "t2", json.dumps({"done": True}))],
        )
        self.assertEqual(self._is_stale(), 1)

        self._seed_fresh_render_row()
        canvases.remove_doc(self.path, self.canvas_id, "tasks", "missing")
        self.assertEqual(self._is_stale(), 0)
        canvases.remove_doc(self.path, self.canvas_id, "tasks", "t1")
        self.assertEqual(self._is_stale(), 1)

        self._seed_fresh_render_row()
        canvases.grant(self.path, self.canvas_id, "files.search", True)
        self.assertEqual(self._is_stale(), 1)

        conn = connect(self.path)
        try:
            conn.execute("UPDATE canvases SET foreign_page = 1 WHERE id = ?", (self.canvas_id,))
        finally:
            conn.close()
        self._seed_fresh_render_row()
        canvases.update(self.path, self.canvas_id, {"foreign": False})
        self.assertEqual(self._is_stale(), 1)

        self._seed_fresh_render_row()
        canvases.write(self.path, self.canvas_id, PAGE, widget_html=WIDGET_HTML_V2)
        self.assertEqual(self._is_stale(), 1)

        self._seed_fresh_render_row()
        canvases.restore(self.path, self.canvas_id, 1)
        self.assertEqual(self._is_stale(), 1)

        canvases.delete(self.path, self.canvas_id, home=self.home)
        self.assertFalse(png_file.exists())
        conn = connect(self.path)
        try:
            count = conn.execute(
                "SELECT COUNT(*) FROM canvas_widget_renders WHERE canvas_id = ?",
                (self.canvas_id,),
            ).fetchone()[0]
            self.assertEqual(count, 0)
        finally:
            conn.close()


class LoopbackBridgeTest(unittest.TestCase):
    def setUp(self) -> None:
        self.path, self.home = _store(self)
        self.canvas_id = _make_canvas(self.path)
        canvases.write(
            self.path,
            self.canvas_id,
            PAGE,
            tools=["files.search", "notes.read", "calendar.list"],
            widget_html=WIDGET_HTML,
        )
        canvases.put_doc(self.path, self.canvas_id, "items", "i1", {"name": "alpha", "count": 5})
        canvases.put_doc(self.path, self.canvas_id, "items", "i2", {"name": "beta", "count": 10})

    def test_auth_harness_read_only_guards_and_rate_cap(self) -> None:
        seen_bot_values: list[str] = []

        async def run() -> None:
            loop = asyncio.get_running_loop()

            async def call_fn(body: dict) -> dict:
                seen_bot_values.append(BOT.get())
                return {"echo": body["shape"], "bot": BOT.get()}

            with bot_scope("bot-widget-ctx"):
                ctx = contextvars.copy_context()
                bridge = canvas_widgets._LoopbackBridge(
                    b"<!doctype html><title>H</title>",
                    call_fn,
                    loop,
                    ctx,
                )
            with bridge:
                # GET harness requires matching token path
                st, err, raw, _ = await asyncio.to_thread(
                    _http_json, "GET", f"http://127.0.0.1:{bridge.port}/wrong/harness.html"
                )
                self.assertEqual(st, 403)
                assert err is not None
                self.assertEqual(err["error"]["code"], "forbidden")

                st, _, raw, headers = await asyncio.to_thread(
                    _http_json, "GET", bridge.harness_url
                )
                self.assertEqual(st, 200)
                self.assertEqual(raw, b"<!doctype html><title>H</title>")
                self.assertEqual(headers.get("Cache-Control"), "no-store")

                # POST requires both valid URL token AND X-Gots-Widget-Token
                st, err, _, _ = await asyncio.to_thread(
                    _http_json,
                    "POST",
                    bridge.call_url,
                    {"shape": "sessions"},
                    {"X-Gots-Widget-Token": "wrong"},
                )
                self.assertEqual(st, 403)

                # Read-only enforcement on write=True intent (data shape rules live in page_calls)
                st, err, _, _ = await asyncio.to_thread(
                    _http_json,
                    "POST",
                    bridge.call_url,
                    {"shape": "files.search", "args": {}, "write": True},
                    {"X-Gots-Widget-Token": bridge.token},
                )
                self.assertEqual(st, 403)
                assert err is not None
                self.assertEqual(err["error"]["code"], "read_only")

                # ContextVar propagation across bridge -> asyncio loop
                st, ok, _, _ = await asyncio.to_thread(
                    _http_json,
                    "POST",
                    bridge.call_url,
                    {"shape": "sessions", "args": {}, "write": False},
                    {"X-Gots-Widget-Token": bridge.token},
                )
                self.assertEqual(st, 200)
                assert ok is not None
                self.assertEqual(ok["result"], {"echo": "sessions", "bot": "bot-widget-ctx"})
                self.assertEqual(seen_bot_values, ["bot-widget-ctx"])

                # Per-render call cap: 1 call made above, remaining MAX_CALLS_PER_RENDER - 1 pass, next is 429
                for _ in range(canvas_widgets.MAX_CALLS_PER_RENDER - 1):
                    st, _, _, _ = await asyncio.to_thread(
                        _http_json,
                        "POST",
                        bridge.call_url,
                        {"shape": "sessions", "args": {}},
                        {"X-Gots-Widget-Token": bridge.token},
                    )
                    self.assertEqual(st, 200)

                st, err, _, _ = await asyncio.to_thread(
                    _http_json,
                    "POST",
                    bridge.call_url,
                    {"shape": "sessions", "args": {}},
                    {"X-Gots-Widget-Token": bridge.token},
                )
                self.assertEqual(st, 429)
                assert err is not None
                self.assertEqual(err["error"]["code"], "too_many_calls")

        asyncio.run(run())

    def test_bridge_enforces_query_foreign_host_consent_and_mcp_grants(self) -> None:
        canvases.grant(self.path, self.canvas_id, "files.search", True)
        canvases.grant(self.path, self.canvas_id, "notes.read", False)
        mcp_mock = mock.Mock(return_value={"files": ["todo.md"]})

        async def read_sessions(_args: dict) -> dict:
            return {"sessions": [{"id": "s1"}]}

        async def run() -> None:
            loop = asyncio.get_running_loop()

            async def call_fn(body: dict) -> object:
                return await page_calls.answer(
                    body,
                    reads={"sessions": read_sessions},
                    own={"data.query": lambda args: canvases.data_query(self.path, self.canvas_id, args)},
                    may_call=lambda tool: canvases.may_call(self.path, self.canvas_id, tool),
                    may_read=lambda shape: canvases.may_read(self.path, self.canvas_id, shape),
                )

            with (
                mock.patch.object(page_calls.mcp_call, "call", mcp_mock),
                canvas_widgets._LoopbackBridge(
                    b"<html/>", call_fn, loop, contextvars.copy_context()
                ) as bridge,
            ):
                tok = {"X-Gots-Widget-Token": bridge.token}

                # data.query works read-only
                st, ok, _, _ = await asyncio.to_thread(
                    _http_json,
                    "POST",
                    bridge.call_url,
                    {
                        "shape": "data.query",
                        "args": {
                            "collection": "items",
                            "where": [{"field": "count", "op": "gt", "value": 6}],
                        },
                    },
                    tok,
                )
                self.assertEqual(st, 200)
                assert ok is not None
                self.assertEqual([r["id"] for r in ok["result"]["documents"]], ["i2"])

                # Bot-authored canvas reads host shape without grant
                st, ok, _, _ = await asyncio.to_thread(
                    _http_json,
                    "POST",
                    bridge.call_url,
                    {"shape": "sessions", "args": {}},
                    tok,
                )
                self.assertEqual(st, 200)
                assert ok is not None
                self.assertEqual(ok["result"]["sessions"], [{"id": "s1"}])

                for shape, expected_code in (
                    ("undeclared.tool", "not_declared"),
                    ("calendar.list", "consent_required"),
                    ("notes.read", "denied"),
                ):
                    st, err, _, _ = await asyncio.to_thread(
                        _http_json,
                        "POST",
                        bridge.call_url,
                        {"shape": shape, "args": {}},
                        tok,
                    )
                    self.assertEqual(st, 403)
                    assert err is not None
                    self.assertEqual(err["error"]["code"], expected_code)

                # Granted tool succeeds without prompting
                st, ok, _, _ = await asyncio.to_thread(
                    _http_json,
                    "POST",
                    bridge.call_url,
                    {"shape": "files.search", "args": {"q": "todo"}},
                    tok,
                )
                self.assertEqual(st, 200)
                assert ok is not None
                self.assertEqual(ok["result"], {"files": ["todo.md"]})
                mcp_mock.assert_called_once()

                # Foreign canvas requires host.sessions grant before answering sessions
                conn = connect(self.path)
                try:
                    conn.execute(
                        "UPDATE canvases SET foreign_page = 1 WHERE id = ?", (self.canvas_id,)
                    )
                finally:
                    conn.close()

                st, err, _, _ = await asyncio.to_thread(
                    _http_json,
                    "POST",
                    bridge.call_url,
                    {"shape": "sessions", "args": {}},
                    tok,
                )
                self.assertEqual(st, 403)
                assert err is not None
                self.assertEqual(err["error"]["code"], "consent_required")

                canvases.grant(self.path, self.canvas_id, "host.sessions", True)
                st, ok, _, _ = await asyncio.to_thread(
                    _http_json,
                    "POST",
                    bridge.call_url,
                    {"shape": "sessions", "args": {}},
                    tok,
                )
                self.assertEqual(st, 200)
                assert ok is not None
                self.assertEqual(ok["result"]["sessions"], [{"id": "s1"}])

        asyncio.run(run())


class WidgetRenderAndRouteTest(unittest.TestCase):
    def setUp(self) -> None:
        self.home = temp_hermes_home(self)
        self.path = db_path(self.home)
        self.app = wire(self, RouteAdapter())
        self.canvas_id = _make_canvas(self.path)
        canvases.write(
            self.path,
            self.canvas_id,
            PAGE,
            tools=["files.search"],
            widget_html=WIDGET_HTML,
        )
        canvases.put_doc(self.path, self.canvas_id, "items", "i1", {"title": "Focus"})
        # Ensure a deterministic harness file exists even if tests run in isolation.
        self.harness_file = self.home / "test-harness.html"
        self.harness_file.write_text("<!doctype html><title>Harness</title>", encoding="utf-8")

    def _call(
        self,
        path: str,
        method: str = "GET",
        *,
        query: dict[str, str] | None = None,
        headers: dict[str, str] | None = None,
        body: bytes = b"",
        json_body: object = None,
        **match: str,
    ) -> object:
        request = FakeWeb.Request()
        request.match_info = match
        request.query = dict(query or {})
        request.headers = dict(headers or {})
        request.body = body
        if json_body is not None:
            request.json = mock.AsyncMock(return_value=json_body)
        return asyncio.run(route(self.app, plugin.PREFIX + path, method)(request))

    def _plant_widget_exec(
        self,
        png_data: bytes = PNG_BYTES,
        *,
        on_request=None,
        fail_result: BaseException | None = None,
    ) -> tuple[list[dict], mock._patch]:
        calls: list[dict] = []

        def fake_draw(harness_url, request, output_path, key, timeout_s):
            width, height = canvases.WIDGET_VIEWPORTS[key.size]
            calls.append(
                {
                    "harness_url": harness_url,
                    "timeout_s": timeout_s,
                    "request": request,
                    "mode": key.mode,
                    "width": width,
                    "height": height,
                    "output": Path(output_path),
                }
            )
            if on_request is not None:
                on_request(request)
            if fail_result is not None:
                raise fail_result
            Path(output_path).parent.mkdir(parents=True, exist_ok=True)
            Path(output_path).write_bytes(png_data)

        return calls, mock.patch.object(canvas_widgets, "_draw", fake_draw)

    def test_info_feature_and_widget_reason_follow_availability(self) -> None:
        with plant_chromium(), mock.patch.object(
            canvas_checks, "HARNESS", self.harness_file
        ):
            payload = self._call("/info")["payload"]
            self.assertIn(canvas_widgets.FEATURE, payload["features"])
            self.assertIsNone(payload["widget_reason"])

        with take_chromium_away(), mock.patch.object(
            canvas_checks, "HARNESS", self.harness_file
        ):
            payload = self._call("/info")["payload"]
            self.assertNotIn(canvas_widgets.FEATURE, payload["features"])
            self.assertIsInstance(payload["widget_reason"], str)
            self.assertTrue(payload["widget_reason"])

        missing_harness = self.home / "no-such-harness.html"
        with plant_chromium(), mock.patch.object(
            canvas_checks, "HARNESS", missing_harness
        ):
            payload = self._call("/info")["payload"]
            self.assertNotIn(canvas_widgets.FEATURE, payload["features"])
            self.assertEqual(payload["widget_reason"], canvas_checks.NO_HARNESS)

    def test_local_source_without_chromium_is_atomic_and_has_no_raster_call(self) -> None:
        layout = {"version": 1, "title": "Focus", "accent": "teal", "blocks": [
            {"type": "metric", "label": "Items", "value": {"op": "count", "collection": "items"}},
        ]}
        written = canvases.write(self.path, self.canvas_id, PAGE, widget_html=WIDGET_HTML,
                                 widget_meta={"layout": layout, "refresh_minutes": 30})
        with take_chromium_away(), mock.patch.object(canvas_widgets, "_draw") as draw:
            resp = self._call("/canvases/{canvas_id}/widget/source", canvas_id=self.canvas_id)
            source = resp["payload"]["widget"]
            self.assertEqual(source["version"], written["version"])
            self.assertEqual(source["widget"]["layout"], layout)
            self.assertEqual(source["documents"][0]["id"], "i1")
            self.assertEqual(source["documents"][0]["doc"], {})
            self.assertFalse(source["partial"])
            self.assertEqual(source["html"], WIDGET_HTML)
            self.assertFalse(source["whole"])
            # An app that draws the HTML itself needs the fields the layout never names.
            whole = canvases.widget_payload(self.path, self.canvas_id, True)
            self.assertTrue(whole["whole"])
            self.assertNotEqual(whole["documents"][0]["doc"], {})
            asked = self._call("/canvases/{canvas_id}/widget/source", canvas_id=self.canvas_id,
                               query={"data": "whole"})
            self.assertEqual(asked["payload"]["widget"]["documents"], whole["documents"])
            draw.assert_not_called()
        for bad in ({"version": 2}, {**layout,"blocks": [{"type":"script","label":"bad"}]},
                    {**layout,"blocks": [{"type":"metric","label":"bad","value":{"op":"tool","collection":"items"}}]}):
            with self.assertRaises(canvases.CanvasError):
                canvases.check_widget_meta({"layout": bad})
        # Refresh changes do not discard the versioned layout.
        canvases.update(self.path, self.canvas_id, {"widget_refresh_minutes": 60})
        self.assertEqual(canvases.widget_payload(self.path,self.canvas_id)["widget"]["layout"],layout)

    def test_render_route_returns_png_caches_honors_if_none_match_and_runs_live_bridge(self) -> None:
        bridge_answers: list[tuple[int, dict | None]] = []

        def probe_bridge(req: dict) -> None:
            st, payload, _, _ = _http_json(
                "POST",
                req["callUrl"],
                {"shape": "data.query", "args": {"collection": "items"}},
                {"X-Gots-Widget-Token": req["callToken"]},
            )
            bridge_answers.append((st, payload))
            st2, payload2, _, _ = _http_json(
                "POST",
                req["callUrl"],
                {"shape": "sessions", "args": {}},
                {"X-Gots-Widget-Token": req["callToken"]},
            )
            bridge_answers.append((st2, payload2))

        exec_calls, layer_patch = self._plant_widget_exec(PNG_BYTES, on_request=probe_bridge)
        expected_etag = hashlib.sha256(PNG_BYTES).hexdigest()[:16]

        with (
            plant_chromium(),
            mock.patch.object(canvas_checks, "HARNESS", self.harness_file),
            mock.patch.object(chats, "summaries", return_value=[{"id": "c1", "title": "Main"}]),
            layer_patch,
        ):
            # 1. Cold render -> 200 PNG with ETag + live loopback calls
            resp = self._call(
                "/canvases/{canvas_id}/widget/render",
                query={"size": "2x2", "mode": "dark"},
                canvas_id=self.canvas_id,
            )
            self.assertEqual(resp.status, 200)
            self.assertEqual(resp.extra.get("content_type"), "image/png")
            self.assertEqual(resp.body, PNG_BYTES)
            self.assertEqual(resp.headers["ETag"], f'"{expected_etag}"')
            self.assertEqual(resp.headers["X-Widget-Version"], "1")
            self.assertEqual(resp.headers["Cache-Control"], "no-cache")
            self.assertTrue(resp.headers["X-Widget-Rendered-At"].isdigit())

            self.assertEqual(len(exec_calls), 1)
            self.assertTrue(exec_calls[0]["harness_url"].startswith("http://127.0.0.1:"))
            self.assertTrue(exec_calls[0]["harness_url"].endswith("/harness.html"))
            self.assertLessEqual(exec_calls[0]["timeout_s"], canvas_widgets.RENDER_TIMEOUT_S)
            self.assertEqual(exec_calls[0]["mode"], "dark")
            self.assertEqual((exec_calls[0]["width"], exec_calls[0]["height"]), (170, 170))
            self.assertEqual(bridge_answers[0][0], 200)
            self.assertEqual(bridge_answers[0][1]["result"]["documents"][0]["id"], "i1")
            self.assertEqual(bridge_answers[1][0], 200)
            self.assertEqual(bridge_answers[1][1]["result"]["sessions"], [{"id": "c1", "title": "Main"}])

            # 2. Warm cache hit skips browser_exec
            resp2 = self._call(
                "/canvases/{canvas_id}/widget/render",
                query={"size": "2x2", "mode": "dark"},
                canvas_id=self.canvas_id,
            )
            self.assertEqual(resp2.status, 200)
            self.assertEqual(resp2.body, PNG_BYTES)
            self.assertEqual(len(exec_calls), 1)

            # 3. If-None-Match variants -> 304 without body or re-render
            for header in (
                f'"{expected_etag}"',
                expected_etag,
                f'W/"{expected_etag}"',
                "*",
                f'"other", "{expected_etag}"',
            ):
                with self.subTest(inm=header):
                    r304 = self._call(
                        "/canvases/{canvas_id}/widget/render",
                        query={"size": "2x2", "mode": "dark"},
                        headers={"If-None-Match": header},
                        canvas_id=self.canvas_id,
                    )
                    self.assertEqual(r304.status, 304)
                    self.assertIsNone(r304.body)
                    self.assertEqual(r304.headers["ETag"], f'"{expected_etag}"')
            self.assertEqual(len(exec_calls), 1)

            # Non-matching If-None-Match -> 200 PNG
            r200 = self._call(
                "/canvases/{canvas_id}/widget/render",
                query={"size": "2x2", "mode": "dark"},
                headers={"If-None-Match": '"stale-etag"'},
                canvas_id=self.canvas_id,
            )
            self.assertEqual(r200.status, 200)
            self.assertEqual(r200.body, PNG_BYTES)

            # 4. Data change marks stale and triggers re-render on next GET
            canvases.put_doc(self.path, self.canvas_id, "items", "i2", {"title": "Next"})
            resp_after_data = self._call(
                "/canvases/{canvas_id}/widget/render",
                query={"size": "2x2", "mode": "dark"},
                canvas_id=self.canvas_id,
            )
            self.assertEqual(resp_after_data.status, 200)
            self.assertEqual(len(exec_calls), 2)

            # 5. Version bump triggers re-render
            canvases.write(self.path, self.canvas_id, PAGE, widget_html=WIDGET_HTML_V2)
            resp_v2 = self._call(
                "/canvases/{canvas_id}/widget/render",
                query={"size": "2x2", "mode": "dark"},
                canvas_id=self.canvas_id,
            )
            self.assertEqual(resp_v2.headers["X-Widget-Version"], "2")
            self.assertEqual(len(exec_calls), 3)

            # 6. TTL expiry re-renders
            old_ms = int((time.time() - 3600) * 1000)
            conn = connect(self.path)
            try:
                conn.execute(
                    "UPDATE canvas_widget_renders SET rendered_at = ?"
                    " WHERE canvas_id = ? AND size = '2x2' AND mode = 'dark'",
                    (old_ms, self.canvas_id),
                )
            finally:
                conn.close()
            self._call(
                "/canvases/{canvas_id}/widget/render",
                query={"size": "2x2", "mode": "dark"},
                canvas_id=self.canvas_id,
            )
            self.assertEqual(len(exec_calls), 4)

            # 7. POST /widget/refresh forces immediate render even when fresh
            refreshed = self._call(
                "/canvases/{canvas_id}/widget/refresh",
                "POST",
                body=json.dumps({"size": "4x4", "mode": "light"}).encode("utf-8"),
                canvas_id=self.canvas_id,
            )
            self.assertEqual(refreshed["status"], 200)
            self.assertEqual(refreshed["payload"]["object"], "gots.canvas.widget.render")
            self.assertEqual(refreshed["payload"]["size"], "4x4")
            self.assertEqual(refreshed["payload"]["mode"], "light")
            self.assertEqual(len(exec_calls), 5)

            # Empty POST /widget/refresh body uses default_size + light
            refreshed_default = self._call(
                "/canvases/{canvas_id}/widget/refresh",
                "POST",
                body=b"",
                canvas_id=self.canvas_id,
            )
            self.assertEqual(refreshed_default["status"], 200)
            self.assertEqual(refreshed_default["payload"]["size"], "4x2")
            self.assertEqual(refreshed_default["payload"]["mode"], "light")
            self.assertEqual(len(exec_calls), 6)

    def test_manual_refresh_metadata_never_expires_on_age(self) -> None:
        canvases.write(
            self.path,
            self.canvas_id,
            PAGE,
            widget_html=WIDGET_HTML,
            widget_meta={"refresh_minutes": 0},
        )
        exec_calls, layer_patch = self._plant_widget_exec(PNG_BYTES)
        with (
            plant_chromium(),
            mock.patch.object(canvas_checks, "HARNESS", self.harness_file),
            layer_patch,
        ):
            r1 = asyncio.run(canvas_widgets.render(self.path, self.home, self.canvas_id))
            self.assertFalse(r1.from_cache)
            conn = connect(self.path)
            try:
                conn.execute(
                    "UPDATE canvas_widget_renders SET rendered_at = 1 WHERE canvas_id = ?",
                    (self.canvas_id,),
                )
            finally:
                conn.close()
            r2 = asyncio.run(canvas_widgets.render(self.path, self.home, self.canvas_id))
            self.assertTrue(r2.from_cache)
            self.assertEqual(len(exec_calls), 1)

    def test_rate_limit_guard_and_cache_path_containment(self) -> None:
        exec_calls, layer_patch = self._plant_widget_exec(PNG_BYTES)
        with (
            plant_chromium(),
            mock.patch.object(canvas_checks, "HARNESS", self.harness_file),
            layer_patch,
        ):
            r1 = asyncio.run(canvas_widgets.render(self.path, self.home, self.canvas_id))
            self.assertFalse(r1.from_cache)
            self.assertEqual(len(exec_calls), 1)

            # When TTL would have expired (refresh_minutes=1, age=90s) but age < MIN_RENDER_INTERVAL_S
            # and same version + not stale, rate_limited still serves from cache.
            src = canvases.widget_source(self.path, self.canvas_id)
            assert src is not None
            patched_src = {**src, "widget_meta": {**src["widget_meta"], "refresh_minutes": 1}}
            with (
                mock.patch.object(canvas_widgets, "MIN_RENDER_INTERVAL_S", 120),
                mock.patch.object(canvases, "widget_source", return_value=patched_src),
            ):
                conn = connect(self.path)
                try:
                    conn.execute(
                        "UPDATE canvas_widget_renders SET rendered_at = ? WHERE canvas_id = ?",
                        (int((time.time() - 90) * 1000), self.canvas_id),
                    )
                finally:
                    conn.close()
                r_rate_limited = asyncio.run(
                    canvas_widgets.render(self.path, self.home, self.canvas_id)
                )
                self.assertTrue(r_rate_limited.from_cache)
                self.assertEqual(len(exec_calls), 1)

                # Once past MIN_RENDER_INTERVAL_S (150s > 120s), expired TTL triggers re-render.
                conn = connect(self.path)
                try:
                    conn.execute(
                        "UPDATE canvas_widget_renders SET rendered_at = ? WHERE canvas_id = ?",
                        (int((time.time() - 150) * 1000), self.canvas_id),
                    )
                finally:
                    conn.close()
                r_expired = asyncio.run(
                    canvas_widgets.render(self.path, self.home, self.canvas_id)
                )
                self.assertFalse(r_expired.from_cache)
                self.assertEqual(len(exec_calls), 2)

            # A DB file_path pointing outside the canvas's widgets/ dir is never read from cache.
            outside = self.home / "outside.png"
            outside.write_bytes(PNG_BYTES_V2)
            conn = connect(self.path)
            try:
                conn.execute(
                    "UPDATE canvas_widget_renders SET file_path = ?, stale = 0 WHERE canvas_id = ?",
                    (str(outside), self.canvas_id),
                )
            finally:
                conn.close()
            r_contained = asyncio.run(canvas_widgets.render(self.path, self.home, self.canvas_id))
            self.assertFalse(r_contained.from_cache)
            self.assertEqual(r_contained.png, PNG_BYTES)
            self.assertEqual(len(exec_calls), 3)

    def test_render_route_draws_the_launcher_cell_in_the_phone_palette(self) -> None:
        drawn: list[tuple] = []

        def fake_draw(harness_url, request, output_path, key, timeout_s):
            drawn.append((key, request))
            Path(output_path).parent.mkdir(parents=True, exist_ok=True)
            Path(output_path).write_bytes(PNG_BYTES)

        tokens = json.dumps({"background": "oklch(0 0 0)", "card": "oklch(0.145 0 0)"})
        with (
            plant_chromium(),
            mock.patch.object(canvas_checks, "HARNESS", self.harness_file),
            mock.patch.object(canvas_widgets, "_draw", fake_draw),
        ):
            query = {"size": "4x4", "mode": "dark", "width": "340", "height": "412", "scale": "2.75"}
            resp = self._call(
                "/canvases/{canvas_id}/widget/render",
                query={**query, "tokens": tokens},
                canvas_id=self.canvas_id,
            )
            self.assertEqual(resp.status, 200)
            key, request = drawn[0]
            self.assertEqual((key.fit.width, key.fit.height, key.fit.scale), (340, 412, 2.75))
            self.assertEqual(request["size"], "4x4")
            self.assertEqual(request["tokens"], {"background": "oklch(0 0 0)", "card": "oklch(0.145 0 0)"})
            # The same cell is a cache hit; the size class alone is a render of its own.
            self._call(
                "/canvases/{canvas_id}/widget/render",
                query={**query, "tokens": tokens},
                canvas_id=self.canvas_id,
            )
            self.assertEqual(len(drawn), 1)
            self._call(
                "/canvases/{canvas_id}/widget/render",
                query={"size": "4x4", "mode": "dark"},
                canvas_id=self.canvas_id,
            )
            self.assertEqual(len(drawn), 2)
            self.assertIsNone(drawn[1][0].fit)
            self.assertNotIn("tokens", drawn[1][1])

            bad = self._call(
                "/canvases/{canvas_id}/widget/render",
                query={"size": "4x4", "width": "5", "height": "412"},
                canvas_id=self.canvas_id,
            )
            self.assertEqual(bad["status"], 400)

    def test_concurrent_renders_coalesce_into_single_browser_exec(self) -> None:
        entered = threading.Event()
        release = threading.Event()
        exec_count = 0

        def slow_draw(harness_url, request, output_path, key, timeout_s):
            nonlocal exec_count
            exec_count += 1
            entered.set()
            self.assertTrue(release.wait(timeout=5))
            Path(output_path).parent.mkdir(parents=True, exist_ok=True)
            Path(output_path).write_bytes(PNG_BYTES)

        async def run() -> list[canvas_widgets.RenderResult]:
            t1 = asyncio.create_task(canvas_widgets.render(self.path, self.home, self.canvas_id))
            t2 = asyncio.create_task(canvas_widgets.render(self.path, self.home, self.canvas_id))
            t3 = asyncio.create_task(canvas_widgets.render(self.path, self.home, self.canvas_id))
            await asyncio.to_thread(entered.wait, 5)
            release.set()
            return await asyncio.gather(t1, t2, t3)

        with (
            plant_chromium(),
            mock.patch.object(canvas_checks, "HARNESS", self.harness_file),
            mock.patch.object(canvas_widgets, "_draw", slow_draw),
        ):
            results = asyncio.run(run())

        self.assertEqual(exec_count, 1)
        self.assertEqual({r.etag for r in results}, {results[0].etag})
        self.assertEqual({r.png for r in results}, {PNG_BYTES})

    def test_route_errors_and_failed_render_tracking(self) -> None:
        # 404 unknown canvas
        res_unknown = self._call("/canvases/{canvas_id}/widget/render", canvas_id="no-canvas")
        self.assertEqual(res_unknown["status"], 404)

        # 404 canvas without widget
        bare_id = _make_canvas(self.path)
        canvases.write(self.path, bare_id, PAGE)
        res_no_widget = self._call("/canvases/{canvas_id}/widget/render", canvas_id=bare_id)
        self.assertEqual(res_no_widget["status"], 404)
        self.assertEqual(res_no_widget["payload"]["error"]["code"], "no_widget")

        # 400 invalid size & mode
        res_bad_size = self._call(
            "/canvases/{canvas_id}/widget/render",
            query={"size": "3x3"},
            canvas_id=self.canvas_id,
        )
        self.assertEqual(res_bad_size["status"], 400)
        self.assertEqual(res_bad_size["payload"]["error"]["code"], "invalid_size")

        res_bad_mode = self._call(
            "/canvases/{canvas_id}/widget/render",
            query={"mode": "sepia"},
            canvas_id=self.canvas_id,
        )
        self.assertEqual(res_bad_mode["status"], 400)
        self.assertEqual(res_bad_mode["payload"]["error"]["code"], "invalid_mode")

        # 400 invalid JSON on POST refresh
        res_bad_json = self._call(
            "/canvases/{canvas_id}/widget/refresh",
            "POST",
            body=b"{not-json",
            canvas_id=self.canvas_id,
        )
        self.assertEqual(res_bad_json["status"], 400)

        res_non_obj = self._call(
            "/canvases/{canvas_id}/widget/refresh",
            "POST",
            body=b"[]",
            canvas_id=self.canvas_id,
        )
        self.assertEqual(res_non_obj["status"], 400)

        # 503 when Chromium or harness missing
        with take_chromium_away(), mock.patch.object(
            canvas_checks, "HARNESS", self.harness_file
        ):
            res_unavail = self._call(
                "/canvases/{canvas_id}/widget/render", canvas_id=self.canvas_id
            )
            self.assertEqual(res_unavail["status"], 503)
            self.assertEqual(res_unavail["payload"]["error"]["code"], "widget_unavailable")

        # First render succeeds so cache row exists, then a forced refresh fails -> records last_error
        _, ok_patch = self._plant_widget_exec(PNG_BYTES)
        with (
            plant_chromium(),
            mock.patch.object(canvas_checks, "HARNESS", self.harness_file),
            ok_patch,
        ):
            ok_resp = self._call("/canvases/{canvas_id}/widget/render", canvas_id=self.canvas_id)
            self.assertEqual(ok_resp.status, 200)

        _, fail_patch = self._plant_widget_exec(fail_result=RuntimeError("browser crashed"))
        with (
            plant_chromium(),
            mock.patch.object(canvas_checks, "HARNESS", self.harness_file),
            fail_patch,
        ):
            res_failed = self._call(
                "/canvases/{canvas_id}/widget/refresh",
                "POST",
                body=b"{}",
                canvas_id=self.canvas_id,
            )
            self.assertEqual(res_failed["status"], 502)
            self.assertEqual(res_failed["payload"]["error"]["code"], "widget_render_failed")

        conn = connect(self.path)
        try:
            err_msg = conn.execute(
                "SELECT last_error FROM canvas_widget_renders"
                " WHERE canvas_id = ? AND size = '4x2' AND mode = 'light'",
                (self.canvas_id,),
            ).fetchone()[0]
            self.assertIn("browser crashed", err_msg)
        finally:
            conn.close()

        # Non-PNG output is refused 502
        _, corrupt_patch = self._plant_widget_exec(b"not-a-png-file")
        with (
            plant_chromium(),
            mock.patch.object(canvas_checks, "HARNESS", self.harness_file),
            corrupt_patch,
        ):
            res_corrupt = self._call(
                "/canvases/{canvas_id}/widget/refresh",
                "POST",
                body=json.dumps({"size": "2x2", "mode": "light"}).encode("utf-8"),
                canvas_id=self.canvas_id,
            )
            self.assertEqual(res_corrupt["status"], 502)
            self.assertEqual(res_corrupt["payload"]["error"]["code"], "widget_render_failed")


class WidgetFitTest(unittest.TestCase):
    def test_no_cell_keeps_the_size_class_render(self) -> None:
        self.assertIsNone(canvas_widgets.validate_fit(None, None, None, None))
        self.assertIsNone(canvas_widgets.validate_fit("", "", "", ""))

    def test_a_cell_rounds_its_scale_and_keeps_known_tokens(self) -> None:
        fit = canvas_widgets.validate_fit(
            "340", "240", "2.6", json.dumps({"background": "oklch(0 0 0)", "later": "#fff"})
        )
        self.assertEqual((fit.width, fit.height, fit.scale), (340, 240, 2.5))
        self.assertEqual(fit.tokens, (("background", "oklch(0 0 0)"),))

    def test_bad_cells_and_tokens_are_refused(self) -> None:
        for args in (
            ("20", "240", "2", None),
            ("340", "9000", "2", None),
            ("340", "240", "9", None),
            ("340", "abc", "2", None),
            ("340", "240", "2", "[1]"),
            ("340", "240", "2", json.dumps({"background": "red;}</style><script>"})),
            ("340", "240", "2", json.dumps({"background": 'url("x")'})),
        ):
            with self.subTest(args=args), self.assertRaises(canvas_widgets.WidgetError):
                canvas_widgets.validate_fit(*args)

    def test_each_fit_is_its_own_cache_entry(self) -> None:
        home = Path("/tmp")
        plain = canvas_widgets.RenderKey(home, "c", "4x4", "dark")
        fit = canvas_widgets.validate_fit("340", "240", "2.5", json.dumps({"card": "oklch(0.145 0 0)"}))
        fitted = plain._replace(fit=fit)
        other = plain._replace(fit=fit._replace(tokens=()))
        self.assertEqual(plain.variant, "4x4")
        self.assertTrue(fitted.variant.startswith("4x4~340x240@2.5-"))
        self.assertNotEqual(fitted.variant, other.variant)


class WidgetAuthoringToolsTest(unittest.TestCase):
    def setUp(self) -> None:
        self.path, self.home = _store(self)
        self.canvas = canvases.create(
            self.path,
            request_profile="default",
            bot_id="bot-1",
            prompt=PROMPT,
            body=BODY,
            builds=True,
        )
        self.canvas_id = self.canvas["id"]
        self.session_id = self.canvas["session_id"]

    def _open_build(self, request_text: str = "Add a widget") -> dict:
        from plugin import builds

        return builds.open_build(self.path, self.canvas_id, request_text)

    def test_build_plan_guard_blocks_widget_mutations_until_approved(self) -> None:
        from plugin import builds

        build = self._open_build()
        bs = build["session_id"]

        # Without a plan, widget writes/edits/removes are blocked; widget reads stay allowed.
        for tool in (
            canvases.TOOL_WIDGET_WRITE,
            canvases.TOOL_WIDGET_EDIT,
            canvases.TOOL_WIDGET_REMOVE,
        ):
            blocked = canvases.before_tool(tool_name=tool, session_id=bs)
            self.assertIsNotNone(blocked)
            assert blocked is not None
            self.assertEqual(blocked["action"], "block")
        self.assertIsNone(canvases.before_tool(tool_name=canvases.TOOL_WIDGET_READ, session_id=bs))

        # Filing a waiting plan still holds widget mutations closed.
        builds.plan(self.path, build["id"], {"changes": "Add 2x2 widget", "wait": True})
        blocked_wait = canvases.before_tool(
            tool_name=canvases.TOOL_WIDGET_WRITE, session_id=bs
        )
        self.assertIsNotNone(blocked_wait)
        assert blocked_wait is not None
        self.assertEqual(blocked_wait["action"], "block")

        # Approving opens the draft for widget tools.
        with mock.patch("plugin.outbox.add"), mock.patch("plugin.outbox.watch"):
            builds.approve(self.path, self.canvas_id)
        self.assertIsNone(
            canvases.before_tool(tool_name=canvases.TOOL_WIDGET_WRITE, session_id=bs)
        )

    def test_a_widget_publishes_with_the_page_it_was_built_beside(self) -> None:
        from plugin import builds

        b1 = self._open_build("Initial page and widget")
        bs1 = b1["session_id"]
        builds.plan(self.path, b1["id"], {"changes": "Build page and widget", "wait": False})

        self.assertTrue(json.loads(canvases.handle_write({"html": PAGE}, session_id=bs1))["written"])
        w_res = json.loads(
            canvases.handle_widget_write(
                {"html": WIDGET_HTML, "sizes": ["2x2", "4x2"], "default_size": "2x2", "refresh_minutes": 15},
                session_id=bs1,
            )
        )
        self.assertTrue(w_res["draft"])
        self.assertTrue(w_res["written"])
        self.assertEqual(w_res["widget"]["default_size"], "2x2")

        r_draft = json.loads(canvases.handle_widget_read({}, session_id=bs1))
        self.assertTrue(r_draft["draft"])
        self.assertTrue(r_draft["has_widget"])
        self.assertEqual(r_draft["html"], WIDGET_HTML)

        e_res = json.loads(
            canvases.handle_widget_edit(
                {"edits": [{"find": ">Ready<", "replace": ">Live<"}], "refresh_minutes": 60},
                session_id=bs1,
            )
        )
        self.assertTrue(e_res["edited"])
        self.assertEqual(e_res["widget"]["refresh_minutes"], 60)

        with mock.patch("plugin.push.notify"):
            published = builds.publish(self.path, self.home, b1["id"], "Built page and widget.")
        assert published is not None
        self.assertTrue(published["has_widget"])
        self.assertIn(">Live<", published["widget_html"])
        self.assertEqual(published["widget"]["refresh_minutes"], 60)
        self.assertEqual(canvases.widget_draft_state(self.path, self.canvas_id).state, "none")

        seed_text = builds.seed(self.path, self.canvas_id)
        self.assertIn("canvas_widget_write", seed_text)
        self.assertIn(">Live<", seed_text)

    def test_widget_only_edit_keeps_the_page_and_removal_clears_only_the_widget(self) -> None:
        from plugin import builds

        canvases.write(
            self.path,
            self.canvas_id,
            PAGE,
            widget_html=WIDGET_HTML,
            widget_meta={"sizes": ["2x2", "4x2"], "default_size": "2x2", "refresh_minutes": 60},
        )

        b2 = self._open_build("Update widget text")
        bs2 = b2["session_id"]
        builds.plan(self.path, b2["id"], {"changes": "Update widget copy", "wait": False})
        e2 = json.loads(
            canvases.handle_widget_edit(
                {"edits": [{"find": ">Ready<", "replace": ">Fresh<"}]},
                session_id=bs2,
            )
        )
        self.assertTrue(e2["edited"])
        with mock.patch("plugin.push.notify"):
            pub2 = builds.publish(self.path, self.home, b2["id"], "Updated widget copy.")
        assert pub2 is not None
        self.assertEqual(pub2["version"], 2)
        self.assertEqual(pub2["html"], PAGE)
        self.assertIn(">Fresh<", pub2["widget_html"])

        b3 = self._open_build("Remove widget")
        bs3 = b3["session_id"]
        builds.plan(self.path, b3["id"], {"changes": "Remove widget", "wait": False})
        rm = json.loads(canvases.handle_widget_remove({}, session_id=bs3))
        self.assertTrue(rm["removed"])
        r_after_rm = json.loads(canvases.handle_widget_read({}, session_id=bs3))
        self.assertFalse(r_after_rm["has_widget"])
        with mock.patch("plugin.push.notify"):
            pub3 = builds.publish(self.path, self.home, b3["id"], "Removed widget.")
        assert pub3 is not None
        self.assertFalse(pub3["has_widget"])
        self.assertEqual(pub3["html"], PAGE)

    def test_widget_only_build_without_a_main_page_fails_instead_of_publishing(self) -> None:
        from plugin import builds

        b = self._open_build("Widget before any page exists")
        builds.plan(self.path, b["id"], {"changes": "Add widget only", "wait": False})
        w_res = json.loads(
            canvases.handle_widget_write({"html": WIDGET_HTML}, session_id=b["session_id"])
        )
        self.assertTrue(w_res["written"])

        with mock.patch("plugin.push.notify"):
            published = builds.publish(self.path, self.home, b["id"], "Tried to publish.")
        self.assertIsNone(published)
        ended = builds.of_session(self.path, b["session_id"])
        self.assertIsNone(ended)
        history = builds.builds_of(self.path, self.canvas_id)
        self.assertEqual(history[0]["phase"], builds.FAILED)
        self.assertEqual(canvases.record(self.path, self.canvas_id)["version"], 0)

    def test_direct_session_widget_tools_and_update_refresh_minutes(self) -> None:
        refused = json.loads(
            canvases.handle_widget_write({"html": WIDGET_HTML}, session_id="plain-session")
        )
        self.assertIn("error", refused)

        canvases.write(self.path, self.canvas_id, PAGE, tools=["files.search"])
        w = json.loads(
            canvases.handle_widget_write(
                {"html": WIDGET_HTML, "sizes": ["2x2", "4x4"], "default_size": "2x2"},
                session_id=self.session_id,
            )
        )
        self.assertTrue(w["written"])
        self.assertEqual(w["widget"]["sizes"], ["2x2", "4x4"])

        # Narrowing sizes without updating an incompatible default_size is refused consistently.
        mismatch = json.loads(
            canvases.handle_widget_edit(
                {"edits": [{"find": ">Ready<", "replace": ">Live<"}], "sizes": ["4x4"]},
                session_id=self.session_id,
            )
        )
        self.assertIn("error", mismatch)

        # Updating refresh_minutes on the latest version and undoing back preserves the user's choice.
        canvases.write(self.path, self.canvas_id, PAGE, widget_html=WIDGET_HTML_V2)
        updated = canvases.update(self.path, self.canvas_id, {"widget_refresh_minutes": 360})
        self.assertEqual(updated["widget"]["refresh_minutes"], 360)
        restored = canvases.restore(self.path, self.canvas_id, w["version"])
        self.assertEqual(restored["widget"]["refresh_minutes"], 360)

        with self.assertRaises(canvases.CanvasError):
            canvases.update(self.path, self.canvas_id, {"widget_refresh_minutes": 5})

        removed = json.loads(canvases.handle_widget_remove({}, session_id=self.session_id))
        self.assertTrue(removed["removed"])
        with self.assertRaises(canvases.CanvasError) as err:
            canvases.update(self.path, self.canvas_id, {"widget_refresh_minutes": 60})
        self.assertEqual(err.exception.code, "no_widget")

    def test_canvas_checks_emits_widget_shots_and_formats_report(self) -> None:
        from plugin import builds

        harness_file = self.home / "harness.html"
        harness_file.write_text("<!doctype html><title>H</title>", encoding="utf-8")
        page = FakePage()

        with (
            plant_pages(page),
            mock.patch.object(canvas_checks, "HARNESS", harness_file),
        ):
            report = canvas_checks.check(
                PAGE,
                {},
                [],
                self.home / "shots",
                widget_html=WIDGET_HTML,
                widget_size="2x2",
            )

        self.assertTrue(report.ran, report.reason)
        widgets = page.requests("window.canvasHarness.renderWidget")
        self.assertEqual([mode for _request, mode in widgets], ["light", "dark"])
        self.assertEqual(widgets[0][0]["html"], WIDGET_HTML)
        self.assertEqual(widgets[0][0]["size"], "2x2")
        words = builds._report_words(report, images=True)
        self.assertIn("- 390px, light:", words)
        self.assertIn("- widget 2x2, light:", words)
        self.assertIn("- widget 2x2, dark:", words)

    def test_canvas_transfer_export_import_round_trip_with_widget(self) -> None:
        from plugin import canvas_transfer

        canvases.write(
            self.path,
            self.canvas_id,
            html=PAGE,
            widget_html=WIDGET_HTML,
            widget_meta={"sizes": ["2x2", "4x2"], "default_size": "2x2", "refresh_minutes": 60},
        )
        exported = json.loads(canvas_transfer.export(self.path, self.canvas_id, data=False))
        self.assertIn("widget", exported)
        self.assertEqual(exported["widget"]["html"], WIDGET_HTML)
        self.assertEqual(
            exported["widget"]["meta"],
            {"sizes": ["2x2", "4x2"], "default_size": "2x2", "refresh_minutes": 60},
        )

        imported = canvas_transfer.import_(
            self.path,
            bot_id="bot-1",
            package=exported,
            plugin_version=canvas_transfer.FORMAT_PLUGIN,
        )
        self.assertTrue(imported["has_widget"])
        self.assertEqual(imported["widget"], exported["widget"]["meta"])
        self.assertTrue(imported["foreign"])
        fetched = canvases.current(self.path, imported["id"], documents=False)
        self.assertEqual(fetched["widget_html"], WIDGET_HTML)

        # Malicious widget HTML is refused before any canvas is created.
        bad_package = {
            **exported,
            "widget": {"html": "<!doctype html><script>fetch('https://evil.test')</script>"},
        }
        with self.assertRaises(canvases.CanvasError):
            canvas_transfer.read(bad_package, canvas_transfer.FORMAT_PLUGIN)

        # Backwards-compatible: package without a widget field imports cleanly.
        plain_package = {k: v for k, v in exported.items() if k != "widget"}
        plain = canvas_transfer.import_(
            self.path,
            bot_id="bot-1",
            package=plain_package,
            plugin_version=canvas_transfer.FORMAT_PLUGIN,
        )
        self.assertFalse(plain["has_widget"])

        # Gallery update without a widget key carries forward the canvas's existing widget view.
        gallery_source_v1 = {"slug": "habits", "version": "1.0.0"}
        gallery_source_v2 = {"slug": "habits", "version": "1.1.0"}
        installed = canvas_transfer.import_(
            self.path,
            bot_id="bot-1",
            package=exported,
            plugin_version=canvas_transfer.FORMAT_PLUGIN,
            source=gallery_source_v1,
        )
        updated = canvases.take_update(
            self.path,
            installed["id"],
            html=PAGE.replace("Hello", "Updated"),
            tools=[],
            source=gallery_source_v2,
            expected=gallery_source_v1,
            widget_html=None,
            widget_meta=None,
        )
        self.assertTrue(updated["has_widget"])
        self.assertEqual(
            canvases.current(self.path, installed["id"], documents=False)["widget_html"],
            WIDGET_HTML,
        )

    def test_widget_refresh_push_coalesces_on_leading_edge_and_fires_from_write_seam(self) -> None:
        import time

        from plugin import link, push, store

        calls: list[tuple] = []

        def fake_call(site: str, method: str, route: str, *, token: str, body: dict):
            calls.append((site, method, route, token, body))
            return {"sent": 1, "failed": 0}

        # Unlinked profile returns False and never schedules a relay call.
        with (
            mock.patch.object(push, "WIDGET_REFRESH_DEBOUNCE_SECONDS", 0.02),
            mock.patch.object(push, "_link_state", return_value=None),
            mock.patch.object(link, "call", side_effect=fake_call),
        ):
            self.assertFalse(push.widget_refresh(self.path, self.canvas_id))
            time.sleep(0.06)
        self.assertEqual(calls, [])

        # Rapid writes within one window coalesce onto the leading deadline (no starvation).
        state = {"site": "https://hermesgots.dev", "token": "mh_test"}
        with (
            mock.patch.object(push, "WIDGET_REFRESH_DEBOUNCE_SECONDS", 0.05),
            mock.patch.object(push, "_link_state", return_value=state),
            mock.patch.object(link, "call", side_effect=fake_call),
        ):
            self.assertTrue(push.widget_refresh(self.path, self.canvas_id))
            self.assertTrue(push.widget_refresh(self.path, self.canvas_id))
            self.assertTrue(push.widget_refresh(self.path, self.canvas_id))
            time.sleep(0.15)

        self.assertEqual(len(calls), 1)
        site, method, route, token, body = calls[0]
        self.assertEqual(
            (site, method, route, token, body),
            ("https://hermesgots.dev", "POST", "push/widget-refresh", "mh_test", {"canvas_id": self.canvas_id}),
        )

        # Write-seam integration: invalidating a cached render row schedules a nudge after COMMIT,
        # including when a canvas's widget is removed.
        canvases.write(self.path, self.canvas_id, html=PAGE, widget_html=WIDGET_HTML)
        conn = store.connect(self.path)
        try:
            conn.execute(
                """INSERT INTO canvas_widget_renders
                   (canvas_id, size, mode, version, etag, rendered_at, stale, file_path)
                   VALUES (?, '4x2', 'light', 1, 'e1', 1000, 0, '/tmp/w.png')""",
                (self.canvas_id,),
            )
            conn.commit()
        finally:
            conn.close()

        nudged: list[str] = []
        with mock.patch.object(push, "widget_refresh", side_effect=lambda _p, cid: nudged.append(cid)):
            canvases.put_doc(self.path, self.canvas_id, "items", "d1", {"ok": True})
            canvases.write(self.path, self.canvas_id, html=PAGE, widget_html="")
        self.assertEqual(nudged, [self.canvas_id, self.canvas_id])


if __name__ == "__main__":
    unittest.main()
