"""A clarify call's answers, held by the plugin and given to Hermes one prompt at a time.

Run: python3 -m unittest plugin.tests.test_clarify_answers -v
"""

from __future__ import annotations

import asyncio
import unittest
from unittest import mock

from plugin import clarify_answers as ca


def _prompt(question: str, prompt_id: str = "p1") -> dict:
    return {"kind": "clarify", "prompt_id": prompt_id, "execution_generation": 3, "question": question}


def _run(status: str = "running", prompts=()) -> dict:
    return {"run_id": "run_1", "session_id": "s_1", "status": status, "pending_controls": list(prompts)}


def _hold(*pairs: "tuple[str, str]") -> ca.Hold:
    return ca.Hold("run_1", None, "Bearer k", None, ca.clean([{"question": q, "answer": a} for q, a in pairs]))


class Host:
    """A run that asks the held questions in order: each answer taken opens the next prompt."""

    def __init__(self, questions, refuse=None) -> None:
        self.questions = list(questions)
        self.asked = 0
        self.posted: list = []
        self.refuse = refuse

    async def projection(self, run_id):
        if self.asked >= len(self.questions):
            return _run("running")
        return _run("waiting_for_approval", [_prompt(self.questions[self.asked], f"p{self.asked}")])

    async def answer(self, held, prompt, answer):
        self.posted.append((prompt["prompt_id"], answer))
        if self.refuse:
            return self.refuse
        self.asked += 1
        return 200, "resolved", None


class StepTest(unittest.TestCase):
    def setUp(self) -> None:
        patcher = mock.patch.object(ca.events, "note")
        patcher.start()
        self.addCleanup(patcher.stop)

    def drive(self, held: ca.Hold, host: Host, steps: int = 10) -> None:
        with mock.patch.object(ca, "_projection", host.projection), mock.patch.object(ca, "_answer", host.answer):
            for _ in range(steps):
                if not asyncio.run(ca.step(held)):
                    return

    def test_every_answer_goes_in_order_without_a_page(self) -> None:
        held = _hold(("Which city?", "Lisbon"), ("How long?", ""), ("Budget?", "Low"))
        host = Host(["Which city?", "How long?\nReply 'skip' to skip.", "Budget?"])
        self.drive(held, host)
        self.assertEqual(held.state, ca.DONE)
        self.assertEqual(held.sent, 3)
        self.assertEqual(host.posted, [("p0", "Lisbon"), ("p1", ca.SKIPPED), ("p2", "Low")])
        # What Hermes took is what the app reads back, a skip as the empty answer it sent.
        self.assertEqual(
            held.view()["given"],
            [
                {"question": "Which city?", "answer": "Lisbon"},
                {"question": "How long?", "answer": ""},
                {"question": "Budget?", "answer": "Low"},
            ],
        )

    def test_waits_while_no_prompt_is_open(self) -> None:
        held = _hold(("Which city?", "Lisbon"))
        host = Host([])
        self.drive(held, host, steps=3)
        self.assertEqual(held.state, ca.SENDING)
        self.assertEqual(host.posted, [])

    def test_a_question_the_form_did_not_have_stops_the_hold(self) -> None:
        held = _hold(("Which city?", "Lisbon"), ("Budget?", "Low"))
        host = Host(["Which city?", "Who is coming?"])
        self.drive(held, host)
        self.assertEqual(held.state, ca.STOPPED)
        self.assertEqual(held.sent, 1)
        self.assertEqual(len(host.posted), 1)
        self.assertEqual(held.view()["given"], [{"question": "Which city?", "answer": "Lisbon"}])

    def test_a_run_that_ended_stops_the_hold(self) -> None:
        held = _hold(("Which city?", "Lisbon"))

        async def ended(run_id):
            return _run("completed")

        with mock.patch.object(ca, "_projection", ended):
            self.assertFalse(asyncio.run(ca.step(held)))
        self.assertEqual(held.state, ca.STOPPED)

    def test_a_run_that_is_gone_stops_the_hold(self) -> None:
        held = _hold(("Which city?", "Lisbon"))

        async def gone(run_id):
            return None

        with mock.patch.object(ca, "_projection", gone):
            self.assertFalse(asyncio.run(ca.step(held)))
        self.assertEqual(held.state, ca.STOPPED)

    def test_an_answer_given_elsewhere_stops_the_hold(self) -> None:
        held = _hold(("Which city?", "Lisbon"))
        self.drive(held, Host(["Which city?"], refuse=(200, "already_resolved", None)))
        self.assertEqual(held.state, ca.STOPPED)
        self.assertEqual(held.sent, 0)

    def test_a_refusal_stops_the_hold_in_hermes_words(self) -> None:
        held = _hold(("Which city?", "Lisbon"))
        self.drive(held, Host(["Which city?"], refuse=(409, "stale_generation", "The prompt moved on.")))
        self.assertEqual(held.state, ca.STOPPED)
        self.assertEqual(held.reason, "The prompt moved on.")

    def test_a_request_that_never_landed_is_tried_again(self) -> None:
        held = _hold(("Which city?", "Lisbon"))
        host = Host(["Which city?"], refuse=(0, None, "connection refused"))
        self.drive(held, host, steps=3)
        self.assertEqual(held.state, ca.SENDING)
        self.assertEqual(len(host.posted), 3)


class CleanTest(unittest.TestCase):
    def test_refuses_what_is_not_a_form(self) -> None:
        for raw in (None, [], [{"answer": "x"}], [{"question": "q", "answer": 3}], ["q"]):
            with self.assertRaises(ca.HoldError):
                ca.clean(raw)

    def test_a_blank_answer_is_a_skip(self) -> None:
        self.assertEqual(ca.clean([{"question": " Q ", "answer": "  "}]), [{"question": "Q", "answer": ca.SKIPPED}])

    def test_same_question_reads_the_hint_after_it(self) -> None:
        self.assertTrue(ca.same_question("Budget?", "Budget?"))
        self.assertTrue(ca.same_question("Budget?", "Budget?\nReply skip"))
        self.assertFalse(ca.same_question("Budget?", "Budget? Really"))
        self.assertFalse(ca.same_question("Budget?", None))


class HookTest(unittest.TestCase):
    def test_a_clarify_prompt_wakes_every_hold_that_waits(self) -> None:
        async def body() -> None:
            held = _hold(("Which city?", "Lisbon"))
            held.wake = asyncio.Event()
            with mock.patch.dict(ca._holds, {"run_1": held}, clear=True), mock.patch.object(
                ca, "loop", asyncio.get_running_loop()
            ):
                ca.on_prompt(kind="approval")
                await asyncio.sleep(0)
                self.assertFalse(held.wake.is_set())
                ca.on_prompt(kind="clarify", session_id="s_1")
                await asyncio.sleep(0)
                self.assertTrue(held.wake.is_set())

        asyncio.run(body())


if __name__ == "__main__":
    unittest.main()
