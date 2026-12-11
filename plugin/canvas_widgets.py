"""Host-side rendering and ETag caching for Canvas dynamic widgets.

Renders a canvas's optional ``widget_html`` inside Hermes's browser layer using the same
sandboxed frame code the app draws (``plugin/canvas/harness.html``), answering live read-only
data queries, host reads, and already-granted MCP tools over an ephemeral loopback bridge scoped
to a single render.
"""

from __future__ import annotations

import asyncio
import concurrent.futures
import contextvars
import hashlib
import hmac
import http.server
import json
import logging
import os
import secrets
import sqlite3
import threading
import time
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any, Awaitable, Callable, Dict, List, Optional, Tuple

from . import canvas_checks, canvases, page_calls
from .store import connect

logger = logging.getLogger(__name__)

FEATURE = "canvas_widgets"
SESSION = "gots-canvas-widget"
WIDGET_SCALE = 2
MODES = ("light", "dark")
MIN_RENDER_INTERVAL_S = 60
RENDER_TIMEOUT_S = 60
CALL_TIMEOUT_S = 20
MAX_CALLS_PER_RENDER = 30
MAX_CALL_BODY_BYTES = 64 * 1024
PNG_MAGIC = b"\x89PNG\r\n\x1a\n"

CallFn = Callable[[Dict[str, Any]], Awaitable[Any]]


class WidgetError(Exception):
    """Refusal returned by widget validation, availability, or rendering."""

    def __init__(self, message: str, status: int = 400, code: Optional[str] = None) -> None:
        super().__init__(message)
        self.status = status
        self.code = code


@dataclass
class RenderResult:
    """One rendered widget PNG along with its cache identity and metadata."""

    png: bytes
    etag: str
    rendered_at: int
    version: int
    size: str
    mode: str
    from_cache: bool
    console: List[str] = field(default_factory=list)


_render_lock = threading.Lock()
_inflight_lock = threading.Lock()
_inflight: Dict[Tuple[str, str, str, str], Tuple[asyncio.AbstractEventLoop, asyncio.Task[RenderResult]]] = {}


def available() -> Optional[str]:
    """Why this host cannot render widgets, or None when both Chromium and the harness exist."""
    return canvas_checks.available() or canvas_checks.carried()


def validate_size(raw: Any, default: str = canvases.WIDGET_DEFAULT_SIZE) -> str:
    """Validates a requested widget size class, falling back to ``default`` when omitted."""
    if raw is None:
        return default
    if not isinstance(raw, str):
        raise WidgetError(
            f"Widget size must be one of {', '.join(canvases.WIDGET_SIZES)}.",
            400,
            "invalid_size",
        )
    size = raw.strip()
    if not size:
        return default
    if size not in canvases.WIDGET_SIZES:
        raise WidgetError(
            f"Widget size must be one of {', '.join(canvases.WIDGET_SIZES)}.",
            400,
            "invalid_size",
        )
    return size


def validate_mode(raw: Any) -> str:
    """Validates a requested widget color mode, defaulting to ``light``."""
    if raw is None:
        return "light"
    if not isinstance(raw, str):
        raise WidgetError("Widget mode must be 'light' or 'dark'.", 400, "invalid_mode")
    mode = raw.strip().lower()
    if not mode:
        return "light"
    if mode not in MODES:
        raise WidgetError("Widget mode must be 'light' or 'dark'.", 400, "invalid_mode")
    return mode


def etag_matches(header: Optional[str], etag: str) -> bool:
    """Whether an ``If-None-Match`` header matches ``etag`` (quoted, unquoted, weak, or ``*``)."""
    if not header or not isinstance(header, str):
        return False
    for part in header.split(","):
        token = part.strip()
        if not token:
            continue
        if token == "*":
            return True
        if token.startswith(("W/", "w/")):
            token = token[2:].strip()
        if len(token) >= 2 and token.startswith('"') and token.endswith('"'):
            token = token[1:-1]
        if token == etag:
            return True
    return False


