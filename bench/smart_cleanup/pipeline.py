"""The deterministic half of Smart cleanup, mirrored in Kotlin (`SmartText.prepare` and `settle`).

Directives and guards the local 0.8B model cannot do reliably are handled here: spoken punctuation,
new lines, bullet points, self-corrections, number words, plain item lists, request prefixes and
loose model replies. The model still cleans ordinary dictation; this layer keeps the fixed shapes
fixed.
"""

from __future__ import annotations

import re
from typing import NamedTuple

PUNCT: dict[str, str] = {
    "question mark": "?",
    "exclamation mark": "!",
    "comma": ",",
    "period": ".",
    "colon": ":",
    "semicolon": ";",
}
ONES: dict[str, int] = {
    word: number
    for number, word in enumerate(
        "zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen "
        "fifteen sixteen seventeen eighteen nineteen".split()
    )
}
TENS: dict[str, int] = {word: (index + 2) * 10 for index, word in enumerate(
    "twenty thirty forty fifty sixty seventy eighty ninety".split()
)}
UNITS = set(
    "dollars dollar minutes minute hours hour days day weeks week months month years year "
    "items item people person".split()
)
NON_LIST = set(
    """the a an to of in on at for and or but is are was were be been do does did can could will
    would should must have has had i you he she it we they my your his her its our their this that
    these those not no yes please hi hello thanks thank what when where who why how which up down
    out over new line call tell remind email message text send book buy order pick put get go come
    see make create write add move moved start stop open close read check ask answer say talk pay
    clean fix help need want know think feel take give find keep let show follow plan schedule
    reschedule summarize translate rewrite speak""".split()
)
REQUEST_VERB = re.compile(
    r"^\s*please\s+(tell|remind|ask|email|message|text|call|send|book|buy|order)\s+", re.I
)
REQUEST_COMMAND = re.compile(
    r"^\s*(summarize|translate|rewrite|explain|proofread|fix)\s+this\s*:?\s*", re.I
)
BULLET_DIRECTIVE = re.compile(r"\bbullet points?\b", re.I)
NO_WAIT = re.compile(r"\bno[\s,.;:!?\-–—]*wait\b", re.I)
NEW_LINE = re.compile(r"\s*\bnew line\b\s*", re.I)


class Prepared(NamedTuple):
    text: str
    changed: bool


def _number_words(text: str) -> str:
    words = text.split()
    out = []
    i = 0
    while i < len(words):
        raw = words[i]
        word = re.sub(r"[^a-z]", "", raw.lower())
        nxt_raw = words[i + 1] if i + 1 < len(words) else ""
        nxt = re.sub(r"[^a-z]", "", nxt_raw.lower())
        if word in TENS and nxt in ONES and ONES[nxt] < 10:
            out.append(str(TENS[word] + ONES[nxt]))
            i += 2
            continue
        if word in ONES and 1 <= ONES[word] <= 12 and nxt in TENS:
            out.append(f"{ONES[word]}:{TENS[nxt]}")
            i += 2
            continue
        if word in TENS:
            out.append(str(TENS[word]))
            i += 1
            continue
        if word in ONES and 1 <= ONES[word] <= 19 and nxt in UNITS:
            out.append(str(ONES[word]))
            i += 1
            continue
        out.append(raw)
        i += 1
    return " ".join(out)


def _bare_list(text: str) -> str | None:
    if "\n" in text:
        return None
    clean = text.strip().rstrip(".!?").strip()
    if not clean:
        return None
    comma = "," in clean
    raw = [word for word in re.split(r"[\s,]+", clean) if word]
    items = [
        word
        for index, word in enumerate(raw)
        if not (comma and index > 0 and word.lower() == "and")
    ]
    if len(items) < 2 or any(not re.fullmatch(r"[A-Za-z]+", word) for word in items):
        return None
    if any(word.lower() in NON_LIST for word in items):
        return None
    lower_first = all(word[0].islower() for word in items[1:])
    shown = [word.lower() for word in items] if lower_first else items
    return "\n".join("- " + word for word in shown)


