"""Versioned widget layout grammar: a tiny declarative, read-only snapshot surface.

No HTML, code, URLs, network requests or tool calls are interpreted by this format.
The same layout and canvas-owned documents are drawn by Gots and Android locally.
"""
from __future__ import annotations

import math
import re
from typing import Any, Dict

ACCENTS = ("blue", "teal", "green", "amber", "rose", "violet")
TYPES = ("metric", "progress", "sparkline", "list", "text")
FIELD = re.compile(r"[A-Za-z0-9_]{1,64}\Z")


def _text(value: Any, label: str, limit: int = 80) -> str:
    if not isinstance(value, str) or not value.strip() or len(value.encode("utf-16-le", "surrogatepass")) // 2 > limit:
        raise ValueError(f"Widget layout {label} must be nonempty text (at most {limit} UTF-16 code units).")
    return value


def _field(value: Any, label: str) -> str:
    if not isinstance(value, str) or not FIELD.fullmatch(value):
        raise ValueError(f"Widget layout {label} is a simple document field name.")
    return value


def _number(value: Any) -> bool:
    return isinstance(value, (int, float)) and not isinstance(value, bool) and abs(value) <= 1e15 and math.isfinite(value)


def _scalar(value: Any, label: str) -> Any:
    if _number(value) or isinstance(value, bool):
        return value
    return _text(value, label, 160)


def _selection(raw: Dict[str, Any]) -> Dict[str, Any]:
    selected = {"collection": _text(raw.get("collection"), "collection", 128)}
    if "where" in raw:
        where = raw["where"]
        if not isinstance(where, dict) or set(where) not in ({"field", "equals"}, {"field", "today"}):
            raise ValueError("Widget layout where is {field, equals} or {field, today: true}.")
        condition = {"field": _field(where["field"], "where.field")}
        if "today" in where:
            if where["today"] is not True:
                raise ValueError("Widget layout today must be true.")
            condition["today"] = True
        else:
            condition["equals"] = _scalar(where["equals"], "where.equals")
        selected["where"] = condition
    return selected


def _value(raw: Any) -> Any:
    if not isinstance(raw, dict):
        return _scalar(raw, "value")
    op = raw.get("op")
    if op not in ("count", "sum", "average", "latest"):
        raise ValueError("Widget layout binding op is count, sum, average or latest.")
    if set(raw) - {"op", "collection", "field", "where"}:
        raise ValueError("Widget layout binding has unknown fields.")
    binding = {"op": op, **_selection(raw)}
    if op != "count":
        binding["field"] = _field(raw.get("field"), "value.field")
    return binding


def validate(raw: Any) -> Dict[str, Any]:
    if not isinstance(raw, dict) or type(raw.get("version")) is not int or raw["version"] != 1:
        raise ValueError("Widget layout needs version 1.")
    if set(raw) - {"version", "title", "accent", "blocks"}:
        raise ValueError("Widget layout has unknown fields.")
    accent = raw.get("accent", "blue")
    if accent not in ACCENTS:
        raise ValueError("Widget layout accent must be blue, teal, green, amber, rose or violet.")
    blocks = raw.get("blocks")
    if not isinstance(blocks, list) or not 1 <= len(blocks) <= 4:
        raise ValueError("Widget layout has one to four blocks, in display priority order.")
    result = []
    for block in blocks:
        if not isinstance(block, dict) or block.get("type") not in TYPES:
            raise ValueError("Widget block type is metric, progress, sparkline, list or text.")
        kind = block["type"]
        normalized = {"type": kind, "label": _text(block.get("label"), "label", 48)}
        accepted = {"type", "label"}
        if kind in ("metric", "text", "progress"):
            accepted.add("value")
            normalized["value"] = _value(block.get("value"))
        if kind == "metric" and "suffix" in block:
            accepted.add("suffix")
            normalized["suffix"] = _text(block["suffix"], "suffix", 12)
        if kind == "progress":
            accepted.add("total")
            normalized["total"] = _value(block.get("total"))
        if kind in ("list", "sparkline"):
            accepted |= {"collection", "field", "where", "limit"}
            normalized.update(_selection(block))
            normalized["field"] = _field(block.get("field"), "block.field")
            limit = block.get("limit", 3 if kind == "list" else 12)
            if type(limit) is not int or not 1 <= limit <= (5 if kind == "list" else 24):
                raise ValueError("Widget block limit is 1–5 for lists or 1–24 for charts.")
            normalized["limit"] = limit
        if set(block) - accepted:
            raise ValueError("Widget block has unknown fields.")
        result.append(normalized)
    return {"version": 1, "title": _text(raw.get("title"), "title", 64), "accent": accent, "blocks": result}


def fields(layout: Dict[str, Any]) -> Dict[str, set[str]]:
    """Only the collection/fields a local widget can actually draw; do not carry unrelated docs."""
    result: Dict[str, set[str]] = {}
    def add(binding: Any) -> None:
        if not isinstance(binding, dict) or "collection" not in binding:
            return
        names = result.setdefault(binding["collection"], set())
        if binding.get("field"):
            names.add(binding["field"])
        if binding.get("where"):
            names.add(binding["where"]["field"])
    for block in layout["blocks"]:
        add(block)
        add(block.get("value"))
        add(block.get("total"))
    return result