def mark_stale(path: Path, canvas_id: str) -> None:
    """Marks every cached widget render of ``canvas_id`` stale."""
    if not canvas_id or not path.exists():
        return
    conn = connect(path)
    try:
        conn.execute("BEGIN IMMEDIATE")
        canvases.mark_widgets_stale(conn, canvas_id)
        conn.execute("COMMIT")
    except BaseException:
        if conn.in_transaction:
            conn.execute("ROLLBACK")
        raise
    finally:
        conn.close()


class _BridgeHTTPServer(http.server.ThreadingHTTPServer):
    allow_reuse_address = True
    daemon_threads = True


class _LoopbackBridge:
    """Ephemeral ``127.0.0.1`` HTTP server serving ``harness.html`` and read-only bridge calls
    for a single widget render, propagating the caller's ``contextvars`` onto the target loop."""

    def __init__(
        self,
        harness_bytes: bytes,
        call_fn: Optional[CallFn],
        loop: asyncio.AbstractEventLoop,
        ctx: contextvars.Context,
    ) -> None:
        self.harness_bytes = harness_bytes
        self.call_fn = call_fn
        self._loop = loop
        self._ctx = ctx
        self.token = secrets.token_urlsafe(32)
        self._calls = 0
        self._calls_lock = threading.Lock()
        self._closed = False
        bridge = self

        class Handler(http.server.BaseHTTPRequestHandler):
            protocol_version = "HTTP/1.1"

            def log_message(self, format: str, *args: Any) -> None:  # noqa: A002
                logger.debug("gots widget bridge: %s", format % args if args else format)

            def _send_json(self, status: int, payload: Dict[str, Any]) -> None:
                raw = json.dumps(payload).encode("utf-8")
                self.send_response(status)
                self.send_header("Content-Type", "application/json; charset=utf-8")
                self.send_header("Content-Length", str(len(raw)))
                self.send_header("Cache-Control", "no-store")
                self.end_headers()
                self.wfile.write(raw)

            def _send_error(self, status: int, message: str, code: Optional[str] = None) -> None:
                err: Dict[str, Any] = {"message": message}
                if code:
                    err["code"] = code
                self._send_json(status, {"error": err})

            def do_GET(self) -> None:
                expected = f"/{bridge.token}/harness.html"
                if not hmac.compare_digest(self.path, expected):
                    self._send_error(403, "Forbidden", "forbidden")
                    return
                self.send_response(200)
                self.send_header("Content-Type", "text/html; charset=utf-8")
                self.send_header("Content-Length", str(len(bridge.harness_bytes)))
                self.send_header("Cache-Control", "no-store")
                self.end_headers()
                self.wfile.write(bridge.harness_bytes)

            def do_POST(self) -> None:
                expected = f"/{bridge.token}/call"
                header_token = self.headers.get("X-Gots-Widget-Token", "")
                if not (
                    hmac.compare_digest(self.path, expected)
                    and hmac.compare_digest(header_token, bridge.token)
                ):
                    self._send_error(403, "Forbidden", "forbidden")
                    return
                raw_len = self.headers.get("Content-Length")
                try:
                    length = int(raw_len) if raw_len is not None else -1
                except ValueError:
                    length = -1
                if length < 0:
                    self._send_error(400, "Missing or invalid Content-Length.", "bad_request")
                    return
                if length > MAX_CALL_BODY_BYTES:
                    self._send_error(413, "Call body is too large.", "too_large")
                    return
                raw_body = self.rfile.read(length) if length else b"{}"
                try:
                    body = json.loads(raw_body.decode("utf-8"))
                except (UnicodeDecodeError, ValueError):
                    self._send_error(400, "Body must be a JSON object.", "bad_request")
                    return
                if not isinstance(body, dict):
                    self._send_error(400, "Body must be a JSON object.", "bad_request")
                    return
                shape = body.get("shape")
                if body.get("write") is True or shape in ("data.put", "data.remove"):
                    self._send_error(403, "A widget render is read-only.", "read_only")
                    return
                with bridge._calls_lock:
                    if bridge._calls >= MAX_CALLS_PER_RENDER:
                        self._send_error(
                            429,
                            "Widget render exceeded maximum host calls.",
                            "too_many_calls",
                        )
                        return
                    bridge._calls += 1
                if bridge.call_fn is None:
                    self._send_error(501, "Host bridge is unavailable.", "unavailable")
                    return

                done: concurrent.futures.Future[Any] = concurrent.futures.Future()
                task_holder: List[Optional[asyncio.Task[Any]]] = [None]

                def _schedule() -> None:
                    if done.cancelled():
                        return
                    try:
                        assert bridge.call_fn is not None
                        task = bridge._ctx.copy().run(
                            bridge._loop.create_task, bridge.call_fn(body)
                        )
                    except BaseException as exc:
                        done.set_exception(exc)
                        return
                    task_holder[0] = task

                    def _finished(finished: asyncio.Task[Any]) -> None:
                        if finished.cancelled():
                            done.cancel()
                            return
                        exc = finished.exception()
                        if exc is not None:
                            done.set_exception(exc)
                        else:
                            done.set_result(finished.result())

                    task.add_done_callback(_finished)

                try:
                    bridge._loop.call_soon_threadsafe(_schedule)
                except RuntimeError:
                    self._send_error(503, "Host loop is closed.", "unavailable")
                    return
                try:
                    result = done.result(timeout=CALL_TIMEOUT_S)
                except concurrent.futures.TimeoutError:
                    done.cancel()

                    def _cancel_task() -> None:
                        task = task_holder[0]
                        if task is not None and not task.done():
                            task.cancel()

                    try:
                        bridge._loop.call_soon_threadsafe(_cancel_task)
                    except RuntimeError:
                        pass
                    self._send_error(504, "Host call timed out.", "timeout")
                    return
                except page_calls.CallRefused as error:
                    self._send_error(error.status, str(error), error.reason)
                    return
                except Exception as error:
                    self._send_error(502, str(error) or "Host call failed.", "call_failed")
                    return
                self._send_json(200, {"object": "gots.canvas.call", "result": result})

        self.server = _BridgeHTTPServer(("127.0.0.1", 0), Handler)
        self.port = int(self.server.server_address[1])
        self._thread = threading.Thread(
            target=self.server.serve_forever,
            name="gots-widget-bridge",
            daemon=True,
        )

    @property
    def url_base(self) -> str:
        return f"http://127.0.0.1:{self.port}/{self.token}"

    @property
    def harness_url(self) -> str:
        return f"{self.url_base}/harness.html"

    @property
    def call_url(self) -> str:
        return f"{self.url_base}/call"

    def start(self) -> "_LoopbackBridge":
        self._thread.start()
        return self

    def close(self) -> None:
        if self._closed:
            return
        self._closed = True
        try:
            self.server.shutdown()
        finally:
            self.server.server_close()
            self._thread.join(timeout=2)

    def __enter__(self) -> "_LoopbackBridge":
        return self.start()

    def __exit__(self, *_: Any) -> None:
        self.close()


