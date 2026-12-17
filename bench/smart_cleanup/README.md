# The Smart cleanup prompt bench

What the phone's Smart cleanup model does to a dictation, run on a development machine before an APK
is built. The prompt is the Android app's own raw resource,
`app-next/android/app/src/main/res/raw/smart_cleanup_prompt.txt`, so a prompt change is tested where
it lands instead of in the app's build.

The model is the same Qwen3.5-0.8B LiteRT-LM file the app downloads. The bench runs it CPU-only,
greedy, thinking off, and with the same token budget the app gives the conversation.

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
.scratch/smart-venv/bin/python -m bench.smart_cleanup --prompt /tmp/candidate.txt
.scratch/smart-venv/bin/python -m bench.smart_cleanup --fixture bullet-directive --json
```

A missing `litert-lm-api` or model file prints `skipped: …` and exits 0 rather than reporting a pass.
`--self-check` needs neither and checks the prompt file, fixtures and checks.

| Flag | What it does |
| --- | --- |
| `--prompt PATH` | test another prompt file without changing the app's |
| `--model PATH` | use another `.litertlm` file (default `~/.cache/gots-smart-cleanup/…`) |
| `--cache-dir PATH` | LiteRT-LM's compile cache (default beside the model) |
| `--fixture NAME` | run one fixture (repeatable) |
| `--replay PATH` | evaluate saved replies from a JSON map instead of running the model |
| `--save-replies PATH` | write each fixture's reply as JSON |
| `--json` | print the whole record as JSON |
| `--self-check` | check the bench's own files and rules, with no model |

## Fixtures and checks

`fixtures.json` holds one dictated text and its checks per case. A check is one of:

- `equals`: the whole reply matches the string.
- `lines`: the non-empty lines match the list.
- `line_prefix`: every line starts with the string.
- `line_count`: the reply has this many non-empty lines.
- `contains`, `not_contains`: substrings, case-insensitive.
- `regex`, `not_regex`: Python regular expressions over the whole reply.
- `no_bullets`: no line starts with `- `, `* `, `• ` or `1. `.

The fixtures cover a spoken bullet list, a long one-word list, filler cleanup, a question kept as a
question, and a normal request kept as text. Add a fixture before changing the prompt, watch it fail,
then change the prompt and watch every fixture pass.
