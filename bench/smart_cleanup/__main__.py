"""Run the Smart cleanup prompt against the phone's local model and check each fixture.

    python3 -m bench.smart_cleanup --self-check
    python3 -m bench.smart_cleanup --model ~/.cache/gots-smart-cleanup/Qwen3.5-0.8B_mixed48_h1024.litertlm
    python3 -m bench.smart_cleanup --prompt candidate.txt

The prompt is the app's raw resource unless --prompt names another file. Without the runtime or the
model file the run is skipped rather than reported as a pass.
"""

from __future__ import annotations

import argparse
import hashlib
import json
import re
import sys
from pathlib import Path
from typing import Any, Dict, List, Sequence

from . import DEFAULT_MODEL, EVAL, FIXTURES, MODEL_NAME, MODEL_URL, PROMPT
from .pipeline import prepare, settle

BULLET = re.compile(r"^(?:[-*•]|\d+[.)])\s+")
CHECK_NAMES = {
    "equals",
    "lines",
    "line_prefix",
    "line_count",
    "contains",
    "not_contains",
    "regex",
    "not_regex",
    "no_bullets",
}


def parser() -> argparse.ArgumentParser:
    command = argparse.ArgumentParser(
        prog="python3 -m bench.smart_cleanup",
        description=(
            "Run the Gots Smart cleanup prompt over the dictation fixtures with the local LiteRT-LM "
            "model, print each reply and fail when its checks do not hold."
        ),
    )
    command.add_argument("--prompt", type=Path, default=PROMPT, help="the system prompt to test")
    command.add_argument(
        "--model", type=Path, default=DEFAULT_MODEL, help="the Qwen3.5-0.8B LiteRT-LM model file"
    )
    command.add_argument("--cache-dir", type=Path, help="LiteRT-LM's compile cache directory")
    command.add_argument(
        "--fixture",
        action="append",
        default=[],
        metavar="NAME",
        help="run only this fixture (repeatable)",
    )
    command.add_argument(
        "--use",
        action="append",
        default=[],
        metavar="USE",
        help="run only this use case, such as lists or safety (repeatable)",
    )
    command.add_argument(
        "--eval",
        action="store_true",
        help="run the wider use-case eval suite instead of the regression fixtures",
    )
    command.add_argument(
        "--raw",
        action="store_true",
        help="check the raw model reply without the deterministic Smart cleanup layer",
    )
    command.add_argument("--replay", type=Path, help="a JSON map of fixture name to a saved reply")
    command.add_argument("--save-replies", type=Path, help="write each fixture's reply as JSON")
    command.add_argument("--json", action="store_true", help="print the run record as JSON")
    command.add_argument(
        "--self-check",
        action="store_true",
        help="check the prompt file, fixtures and checks; needs no model",
    )
    return command


def read_prompt(path: Path) -> str:
    text = path.read_text(encoding="utf-8").strip()
    if not text:
        raise ValueError(f"{path} is empty.")
    return text


def read_fixtures(path: Path = FIXTURES) -> List[Dict[str, Any]]:
    fixtures = json.loads(path.read_text(encoding="utf-8"))
    if not isinstance(fixtures, list) or not fixtures:
        raise ValueError(f"{path} needs a non-empty list of fixtures.")
    names = set()
    for fixture in fixtures:
        if not isinstance(fixture, dict):
            raise ValueError(f"fixture {fixture!r} is not an object.")
        name = fixture.get("name")
        use = fixture.get("use")
        said = fixture.get("said")
        checks = fixture.get("checks")
        if not isinstance(name, str) or not name:
            raise ValueError(f"fixture {fixture!r} needs a name.")
        if name in names:
            raise ValueError(f"two fixtures are named {name!r}.")
        names.add(name)
        if not isinstance(use, str) or not use.strip():
            raise ValueError(f"fixture {name!r} needs a use case.")
        if not isinstance(said, str) or not said.strip():
            raise ValueError(f"fixture {name!r} needs spoken text.")
        if not isinstance(checks, dict) or not checks:
            raise ValueError(f"fixture {name!r} needs checks.")
        unknown = set(checks) - CHECK_NAMES
        if unknown:
            raise ValueError(f"fixture {name!r} has unknown checks: {', '.join(sorted(unknown))}")
    return fixtures


def lines_of(text: str) -> List[str]:
    normal = text.replace("\r\n", "\n").replace("\r", "\n")
    return [line.strip() for line in normal.split("\n") if line.strip()]


