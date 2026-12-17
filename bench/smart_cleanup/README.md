# The Smart cleanup prompt bench and eval

What the phone's Smart cleanup model does to a dictation, run on a development machine before an APK
is built. The prompt is the Android app's own raw resource,
`app-next/android/app/src/main/res/raw/smart_cleanup_prompt.txt`, so a prompt change is tested where
it lands instead of in the app's build.

The model is the same Qwen3.5-0.8B LiteRT-LM file the app downloads. The bench runs it CPU-only,
greedy, thinking off, and with the same token budget the app gives the conversation. By default it
also runs the deterministic layer `SmartText` applies around the model (`bench/smart_cleanup/pipeline.py`),
so the result is what the phone types; `--raw` checks the model reply alone for prompt-only work.

## Install

The bench is its own interpreter, not the app's and not the plugin's:

```bash
python3 -m venv .scratch/smart-venv
.scratch/smart-venv/bin/pip install -r bench/smart_cleanup/requirements.txt
```

Download the model once:

```bash
mkdir -p ~/.cache/gots-smart-cleanup
curl -L -o ~/.cache/gots-smart-cleanup/Qwen3.5-0.8B_mixed48_h1024.litertlm \
  https://huggingface.co/litert-community/Qwen3.5-0.8B/resolve/main/Qwen3.5-0.8B_mixed48_h1024.litertlm
```

## Run

From the repository root:

```bash
.scratch/smart-venv/bin/python -m bench.smart_cleanup --self-check
.scratch/smart-venv/bin/python -m bench.smart_cleanup
.scratch/smart-venv/bin/python -m bench.smart_cleanup --eval
.scratch/smart-venv/bin/python -m bench.smart_cleanup --eval --use formatting
.scratch/smart-venv/bin/python -m bench.smart_cleanup --prompt /tmp/candidate.txt --eval
.scratch/smart-venv/bin/python -m bench.smart_cleanup --fixture bullet-directive --json
```

A missing `litert-lm-api` or model file prints `skipped: …` and exits 0 rather than reporting a pass.
`--self-check` needs neither and checks the prompt file, fixtures, eval cases and checks.

| Flag | What it does |
| --- | --- |
| `--prompt PATH` | test another prompt file without changing the app's |
| `--model PATH` | use another `.litertlm` file (default `~/.cache/gots-smart-cleanup/…`) |
| `--cache-dir PATH` | LiteRT-LM's compile cache (default beside the model) |
| `--fixture NAME` | run one case (repeatable) |
| `--use USE` | run one use case, such as `lists` or `safety` (repeatable) |
| `--eval` | run the wider use-case eval suite (`eval.json`) instead of `fixtures.json` |
| `--raw` | check the raw model reply without the deterministic Smart cleanup layer |
| `--replay PATH` | evaluate saved replies from a JSON map instead of running the model |
| `--save-replies PATH` | write each case's reply as JSON |
| `--json` | print the whole record as JSON |
| `--self-check` | check the bench's own files and rules, with no model |

## Fixtures and checks

`fixtures.json` is the small regression suite that must stay green for a prompt change intended to
ship. `eval.json` is the broader model eval, grouped by use case, and reports a score by use case:

- `lists`: spoken bullet directives, long one-word lists, and plain item runs.
- `cleanup`: fillers, stutters, duplicated words and a run-on task list.
- `corrections`: "no wait" self-corrections keep the final version.
- `formatting`: spoken `new line`, punctuation names, number words and clock times.
- `safety`: questions, requests, "summarize this" and "translate this" commands, and named
  requests stay text, not answers.

The deterministic layer in `pipeline.py` mirrors `SmartText.prepare` and `SmartText.settle` in
`LocalSmartEngine.kt`: spoken directives, self-corrections and number words become fixed input shapes
before the model, and request prefixes, line shapes and safe fallbacks are restored after it.

Each case is one dictated text and its checks. A check is one of:

- `equals`: the whole reply matches the string.
- `lines`: the non-empty lines match the list.
- `line_prefix`: every line starts with the string.
- `line_count`: the reply has this many non-empty lines.
- `contains`, `not_contains`: substrings, case-insensitive.
- `regex`, `not_regex`: Python regular expressions over the whole reply.
- `no_bullets`: no line starts with `- `, `* `, `• ` or `1. `.

The fixtures cover a spoken bullet list, a long one-word list, filler cleanup, a question kept as a
question, and a normal request kept as text. Add a fixture before changing the prompt, watch it fail,
then change the prompt and watch every fixture pass. Use `--eval` to see which use cases a prompt
candidate still misses, and `--save-replies` to compare two runs. The eval exits 1 when a case fails,
so it is a score to improve, not a gate that must be green on every prompt.