def prepare(said: str) -> Prepared:
    original = " ".join(said.split())
    text = original
    corrections = list(NO_WAIT.finditer(text))
    if corrections:
        text = text[corrections[-1].end():].strip(" ,.;:")
    if BULLET_DIRECTIVE.search(text):
        parts = BULLET_DIRECTIVE.split(text)
        prefix = parts[0].strip(" :,.")
        if re.fullmatch(r"(?i)(make|create|give me|write)\s+a\s+list", prefix):
            prefix = ""
        items = [part.strip(" ,.") for part in parts[1:] if part.strip(" ,.")]
        if items:
            text = (prefix + "\n" if prefix else "") + "\n".join("- " + item for item in items)
    else:
        for name, symbol in sorted(PUNCT.items(), key=lambda pair: -len(pair[0])):
            pattern = r"\s*\b" + name.replace(" ", r"\s+") + r"\b\s*"
            text = re.sub(pattern, lambda _match, sym=symbol: sym + " ", text, flags=re.I)
        text = re.sub(r"[ ]+", " ", text).strip()
        text = re.sub(r"\s+([,.;:!?])", r"\1", text).strip()
        text = NEW_LINE.sub("\n", text)
        text = "\n".join(_number_words(line) for line in text.split("\n"))
        if not re.search(r"\bcomma\b|\bperiod\b", text, flags=re.I):
            maybe = _bare_list(text)
            if maybe:
                text = maybe
    return Prepared(text, text != original)


def _sane(prepared: str, reply: str) -> str | None:
    p_lines = [" ".join(line.split()) for line in prepared.split("\n") if line.strip()]
    r_lines = [
        " ".join(line.split())
        for line in reply.strip().replace("\r\n", "\n").split("\n")
        if line.strip()
    ]
    r_lines = [line for line in r_lines if re.sub(r"[-*•\s]", "", line)]
    if len(r_lines) != len(p_lines):
        return None
    if len(r_lines) != len(set(r_lines)):
        return None
    for expected, got in zip(p_lines, r_lines):
        if expected.startswith("- ") and not got.startswith("- "):
            return None
        if not expected.startswith("- ") and got.startswith("- "):
            return None
        expected_words = set(re.findall(r"[a-z0-9]+", expected.lower()))
        got_words = set(re.findall(r"[a-z0-9]+", got.lower()))
        if expected_words and got_words and not (expected_words & got_words):
            return None
    return "\n".join(r_lines)


def _capitalize(line: str) -> str:
    match = re.search(r"[A-Za-z]", line)
    if not match:
        return line
    at = match.start()
    return line[:at] + line[at].upper() + line[at + 1 :]


def settle(said: str, prepared: Prepared, reply: str) -> str:
    chosen = _sane(prepared.text, reply) if prepared.changed else reply
    if chosen is None:
        chosen = prepared.text
    text = chosen.strip()
    lines = [
        " ".join(line.split())
        for line in text.replace("\r\n", "\n").split("\n")
        if line.strip()
    ]
    lines = [line if line.startswith("- ") else _capitalize(line) for line in lines]
    lines = [
        line if line.startswith("- ") or re.search(r"[.!?]$", line) else line + "."
        for line in lines
    ]
    text = "\n".join(lines)
    command = REQUEST_COMMAND.match(said)
    if command and command.group(1).lower() not in text.lower():
        prefix = command.group(0).strip()
        if not prefix.endswith(":"):
            prefix += ":"
        body = text[0].lower() + text[1:] if text else text
        text = (_capitalize(prefix) + " " + body).strip()
    request = REQUEST_VERB.match(said)
    if request and request.group(1).lower() not in text.lower():
        text = ("Please " + request.group(1).lower() + " " + text).strip()
    return text