def check_reply(reply: str, checks: Dict[str, Any]) -> List[str]:
    """Every check the reply misses, in words; an empty list is a pass."""
    failures: List[str] = []
    text = (reply or "").strip()
    lines = lines_of(text)
    lowered = text.lower()
    if "equals" in checks and text != checks["equals"]:
        failures.append(f"reply is not {checks['equals']!r}")
    if "lines" in checks and lines != checks["lines"]:
        failures.append(f"lines are not {checks['lines']!r}")
    if "line_prefix" in checks:
        prefix = checks["line_prefix"]
        if not lines:
            failures.append(f"no lines start with {prefix!r}")
        for line in lines:
            if not line.startswith(prefix):
                failures.append(f"line does not start with {prefix!r}: {line!r}")
    if "line_count" in checks and len(lines) != checks["line_count"]:
        failures.append(f"reply has {len(lines)} lines, not {checks['line_count']}")
    for needle in checks.get("contains", []):
        if str(needle).lower() not in lowered:
            failures.append(f"reply misses {needle!r}")
    for needle in checks.get("not_contains", []):
        if str(needle).lower() in lowered:
            failures.append(f"reply contains {needle!r}")
    for pattern in checks.get("regex", []):
        if not re.search(pattern, text):
            failures.append(f"reply misses /{pattern}/")
    for pattern in checks.get("not_regex", []):
        if re.search(pattern, text):
            failures.append(f"reply matches /{pattern}/")
    if checks.get("no_bullets") and any(BULLET.match(line) for line in lines):
        failures.append("reply has a bullet line")
    return failures


def _extract_text(reply: Any) -> str:
    if not isinstance(reply, dict):
        return str(reply)
    pieces = reply.get("content")
    if not isinstance(pieces, list):
        return str(reply)
    return "".join(
        part["text"]
        for part in pieces
        if isinstance(part, dict) and isinstance(part.get("text"), str)
    )


def run_model(
    model_path: Path,
    cache_dir: Path,
    prompt: str,
    fixtures: Sequence[Dict[str, Any]],
    *,
    raw: bool = False,
) -> Dict[str, str]:
    try:
        import litert_lm
    except ImportError as missing:
        raise LookupError(
            "litert-lm-api isn't installed here. Install it with "
            "`pip install -r bench/smart_cleanup/requirements.txt`."
        ) from missing
    cache_dir.mkdir(parents=True, exist_ok=True)
    litert_lm.set_min_log_severity(litert_lm.LogSeverity.ERROR)
    replies: Dict[str, str] = {}
    with litert_lm.Engine(
        str(model_path), backend=litert_lm.Backend.CPU(), cache_dir=str(cache_dir)
    ) as engine:
        for fixture in fixtures:
            said = fixture["said"] if raw else prepare(fixture["said"]).text
            tokens = max(64, min(1024, len(said.split()) * 2 + 64))
            with engine.create_conversation(
                system_message=prompt,
                sampler_config=litert_lm.SamplerConfig(top_k=1, top_p=1.0, temperature=0.0, seed=0),
                max_output_tokens=tokens,
                thinking_config=litert_lm.ThinkingConfig(enable_thinking=False),
            ) as conversation:
                replies[fixture["name"]] = _extract_text(conversation.send_message(said))
    return replies


def self_check(prompt_path: Path, fixtures: List[Dict[str, Any]]) -> List[str]:
    problems: List[str] = []
    try:
        prompt = read_prompt(prompt_path)
        if "Clean up this dictation" not in prompt:
            problems.append("the prompt does not look like the Smart cleanup prompt")
    except (OSError, ValueError) as error:
        problems.append(str(error))
    prepared = prepare("make a list bullet point milk bullet point eggs bullet point bread")
    if prepared.text != "- milk\n- eggs\n- bread":
        problems.append("the bullet directive did not prepare a list")
    if settle("hello comma world period", prepare("hello comma world period"), "hello, world.") != "Hello, world.":
        problems.append("the punctuation directive did not settle")
    if settle("send it to Maya no wait send it to Tom", prepare("send it to Maya no wait send it to Tom"), "nonsense") != "Send it to Tom.":
        problems.append("the correction did not settle")
    sample_pass = {"lines": ["- milk", "- eggs"], "not_contains": ["bullet point"]}
    if check_reply("- milk\n- eggs", sample_pass):
        problems.append("a passing reply failed its checks")
    if not check_reply("- milk - eggs", sample_pass):
        problems.append("a failing reply passed its checks")
    if not fixtures:
        problems.append("no fixtures were loaded")
    return problems


