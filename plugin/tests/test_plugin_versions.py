"""The plugin's version stamp, held to one answer.

``plugin.yaml`` is what Hermes reads to decide an install's version, so it is the plugin's only
version stamp.

Run: python3 -m unittest plugin.tests.test_plugin_versions -v
"""

from __future__ import annotations

import re
import unittest
from pathlib import Path

PLUGIN = Path(__file__).resolve().parents[1]
YAML = PLUGIN / "plugin.yaml"


def yaml_version() -> str:
    text = YAML.read_text(encoding="utf-8")
    found = re.search(r"^version:\s*[\"']?([^\"'\s]+)", text, re.M)
    return found.group(1) if found else ""


class VersionStampTest(unittest.TestCase):
    def test_the_version_is_three_numbers(self) -> None:
        # Hermes compares versions as numbers, and the app's MIN_PLUGIN_VERSION is read the same way,
        # so a stamp that isn't a plain major.minor.patch is one neither side can order.
        self.assertRegex(yaml_version(), r"^\d+\.\d+\.\d+$")
