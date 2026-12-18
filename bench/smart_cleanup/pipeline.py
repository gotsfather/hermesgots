"""The deterministic half of Smart cleanup, mirrored in Kotlin (`SmartText.prepare` and `settle`).

Directives and guards the local 0.8B model cannot do reliably are handled here: spoken punctuation,
new lines, bullet points, numbered lists, self-corrections, number words, plain item lists, request
prefixes and loose model replies. The model still cleans ordinary dictation; this layer keeps the
fixed shapes fixed.

A list becomes lines only when the speaker names one: "Grocery list", "make a list" or "bullet
point". A bare comma list in ordinary speech stays a sentence, because bulleting every one of them
turned prose into a list.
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
FILLERS = set("um uh er erm ah".split())
REQUEST_VERB = re.compile(
    r"^\s*please\s+(tell|remind|ask|email|message|text|call|send|book|buy|order)\s+", re.I
)
REQUEST_COMMAND = re.compile(
    r"^\s*(summarize|translate|rewrite|explain|proofread|fix)\s+this\s*:?\s*", re.I
)
BULLET_DIRECTIVE = re.compile(r"\bbullet points?\b", re.I)
LIST_CUE = re.compile(r"\b(list|lists)\b", re.I)
NO_WAIT = re.compile(r"\bno[\s,.;:!?\-–—]*wait\b", re.I)
NEW_LINE = re.compile(r"\s*\bnew line\b\s*", re.I)
# A spoken correction between two items of a named list: the item after it replaces the one before.
CORRECTION = re.compile(r"^(?:oh no|no wait|scratch that|i mean|actually|sorry)[.!,]?$", re.I)
# "number one", "number two" and the words a take counts items with.
ORDINAL_WORD = r"(?:" + "|".join(ONES) + "|" + "|".join(TENS) + ")"
ORDINAL = re.compile(rf"\bnumber\s+({ORDINAL_WORD})\b", re.I)
NUMBERED_LINE = re.compile(r"^\d+[.)]\s+")
SENTENCE = re.compile(r"[^.!?]+[.!?]*")


def _counted_run(text: str) -> str:
    """A run of counted numbers said as words reads as digits: "one, two, three" → "1, 2, 3"."""
    def swap(match: re.Match[str]) -> str:
        found = [part.strip() for part in re.split(r",|\band\b", match.group(0))]
        numbers = [ONES.get(word.lower()) for word in found]
        if len(numbers) < 2 or any(number is None for number in numbers):
            return match.group(0)
        return ", ".join(str(number) for number in numbers)

    pattern = (
        r"\b" + ORDINAL_WORD + r"\b(?:\s*(?:,|and)\s*\b" + ORDINAL_WORD + r"\b)+"
    )
    return re.sub(pattern, swap, text, flags=re.I)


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


def _items(text: str) -> list[str]:
    """The items a named list says, with a correction dropping the item it replaces."""
    said: list[str] = []
    for sentence in SENTENCE.findall(text):
        spoken = " ".join(sentence.split()).strip(" ,.;")
        if not spoken:
            continue
        if CORRECTION.match(spoken):
            said.append("\x00")
            continue
        for part in re.split(r",|\band\b", spoken):
            item = " ".join(part.split()).strip(" ,.;:")
            while item and item.split()[0].lower() in FILLERS:
                item = " ".join(item.split()[1:])
            if item:
                said.append(item)
    items: list[str] = []
    replaced = False
    for item in said:
        if item == "\x00":
            replaced = True
            continue
        if replaced and items:
            items[-1] = item
        else:
            items.append(item)
        replaced = False
    return items


def _numbered_list(text: str) -> str | None:
    """A list the speaker numbers: "Number one. Do this. Number two. Do that." → "1. …\\n2. …"."""
    lines: list[str] = []
    current: str | None = None
    for sentence in SENTENCE.findall(text):
        spoken = " ".join(sentence.split()).strip()
        if not spoken:
            continue
        found = ORDINAL.search(spoken)
        if found:
            if current:
                lines.append(current.strip(" ,.;:"))
            number = ONES.get(found.group(1).lower())
            if number is None:
                number = TENS.get(found.group(1).lower())
            rest = spoken[found.end():].strip(" ,.;:")
            current = f"{number}. {rest}" if rest else f"{number}." 
            continue
        if current is None:
            return None
        current = f"{current} {spoken}".strip()
    if current:
        lines.append(current.strip(" ,.;:"))
    if len(lines) < 2:
        return None
    return "\n".join(lines)


def _named_list(text: str) -> str | None:
    """A list the speaker names: "Grocery list. Apples, mangoes." → a heading and one item a line."""
    sentences = [s for s in SENTENCE.findall(text) if s.strip()]
    if len(sentences) < 2:
        return None
    heading = " ".join(sentences[0].split()).strip(" ,.;:")
    if not LIST_CUE.search(heading) or heading.lower().startswith(("make", "create", "write")):
        return None
    listed = _items(" ".join(sentences[1:]))
    if len(listed) < 2:
        return None
    return heading + ":" + "\n" + "\n".join("- " + item for item in listed)


class Prepared(NamedTuple):
    text: str
    changed: bool


def prepare(said: str) -> Prepared:
    original = " ".join(said.split())
    text = original
    numbered = _numbered_list(text)
    if numbered:
        return Prepared(numbered, numbered != original)
    if BULLET_DIRECTIVE.search(text):
        parts = BULLET_DIRECTIVE.split(text)
        prefix = parts[0].strip(" :,.")
        if re.fullmatch(r"(?i)(make|create|give me|write)\s+a\s+list", prefix):
            prefix = ""
        items = [part.strip(" ,.") for part in parts[1:] if part.strip(" ,.")]
        if items:
            text = (prefix + "\n" if prefix else "") + "\n".join("- " + item for item in items)
    else:
        named = _named_list(text)
        if named:
            return Prepared(named, named != original)
        # A correction in prose keeps only what was said after it; a list's own correction is the
        # item that replaces another, which `_items` has already read.
        corrections = list(NO_WAIT.finditer(text))
        if corrections:
            text = text[corrections[-1].end() :].strip(" ,.;:")
        for name, symbol in sorted(PUNCT.items(), key=lambda pair: -len(pair[0])):
            pattern = r"\s*\b" + name.replace(" ", r"\s+") + r"\b\s*"
            text = re.sub(pattern, lambda _match, sym=symbol: sym + " ", text, flags=re.I)
        text = re.sub(r"[ ]+", " ", text).strip()
        text = re.sub(r"\s+([,.;:!?])", r"\1", text).strip()
        text = NEW_LINE.sub("\n", text)
        text = "\n".join(_number_words(line) for line in text.split("\n"))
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
        if NUMBERED_LINE.match(expected) and not NUMBERED_LINE.match(got):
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


FILENAME = re.compile(r"^[\w./-]*[./][\w./-]*$")


def _head(line: str) -> str:
    """A line's first letter in capitals, and a list item's too: "mangoes" reads "Mangoes"."""
    if not line.startswith("- "):
        return _capitalize(line)
    item = line[2:]
    first = item.split()[0] if item.split() else ""
    if FILENAME.match(first) or first.isupper():
        return line
    return "- " + _capitalize(item)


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
    lines = [_head(line) for line in lines]
    fixed: list[str] = []
    for index, line in enumerate(lines):
        last = index == len(lines) - 1
        if line.startswith("- ") or re.search(r"[.!?:;]$", line):
            fixed.append(line)
            continue
        # A numbered item keeps its own punctuation until the list ends, where the sentence does.
        if NUMBERED_LINE.match(line) and not last:
            fixed.append(line)
            continue
        fixed.append(line + ".")
    text = "\n".join(_counted_run(line) for line in fixed)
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