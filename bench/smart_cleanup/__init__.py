"""The Smart cleanup prompt bench: the phone's local cleanup model, run on a host over fixtures.

The prompt is the Android app's own raw resource, so editing the prompt the app ships is the same
edit the bench runs. A fixture is one dictated text plus the checks its reply must pass.
"""

from __future__ import annotations

from pathlib import Path

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[1]
PROMPT = (
    ROOT / "app-next" / "android" / "app" / "src" / "main" / "res" / "raw" / "smart_cleanup_prompt.txt"
)
FIXTURES = HERE / "fixtures.json"
EVAL = HERE / "eval.json"
MODEL_NAME = "Qwen3.5-0.8B_mixed48_h1024.litertlm"
MODEL_URL = "https://huggingface.co/litert-community/Qwen3.5-0.8B/resolve/main/" + MODEL_NAME
DEFAULT_MODEL = Path.home() / ".cache" / "gots-smart-cleanup" / MODEL_NAME
