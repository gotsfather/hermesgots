"""The check-in loop's wake (`link.wake`, ADR 0248): Sync now runs the next pass at once.

Run: python3 -m unittest plugin.tests.test_link_wake -v
"""

from __future__ import annotations

import asyncio
import unittest
from pathlib import Path
from unittest.mock import patch

from plugin import link


class LinkWakeTest(unittest.TestCase):
    def tearDown(self) -> None:
        link._wake_loop = None
        link._wake_event = None

    def test_wake_without_a_loop_answers_false(self) -> None:
        link._wake_loop = None
        link._wake_event = None
        self.assertFalse(link.wake())

    def test_wake_runs_the_next_pass_before_the_heartbeat(self) -> None:
        passes = []

        def check_in(home: Path, *, process_env: bool) -> str:
            passes.append(home)
            return "linked"

        async def scenario() -> None:
            with (
                patch.object(link, "served_homes", return_value=[Path("/h/default")]),
                patch.object(link, "holder", return_value=None),
                patch.object(link, "check_in", side_effect=check_in),
                patch.object(link, "HEARTBEAT_SECONDS", 3600),
            ):
                task = asyncio.ensure_future(link.run(None))
                for _ in range(50):
                    await asyncio.sleep(0.01)
                    if passes:
                        break
                self.assertEqual(len(passes), 1)
                self.assertTrue(link.wake())
                for _ in range(100):
                    await asyncio.sleep(0.01)
                    if len(passes) == 2:
                        break
                task.cancel()
                self.assertEqual(len(passes), 2)

        asyncio.run(scenario())


if __name__ == "__main__":
    unittest.main()
