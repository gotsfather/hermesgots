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
PASS_CASES = HERE / "pass_cases.txt"
EVAL = HERE / "eval.json"
MODEL_NAME = "coot-scribe-0.8b-Q4_K_M.gguf"
MODEL_URL = "https://huggingface.co/Coot-AI/coot-scribe-0.8b/resolve/main/" + MODEL_NAME
DEFAULT_MODEL = Path.home() / ".cache" / "gots-smart-cleanup" / MODEL_NAME