def _layer() -> Callable[..., Any]:
    """Hermes's browser layer entry point, imported lazily like ``canvas_checks._layer``."""
    from tools.browser_use_cli import browser_exec

    return browser_exec


def _program(
    harness_url: str,
    request: Dict[str, Any],
    output_path: Path,
    width: int,
    height: int,
    mode: str,
    scale: int = WIDGET_SCALE,
) -> str:
    """Python program passed to ``browser_exec`` to draw and capture one widget viewport."""
    return "\n".join(
        [
            "# Render a canvas widget the way the app draws it and screenshot it",
            "import json",
            "",
            f"REQUEST = {json.dumps(request)}",
            f"MODE = {json.dumps(mode)}",
            "OUTPUT = " + repr(str(output_path)),
            "new_tab(" + repr(harness_url) + ")",
            "wait_for_load()",
            f'cdp("Emulation.setDeviceMetricsOverride", width={width}, height={height}, '
            f"deviceScaleFactor={scale}, mobile=False)",
            'cdp("Emulation.setEmulatedMedia", media="screen", '
            'features=[{"name": "prefers-color-scheme", "value": MODE}])',
            'answer = js("window.canvasHarness.renderWidget(%s, %s)" % '
            "(json.dumps(REQUEST), json.dumps(MODE)))",
            "path = capture_screenshot(OUTPUT)",
            'js("window.canvasHarness.close()")',
            "print(json.dumps({'ready': bool((answer or {}).get('ready')), "
            "'console': list((answer or {}).get('console') or []), 'path': path}))",
            "",
        ]
    )


