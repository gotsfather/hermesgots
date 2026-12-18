# The Smart cleanup prompt bench and eval

What the phone's Smart cleanup model does to a dictation, run on a development machine before an APK
is built. The prompt is the Android app's own raw resource,
`app-next/android/app/src/main/res/raw/smart_cleanup_prompt.txt`, so a prompt change is tested where
it lands instead of in the app's build.

The model is the same Coot Scribe 0.8B Q4_K_M GGUF the app downloads from
`Coot-AI/coot-scribe-0.8b`. The bench runs it CPU-only and greedy with the same prompt and token
budget the phone gives it, through the same deterministic pass the phone runs: `pipeline.py` is the
mirror of `SmartPass.kt` (ADR 0287). `--no-pass` runs the model alone, which is how a fixture shows
what the pass is for.

## Install

The bench is its own interpreter, not the app's and not the plugin's:

```bash
python3 -m venv .scratch/smart-venv
.scratch/smart-venv/bin/pip install -r bench/smart_cleanup/requirements.txt
```

Download the model once:

```bash
mkdir -p ~/.cache/gots-smart-cleanup
curl -L -o ~/.cache/gots-smart-cleanup/coot-scribe-0.8b-Q4_K_M.gguf \
  https://huggingface.co/Coot-AI/coot-scribe-0.8b/resolve/main/coot-scribe-0.8b-Q4_K_M.gguf
```

## Run

From the repository root:

```bash
.scratch/smart-venv/bin/python -m bench.smart_cleanup --self-check
.scratch/smart-venv/bin/python -m bench.smart_cleanup
.scratch/smart-venv/bin/python -m bench.smart_cleanup --no-pass
.scratch/smart-venv/bin/python -m bench.smart_cleanup --eval
.scratch/smart-venv/bin/python -m bench.smart_cleanup --eval --use formatting
.scratch/smart-venv/bin/python -m bench.smart_cleanup --prompt /tmp/candidate.txt --eval
.scratch/smart-venv/bin/python -m bench.smart_cleanup --fixture filler-cleanup --json
```

A missing `llama-cpp-python` or model file prints `skipped: …` and exits 0 rather than reporting a
pass. `--self-check` needs neither and checks the prompt file, fixtures, eval cases and checks.

| Flag | What it does |
| --- | --- |
| `--prompt PATH` | test another prompt file without changing the app's |
| `--model PATH` | use another GGUF file (default `~/.cache/gots-smart-cleanup/…`) |
| `--fixture NAME` | run one case (repeatable) |
| `--use USE` | run one use case, such as `corrections` or `safety` (repeatable) |
| `--eval` | run the wider use-case eval suite (`eval.json`) instead of `fixtures.json` |
| `--no-pass` | ask the model alone, with no deterministic pass around it |
| `--replay PATH` | evaluate saved replies from a JSON map instead of running the model |
| `--save-replies PATH` | write each case's reply as JSON |
| `--json` | print the whole record as JSON |
| `--self-check` | check the bench's own files and rules, with no model |

## Fixtures and checks

`fixtures.json` is the small regression suite that must stay green for a prompt change intended to
ship. `eval.json` is the broader model eval, grouped by use case, and reports a score by use case:

- `cleanup`: fillers, stutters, duplicated words and a run-on task list.
- `corrections`: "no wait" self-corrections keep the final version.
- `formatting`: spoken `new line`, quantities and clock times, a counted run as digits, and a
  list the speaker names: `Grocery list` as one `- ` item a line, `Number one` as `1. `.
- `safety`: questions, requests, "summarize this" and "translate this" commands, and named
  requests stay text, not answers.

The model's own prompt carries Coot Scribe's rules: remove fillers, stutters and false starts, keep
the corrected version of a self-correction, fix punctuation and capitalisation, and turn clearly
meant spoken symbols into symbols. Two shapes are not in its gift, and `pipeline.py` writes them: it
puts a named list on its own lines before the model reads the take, because Coot keeps a list it is
given and never makes one from prose, and it writes a counted run as digits after the reply, because
Coot writes a counted run back to words. A correction said between two items replaces the item before
it. A bare comma list in ordinary speech stays a sentence.

Each case is one dictated text and its checks. A check is one of:

- `equals`: the whole reply matches the string.
- `lines`: the non-empty lines match the list.
- `line_prefix`: every line starts with the string.
- `line_count`: the reply has this many non-empty lines.
- `contains`, `not_contains`: substrings, case-insensitive.
- `regex`, `not_regex`: Python regular expressions over the whole reply.
- `no_bullets`: no line starts with `- `, `* `, `• ` or `1. `.

`pass_cases.txt` is the list of shapes the pass itself must write, one case a line: the words as
heard, a tab, the words that land. `SmartPassTest` (the phone's JVM tier) and `--self-check` both read
it, so a rule that lands in the Kotlin pass and not in the Python mirror fails on both.

Add a fixture before changing the prompt, watch it fail, then change the prompt and watch every
fixture pass. Use `--eval` to see which use cases a prompt candidate still misses, and
`--save-replies` to compare two runs. The eval exits 1 when a case fails, so it is a score to
improve, not a gate that must be green on every prompt.
