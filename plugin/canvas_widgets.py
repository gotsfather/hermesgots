"""Host-side rendering and ETag caching for Canvas dynamic widgets.

Renders a canvas's optional ``widget_html`` in the plugin's own headless Chromium on the gateway
host (``headless``, ADR 0267) using the same sandboxed frame code the app draws
(``plugin/canvas/harness.html``), answering live read-only data queries, host reads, and
already-granted MCP tools over an ephemeral loopback bridge scoped to a single render. The bridge
listens on the gateway's own loopback, which is why the browser has to run there too: a browser in
the agent's sandbox could not reach it.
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
import re
import secrets
import sqlite3
import threading
import time
from dataclasses import dataclass
from pathlib import Path
from typing import Any, Awaitable, Callable, Dict, List, NamedTuple, Optional, Tuple
from urllib.parse import urlsplit

from . import canvas_checks, canvases, headless, page_calls
from .store import connect

logger = logging.getLogger(__name__)

FEATURE = "canvas_widgets"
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


# The theme tokens a phone may hand a render: the names `canvas-document.ts` writes into a page's
# `:root`, each value one plain CSS value. A value can't close the declaration or the rule it lands
# in, so no `;`, brace, quote or angle bracket gets through.
THEME_TOKENS = (
    "background", "foreground", "card", "card-foreground", "primary", "primary-foreground",
    "secondary", "secondary-foreground", "muted", "muted-foreground", "accent",
    "accent-foreground", "border", "destructive", "success", "warning", "info", "radius",
)
_TOKEN_VALUE = re.compile(r"[#a-zA-Z0-9 .,%()/+-]{1,80}")
MAX_TOKENS_BYTES = 4096
# The launcher's own cell, in dp: the smallest a launcher gives a widget and well past a tablet's
# widest. Scale is the phone's density, in quarter steps so near-equal phones share a render.
FIT_MIN_DP = 80
FIT_MAX_DP = 800
FIT_MIN_SCALE = 1.0
FIT_MAX_SCALE = 4.0


class Fit(NamedTuple):
    """The launcher cell a render is drawn for, and the palette the phone draws with.

    Without one a render is the size class's fixed viewport in the harness's own palette, as an
    older app asks for it. With one, the picture is the launcher's own shape at the phone's own
    density in the reader's theme, so Android neither crops nor stretches it.
    """

    width: int
    height: int
    scale: float
    tokens: Tuple[Tuple[str, str], ...]

    def tag(self) -> str:
        palette = hashlib.sha256(json.dumps(self.tokens).encode("utf-8")).hexdigest()[:8]
        return f"{self.width}x{self.height}@{self.scale:g}-{palette}"


class RenderKey(NamedTuple):
    """Cache and in-flight identity for one widget render."""

    path: Path
    canvas_id: str
    size: str
    mode: str
    fit: Optional[Fit] = None

    @property
    def variant(self) -> str:
        """The cache row's and file's name: the size class alone, or it with the fit it was drawn for."""
        return self.size if self.fit is None else f"{self.size}~{self.fit.tag()}"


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


_render_lock = threading.Lock()
_inflight_lock = threading.Lock()
_inflight: Dict[RenderKey, Tuple[asyncio.AbstractEventLoop, asyncio.Task[RenderResult]]] = {}


def available() -> Optional[str]:
    """Why this host cannot render widgets, or None when both a Chromium and the harness exist."""
    return canvas_checks.available() or canvas_checks.carried()


def _choice(
    raw: Any,
    allowed: Tuple[str, ...],
    default: str,
    message: str,
    code: str,
    *,
    lower: bool = False,
) -> str:
    if raw is None:
        return default
    if not isinstance(raw, str):
        raise WidgetError(message, 400, code)
    value = raw.strip().lower() if lower else raw.strip()
    if not value:
        return default
    if value not in allowed:
        raise WidgetError(message, 400, code)
    return value


def validate_size(raw: Any, default: str = canvases.WIDGET_DEFAULT_SIZE) -> str:
    """Validates a requested widget size class, falling back to ``default`` when omitted."""
    return _choice(
        raw,
        canvases.WIDGET_SIZES,
        default,
        f"Widget size must be one of {', '.join(canvases.WIDGET_SIZES)}.",
        "invalid_size",
    )


def validate_mode(raw: Any) -> str:
    """Validates a requested widget color mode, defaulting to ``light``."""
    return _choice(
        raw,
        MODES,
        "light",
        "Widget mode must be 'light' or 'dark'.",
        "invalid_mode",
        lower=True,
    )


def _dp(raw: Any, name: str) -> int:
    try:
        value = int(str(raw).strip())
    except (TypeError, ValueError):
        value = -1
    if not FIT_MIN_DP <= value <= FIT_MAX_DP:
        raise WidgetError(
            f"Widget {name} must be a whole number of dp from {FIT_MIN_DP} to {FIT_MAX_DP}.",
            400,
            "invalid_fit",
        )
    return value


def validate_fit(width: Any, height: Any, scale: Any, tokens: Any) -> Optional[Fit]:
    """The launcher cell and palette a phone asked for, or None when it named no cell.

    ``tokens`` is a JSON object (or its text) of theme token names to CSS values; a name this
    renderer doesn't know is left out, so a newer app's extra token costs nothing.
    """
    if width in (None, "") and height in (None, ""):
        return None
    w, h = _dp(width, "width"), _dp(height, "height")
    try:
        density = float(str(scale).strip()) if scale not in (None, "") else float(WIDGET_SCALE)
    except (TypeError, ValueError):
        density = float("nan")
    if not FIT_MIN_SCALE <= density <= FIT_MAX_SCALE:
        raise WidgetError(
            f"Widget scale must be from {FIT_MIN_SCALE:g} to {FIT_MAX_SCALE:g}.", 400, "invalid_fit"
        )
    density = round(density * 4) / 4
    palette: Dict[str, str] = {}
    if tokens not in (None, ""):
        raw = tokens
        if isinstance(tokens, str):
            if len(tokens.encode("utf-8")) > MAX_TOKENS_BYTES:
                raise WidgetError("Widget tokens are too long.", 400, "invalid_tokens")
            try:
                raw = json.loads(tokens)
            except ValueError:
                raise WidgetError("Widget tokens must be a JSON object.", 400, "invalid_tokens") from None
        if not isinstance(raw, dict):
            raise WidgetError("Widget tokens must be a JSON object.", 400, "invalid_tokens")
        for name, value in raw.items():
            if name not in THEME_TOKENS:
                continue
            if not isinstance(value, str) or not _TOKEN_VALUE.fullmatch(value.strip()):
                raise WidgetError(f"Widget token {name} is not a plain CSS value.", 400, "invalid_tokens")
            palette[name] = value.strip()
    return Fit(w, h, density, tuple(sorted(palette.items())))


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
    with canvases.writing(path) as conn:
        canvases.mark_widgets_stale(conn, canvas_id)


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

            def log_message(self, fmt: str, *args: Any) -> None:
                logger.debug("gots widget bridge: %s", fmt % args if args else fmt)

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
                if body.get("write") is True:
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


def _draw(harness_url: str, request: Dict[str, Any], output_path: Path, key: RenderKey, timeout_s: float) -> None:
    """Draw ``key``'s widget viewport in a Chromium of its own and screenshot it to ``output_path``.

    The browser may reach the bridge the harness is served from, and nothing else.
    """
    width, height = canvases.WIDGET_VIEWPORTS[key.size]
    scale: float = WIDGET_SCALE
    if key.fit is not None:
        width, height, scale = key.fit.width, key.fit.height, key.fit.scale
    bridge = urlsplit(harness_url)
    allow = (bridge.netloc,) if bridge.scheme == "http" else ()
    with headless.page(timeout_s, allow=allow) as drawing:
        drawing.open(harness_url)
        drawing.emulate(width, height, key.mode, scale)
        drawing.call("window.canvasHarness.renderWidget", request, key.mode)
        drawing.screenshot(output_path)
        drawing.evaluate("window.canvasHarness.close()")


def _exec_render(
    harness_url: str, request: Dict[str, Any], output_path: Path, key: RenderKey, deadline: float
) -> None:
    """Runs one widget drawing serialized by ``_render_lock`` within ``deadline``.

    One drawing at a time keeps a host with many widgets to one extra Chromium, whatever the phone
    asks at once.
    """
    remaining = deadline - time.monotonic()
    if remaining <= 0 or not _render_lock.acquire(timeout=remaining):
        raise WidgetError("Widget render timed out waiting for browser.", 504, "widget_timeout")
    try:
        left = deadline - time.monotonic()
        if left <= 0:
            raise WidgetError("Widget render timed out.", 504, "widget_timeout")
        try:
            _draw(harness_url, request, output_path, key, left)
        except headless.HeadlessTimeout:
            raise WidgetError("Widget render timed out.", 504, "widget_timeout") from None
        except headless.HeadlessError as error:
            logger.debug("gots: the browser didn't finish a widget render", exc_info=True)
            raise WidgetError(str(error) or canvas_checks.FAILED, 502, "widget_render_failed") from None
        except Exception as error:
            logger.warning("gots: a widget render raised", exc_info=True)
            raise WidgetError(str(error) or canvas_checks.FAILED, 502, "widget_render_failed") from None
    finally:
        _render_lock.release()


def _read_cached(key: RenderKey) -> Optional[Dict[str, Any]]:
    if not key.path.exists():
        return None
    conn = connect(key.path)
    try:
        row = conn.execute(
            "SELECT version, etag, rendered_at, stale, file_path, last_error"
            " FROM canvas_widget_renders WHERE canvas_id = ? AND size = ? AND mode = ?",
            (key.canvas_id, key.variant, key.mode),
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
    key: RenderKey,
    target_version: int,
    target_docs_at: Optional[int],
    etag: str,
    rendered_at: int,
    final_path: Path,
) -> None:
    """Commits a completed render row; marks ``stale = 1`` if the canvas moved mid-render."""
    with canvases.writing(key.path) as conn:
        row = conn.execute(
            "SELECT version, (SELECT MAX(at) FROM canvas_docs WHERE canvas_id = canvases.id)"
            " FROM canvases WHERE id = ?",
            (key.canvas_id,),
        ).fetchone()
        if row is None:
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
            (
                key.canvas_id,
                key.variant,
                key.mode,
                target_version,
                etag,
                rendered_at,
                stale,
                str(final_path),
            ),
        )


def _record_error(key: RenderKey, message: str) -> None:
    """Records ``last_error`` on an existing cache row without creating a phantom empty row."""
    if not key.path.exists():
        return
    try:
        with canvases.writing(key.path) as conn:
            conn.execute(
                "UPDATE canvas_widget_renders SET last_error = ?"
                " WHERE canvas_id = ? AND size = ? AND mode = ?",
                (message[:500], key.canvas_id, key.variant, key.mode),
            )
    except sqlite3.Error:
        logger.debug("gots: couldn't record widget render error", exc_info=True)


async def _render_uncached(
    key: RenderKey,
    home: Path,
    src: Dict[str, Any],
    call_fn: Optional[CallFn],
) -> RenderResult:
    try:
        data, partial = await asyncio.to_thread(canvases.widget_snapshot, key.path, key.canvas_id)
    except canvases.CanvasError as error:
        raise WidgetError(str(error), error.status, error.code) from None

    try:
        harness_bytes = await asyncio.to_thread(canvas_checks.HARNESS.read_bytes)
    except OSError:
        raise WidgetError(canvas_checks.NO_HARNESS, 503, "widget_unavailable") from None

    widget_dir = canvases.folder_of(home, key.canvas_id) / canvases.WIDGETS_DIR
    await asyncio.to_thread(widget_dir.mkdir, parents=True, exist_ok=True)
    tmp_path = widget_dir / f".{key.variant}-{key.mode}.{secrets.token_hex(6)}.tmp.png"
    final_path = widget_dir / f"{key.variant}-{key.mode}.png"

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
            "size": key.size,
            **({"tokens": dict(key.fit.tokens)} if key.fit is not None and key.fit.tokens else {}),
            "callUrl": bridge.call_url,
            "callToken": bridge.token,
        }
        deadline = time.monotonic() + RENDER_TIMEOUT_S
        try:
            await asyncio.to_thread(_exec_render, bridge.harness_url, request, tmp_path, key, deadline)
            if not tmp_path.is_file():
                raise WidgetError(
                    "Widget render did not write a screenshot inside the widget folder.",
                    502,
                    "widget_render_failed",
                )
            png = await asyncio.to_thread(tmp_path.read_bytes)
            if len(png) <= len(PNG_MAGIC) or not png.startswith(PNG_MAGIC):
                raise WidgetError(
                    "Widget render did not produce a valid PNG.",
                    502,
                    "widget_render_failed",
                )
            await asyncio.to_thread(os.replace, tmp_path, final_path)
        except WidgetError as error:
            await asyncio.to_thread(_record_error, key, str(error))
            raise
        except Exception as error:
            wrapped = WidgetError(
                str(error) or canvas_checks.FAILED, 502, "widget_render_failed"
            )
            await asyncio.to_thread(_record_error, key, str(wrapped))
            raise wrapped from None

        etag = hashlib.sha256(png).hexdigest()[:16]
        rendered_at = int(time.time() * 1000)
        await asyncio.to_thread(
            _store_render,
            key,
            src["version"],
            src["docs_at"],
            etag,
            rendered_at,
            final_path,
        )
        return RenderResult(
            png=png,
            etag=etag,
            rendered_at=rendered_at,
            version=src["version"],
            size=key.size,
            mode=key.mode,
            from_cache=False,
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
    fit: Optional[Fit] = None,
    force: bool = False,
    call_fn: Optional[CallFn] = None,
) -> RenderResult:
    """Returns a widget PNG for ``canvas_id`` at ``size`` and ``mode``, using cache when fresh."""
    src = await asyncio.to_thread(canvases.widget_source, path, canvas_id)
    if src is None:
        raise WidgetError("There is no such canvas.", 404)
    if not src.get("widget_html"):
        raise WidgetError("This canvas has no widget.", 404, "no_widget")
    key = RenderKey(
        path=path,
        canvas_id=canvas_id,
        size=validate_size(size, src["widget_meta"]["default_size"]),
        mode=validate_mode(mode),
        fit=fit,
    )

    if not force:
        cached = await asyncio.to_thread(_read_cached, key)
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
                            size=key.size,
                            mode=key.mode,
                            from_cache=True,
                        )

    reason = await asyncio.to_thread(available)
    if reason:
        raise WidgetError(reason, 503, "widget_unavailable")

    loop = asyncio.get_running_loop()
    with _inflight_lock:
        entry = _inflight.get(key)
        if entry is not None and entry[0] is loop and not entry[1].done():
            task = entry[1]
        else:
            task = loop.create_task(_render_uncached(key, home, src, call_fn))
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
    fit: Optional[Fit] = None,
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
        fit=fit,
        force=True,
        call_fn=call_fn,
    )