def _read_exec(answer: Any) -> Dict[str, Any]:
    """Parses ``browser_exec``'s JSON result or raises ``WidgetError(502, 'widget_render_failed')``."""
    if isinstance(answer, str):
        try:
            said = json.loads(answer)
        except ValueError:
            said = None
    elif isinstance(answer, dict):
        said = answer
    else:
        said = None
    if not isinstance(said, dict):
        raise WidgetError(canvas_checks.NO_ANSWER, 502, "widget_render_failed")
    if "error" in said:
        raise WidgetError(
            str(said["error"]) or canvas_checks.REFUSED, 502, "widget_render_failed"
        )
    if not said.get("success"):
        raise WidgetError(canvas_checks.FAILED, 502, "widget_render_failed")
    printed = str(said.get("output") or "").strip().splitlines()
    if not printed:
        raise WidgetError(canvas_checks.NO_ANSWER, 502, "widget_render_failed")
    try:
        found = json.loads(printed[-1])
    except ValueError:
        raise WidgetError(canvas_checks.NO_ANSWER, 502, "widget_render_failed") from None
    if not isinstance(found, dict):
        raise WidgetError(canvas_checks.NO_ANSWER, 502, "widget_render_failed")
    return found


def _exec_render(code: str) -> Dict[str, Any]:
    """Runs one ``browser_exec`` widget capture serialized by ``_render_lock``."""
    with _render_lock:
        try:
            raw = _layer()(code, session=SESSION, timeout_s=RENDER_TIMEOUT_S)
        except Exception as error:
            logger.debug("gots: browser layer raised on widget render", exc_info=True)
            raise WidgetError(
                str(error) or canvas_checks.FAILED, 502, "widget_render_failed"
            ) from None
    return _read_exec(raw)


def _read_cached(path: Path, canvas_id: str, size: str, mode: str) -> Optional[Dict[str, Any]]:
    if not path.exists():
        return None
    conn = connect(path)
    try:
        row = conn.execute(
            "SELECT version, etag, rendered_at, stale, file_path, last_error"
            " FROM canvas_widget_renders WHERE canvas_id = ? AND size = ? AND mode = ?",
            (canvas_id, size, mode),
        ).fetchone()
        if row is None:
            return None
        return {
            "version": row[0],
            "etag": row[1],
            "rendered_at": row[2],
            "stale": row[3],
            "file_path": row[4],
            "last_error": row[5],
        }
    finally:
        conn.close()


def _store_render(
    path: Path,
    canvas_id: str,
    size: str,
    mode: str,
    target_version: int,
    target_docs_at: Optional[int],
    etag: str,
    rendered_at: int,
    final_path: Path,
) -> None:
    """Commits a completed render row; marks ``stale = 1`` if the canvas moved mid-render."""
    conn = connect(path)
    try:
        conn.execute("BEGIN IMMEDIATE")
        row = conn.execute(
            "SELECT version, (SELECT MAX(at) FROM canvas_docs WHERE canvas_id = canvases.id)"
            " FROM canvases WHERE id = ?",
            (canvas_id,),
        ).fetchone()
        if row is None:
            conn.execute("ROLLBACK")
            final_path.unlink(missing_ok=True)
            raise WidgetError("There is no such canvas.", 404)
        cur_version, cur_docs_at = row[0], row[1]
        stale = 1 if (cur_version != target_version or cur_docs_at != target_docs_at) else 0
        conn.execute(
            """INSERT INTO canvas_widget_renders
               (canvas_id, size, mode, version, etag, rendered_at, stale, file_path, last_error)
               VALUES (?, ?, ?, ?, ?, ?, ?, ?, NULL)
               ON CONFLICT(canvas_id, size, mode)
               DO UPDATE SET version = excluded.version, etag = excluded.etag,
                             rendered_at = excluded.rendered_at, stale = excluded.stale,
                             file_path = excluded.file_path, last_error = NULL""",
            (canvas_id, size, mode, target_version, etag, rendered_at, stale, str(final_path)),
        )
        conn.execute("COMMIT")
    except BaseException:
        if conn.in_transaction:
            conn.execute("ROLLBACK")
        raise
    finally:
        conn.close()