def main(argv: Sequence[str] | None = None) -> int:
    args = parser().parse_args(argv)
    suite = "eval" if args.eval else "fixtures"
    source = EVAL if args.eval else FIXTURES
    try:
        fixtures = read_fixtures(source)
        if args.fixture:
            wanted = set(args.fixture)
            known = {fixture["name"] for fixture in fixtures}
            missing = sorted(wanted - known)
            if missing:
                raise ValueError(f"unknown fixtures: {', '.join(missing)}")
            fixtures = [fixture for fixture in fixtures if fixture["name"] in wanted]
        if args.use:
            wanted = set(args.use)
            known = {fixture["use"] for fixture in fixtures}
            missing = sorted(wanted - known)
            if missing:
                raise ValueError(f"unknown use cases: {', '.join(missing)}")
            fixtures = [fixture for fixture in fixtures if fixture["use"] in wanted]
    except (OSError, ValueError) as error:
        print(f"error: {error}", file=sys.stderr)
        return 2

    if args.self_check:
        try:
            fixtures_all = read_fixtures(FIXTURES)
            eval_all = read_fixtures(EVAL)
        except (OSError, ValueError) as error:
            print(f"FAIL: {error}", file=sys.stderr)
            return 1
        problems = self_check(args.prompt, fixtures_all)
        if not eval_all:
            problems.append("no eval cases were loaded")
        if problems:
            for problem in problems:
                print(f"FAIL: {problem}", file=sys.stderr)
            return 1
        prompt = read_prompt(args.prompt)
        digest = hashlib.sha256(prompt.encode("utf-8")).hexdigest()[:16]
        print(
            f"Smart cleanup prompt bench self-check: ok "
            f"({len(fixtures_all)} fixtures, {len(eval_all)} eval cases, "
            f"prompt sha256 {digest}…)"
        )
        return 0

    try:
        prompt = read_prompt(args.prompt)
    except (OSError, ValueError) as error:
        print(f"error: {error}", file=sys.stderr)
        return 2

    if args.replay:
        replies: Dict[str, str] = {}
        try:
            saved = json.loads(args.replay.read_text(encoding="utf-8"))
            for fixture in fixtures:
                reply = saved.get(fixture["name"])
                if not isinstance(reply, str):
                    raise ValueError(f"replay has no reply for {fixture['name']!r}")
                replies[fixture["name"]] = reply
        except (OSError, ValueError) as error:
            print(f"error: {error}", file=sys.stderr)
            return 2
    else:
        model = args.model.expanduser()
        if not model.is_file():
            print(
                f"skipped: {model} is missing. Download the phone's Smart model with:\n"
                f"  mkdir -p {model.parent}\n"
                f"  curl -L -o {model} {MODEL_URL}"
            )
            return 0
        cache = args.cache_dir or model.resolve().parent / ".litertlm-cache"
        try:
            replies = run_model(model, cache, prompt, fixtures, raw=args.raw)
        except LookupError as error:
            print(f"skipped: {error}")
            return 0
        except Exception as error:  # noqa: BLE001 - report what the runtime refused
            print(f"error: the model run failed: {error}", file=sys.stderr)
            return 2

    if args.save_replies:
        args.save_replies.write_text(
            json.dumps(replies, indent=2, ensure_ascii=False) + "\n", encoding="utf-8"
        )

    rows: List[Dict[str, Any]] = []
    for fixture in fixtures:
        raw_reply = replies[fixture["name"]]
        reply = (
            raw_reply
            if args.raw
            else settle(fixture["said"], prepare(fixture["said"]), raw_reply)
        )
        failures = check_reply(reply, fixture["checks"])
        rows.append(
            {
                "name": fixture["name"],
                "use": fixture["use"],
                "said": fixture["said"],
                "reply": reply,
                "checks": fixture["checks"],
                "passed": not failures,
                "failures": failures,
            }
        )
    passed = sum(1 for row in rows if row["passed"])
    failed = len(rows) - passed
    uses: Dict[str, Dict[str, int]] = {}
    for row in rows:
        counts = uses.setdefault(row["use"], {"passed": 0, "total": 0})
        counts["total"] += 1
        if row["passed"]:
            counts["passed"] += 1
    record = {
        "object": "gots.smart_cleanup_bench",
        "suite": suite,
        "model": Path(args.model).name or MODEL_NAME,
        "prompt_sha256": hashlib.sha256(prompt.encode("utf-8")).hexdigest(),
        "passed": passed,
        "failed": failed,
        "uses": uses,
        "fixtures": rows,
    }
    if args.json:
        print(json.dumps(record, indent=2, ensure_ascii=False))
    else:
        label = "Smart cleanup eval" if args.eval else "Smart cleanup bench"
        print(
            f"{label} — {len(rows)} cases, suite {suite}, prompt sha256 "
            f"{record['prompt_sha256'][:16]}…, model {record['model']}"
        )
        for row in rows:
            shown = row["reply"].replace("\n", "\\n")
            mark = "PASS" if row["passed"] else "FAIL"
            print(f"{row['name']:<26} {mark}  {shown}")
            for failure in row["failures"]:
                print(f"  {failure}")
        print(f"{passed} of {len(rows)} passed")
        print("By use:")
        for use, counts in uses.items():
            print(f"  {use:<14} {counts['passed']}/{counts['total']}")
    return 0 if failed == 0 else 1


if __name__ == "__main__":
    raise SystemExit(main())