def _record_error(path: Path, canvas_id: str, size: str, mode: str, message: str) -> None:
    """Records ``last_error`` on an existing cache row without creating a phantom empty row."""
    if not path.exists():
        return
    try:
        conn = connect(path)
        try:
            conn.execute("BEGIN IMMEDIATE")
            conn.execute(
                "UPDATE canvas_widget_renders SET last_error = ?"
                " WHERE canvas_id = ? AND size = ? AND mode = ?",
                (message[:500], canvas_id, size, mode),
            )
            conn.execute("COMMIT")
        finally:
            conn.close()
    except sqlite3.Error:
        logger.debug("gots: couldn't record widget render error", exc_info=True)


async def _render_uncached(
    path: Path,
    home: Path,
    canvas_id: str,
    src: Dict[str, Any],
    size: str,
    mode: str,
    call_fn: Optional[CallFn],
) -> RenderResult:
    try:
        data, partial = await asyncio.to_thread(canvases.widget_snapshot, path, canvas_id)
    except canvases.CanvasError as error:
        raise WidgetError(str(error), error.status, error.code) from None

    try:
        harness_bytes = await asyncio.to_thread(canvas_checks.HARNESS.read_bytes)
    except OSError:
        raise WidgetError(canvas_checks.NO_HARNESS, 503, "widget_unavailable") from None

    widget_dir = canvases.folder_of(home, canvas_id) / canvases.WIDGETS_DIR
    await asyncio.to_thread(widget_dir.mkdir, parents=True, exist_ok=True)
    tmp_path = widget_dir / f".{size}-{mode}.{secrets.token_hex(6)}.tmp.png"
    final_path = widget_dir / f"{size}-{mode}.png"
    width, height = canvases.WIDGET_VIEWPORTS[size]

    bridge = _LoopbackBridge(
        harness_bytes,
        call_fn,
        asyncio.get_running_loop(),
        contextvars.copy_context(),
    )
    bridge.start()
    try:
        request = {
            "html": src["widget_html"],
            "data": data,
            "partial": partial,
            "foreign": bool(src["foreign"]),
            "size": size,
            "callUrl": bridge.call_url,
            "callToken": bridge.token,
        }
        code = _program(bridge.harness_url, request, tmp_path, width, height, mode)
        try:
            exec_out = await asyncio.to_thread(_exec_render, code)
            raw_path = exec_out.get("path")
            written_path = Path(raw_path) if isinstance(raw_path, str) and raw_path else tmp_path
            resolved_dir = widget_dir.resolve()
            resolved_written = written_path.resolve()
            if not resolved_written.is_relative_to(resolved_dir) or not resolved_written.is_file():
                raise WidgetError(
                    "Widget render did not write a screenshot inside the widget folder.",
                    502,
                    "widget_render_failed",
                )
            png = await asyncio.to_thread(resolved_written.read_bytes)
            if len(png) <= len(PNG_MAGIC) or not png.startswith(PNG_MAGIC):
                raise WidgetError(
                    "Widget render did not produce a valid PNG.",
                    502,
                    "widget_render_failed",
                )
            await asyncio.to_thread(os.replace, resolved_written, final_path)
        except WidgetError as error:
            await asyncio.to_thread(_record_error, path, canvas_id, size, mode, str(error))
            raise
        except Exception as error:
            wrapped = WidgetError(
                str(error) or canvas_checks.FAILED, 502, "widget_render_failed"
            )
            await asyncio.to_thread(_record_error, path, canvas_id, size, mode, str(wrapped))
            raise wrapped from None

        etag = hashlib.sha256(png).hexdigest()[:16]
        rendered_at = int(time.time() * 1000)
        await asyncio.to_thread(
            _store_render,
            path,
            canvas_id,
            size,
            mode,
            src["version"],
            src["docs_at"],
            etag,
            rendered_at,
            final_path,
        )
        console = exec_out.get("console")
        return RenderResult(
            png=png,
            etag=etag,
            rendered_at=rendered_at,
            version=src["version"],
            size=size,
            mode=mode,
            from_cache=False,
            console=list(console) if isinstance(console, list) else [],
        )
    finally:
        tmp_path.unlink(missing_ok=True)
        await asyncio.to_thread(bridge.close)


async def render(
    path: Path,
    home: Path,
    canvas_id: str,
    *,
    size: Any = None,
    mode: Any = None,
    force: bool = False,
    call_fn: Optional[CallFn] = None,
) -> RenderResult:
    """Returns a widget PNG for ``canvas_id`` at ``size`` and ``mode``, using cache when fresh."""
    src = await asyncio.to_thread(canvases.widget_source, path, canvas_id)
    if src is None:
        raise WidgetError("There is no such canvas.", 404)
    if not src.get("widget_html"):
        raise WidgetError("This canvas has no widget.", 404, "no_widget")
    resolved_size = validate_size(size, src["widget_meta"]["default_size"])
    resolved_mode = validate_mode(mode)

    if not force:
        cached = await asyncio.to_thread(_read_cached, path, canvas_id, resolved_size, resolved_mode)
        if cached is not None and cached["etag"]:
            widgets_dir = (canvases.folder_of(home, canvas_id) / canvases.WIDGETS_DIR).resolve()
            cached_path = Path(cached["file_path"]).resolve()
            if cached_path.is_relative_to(widgets_dir) and cached_path.is_file():
                refresh_minutes = src["widget_meta"]["refresh_minutes"]
                ttl_ms = refresh_minutes * 60 * 1000 if refresh_minutes > 0 else None
                now_ms = int(time.time() * 1000)
                age_ms = now_ms - cached["rendered_at"]
                same_version = cached["version"] == src["version"]
                not_stale = cached["stale"] == 0
                fresh = same_version and not_stale and (ttl_ms is None or age_ms < ttl_ms)
                rate_limited = (
                    same_version and not_stale and age_ms < MIN_RENDER_INTERVAL_S * 1000
                )
                if fresh or rate_limited:
                    png = await asyncio.to_thread(cached_path.read_bytes)
                    if len(png) > len(PNG_MAGIC) and png.startswith(PNG_MAGIC):
                        return RenderResult(
                            png=png,
                            etag=cached["etag"],
                            rendered_at=cached["rendered_at"],
                            version=cached["version"],
                            size=resolved_size,
                            mode=resolved_mode,
                            from_cache=True,
                        )

    reason = await asyncio.to_thread(available)
    if reason:
        raise WidgetError(reason, 503, "widget_unavailable")

    if force:
        return await _render_uncached(
            path, home, canvas_id, src, resolved_size, resolved_mode, call_fn
        )

    loop = asyncio.get_running_loop()
    key = (str(path), canvas_id, resolved_size, resolved_mode)
    with _inflight_lock:
        entry = _inflight.get(key)
        if entry is not None and entry[0] is loop and not entry[1].done():
            task = entry[1]
        else:
            task = loop.create_task(
                _render_uncached(path, home, canvas_id, src, resolved_size, resolved_mode, call_fn)
            )
            _inflight[key] = (loop, task)

            def _cleanup(finished: asyncio.Task[RenderResult]) -> None:
                with _inflight_lock:
                    current = _inflight.get(key)
                    if current is not None and current[1] is finished:
                        _inflight.pop(key, None)
                if not finished.cancelled():
                    finished.exception()

            task.add_done_callback(_cleanup)

    return await asyncio.shield(task)


async def refresh(
    path: Path,
    home: Path,
    canvas_id: str,
    *,
    size: Any = None,
    mode: Any = None,
    call_fn: Optional[CallFn] = None,
) -> RenderResult:
    """Marks cached renders for ``canvas_id`` stale and forces a fresh render."""
    src = await asyncio.to_thread(canvases.widget_source, path, canvas_id)
    if src is None:
        raise WidgetError("There is no such canvas.", 404)
    if not src.get("widget_html"):
        raise WidgetError("This canvas has no widget.", 404, "no_widget")
    resolved_size = validate_size(size, src["widget_meta"]["default_size"])
    resolved_mode = validate_mode(mode)
    await asyncio.to_thread(mark_stale, path, canvas_id)
    return await render(
        path,
        home,
        canvas_id,
        size=resolved_size,
        mode=resolved_mode,
        force=True,
        call_fn=call_fn,
    )
