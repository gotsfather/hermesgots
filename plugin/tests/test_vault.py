"""A password manager unlocked from the app: the sources read, the unlock, the lock, and the section.

Hermes's vault modules are planted in ``sys.modules`` with stand-ins, since the plugin reads them
lazily and a test host has no 1Password or Bitwarden CLI.

Run: python3 -m unittest plugin.tests.test_vault -v
"""

from __future__ import annotations

import sys
import types
import unittest
from typing import Any, Dict, List, Optional

from plugin import vault


class FakeBackend:
    needs_unlock = True

    def __init__(self, name: str, display_name: str, *, fails: Optional[str] = None) -> None:
        self.name = name
        self.display_name = display_name
        self.fails = fails
        self.unlocked = False
        self.given: List[str] = []

    def is_unlocked(self) -> bool:
        return self.unlocked

    def unlock(self, master_password: str) -> None:
        self.given.append(master_password)
        if self.fails:
            raise RuntimeError(self.fails.format(password=master_password))
        self.unlocked = True


class FakeHermes:
    """Hermes's ``agent.vault_backends`` as the plugin reads it."""

    def __init__(self, backends: List[FakeBackend], installed: Dict[str, bool]) -> None:
        self.backends = backends
        self.installed = installed
        self.locked: List[Optional[str]] = []
        self.saved: Dict[str, Any] = {}

    def __enter__(self) -> "FakeHermes":
        package = types.ModuleType("agent.vault_backends")
        package.enabled_backends = lambda: list(self.backends)
        base = types.ModuleType("agent.vault_backends.base")
        classes = [
            types.SimpleNamespace(name="onepassword", display_name="1Password"),
            types.SimpleNamespace(name="bitwarden", display_name="Bitwarden"),
        ]
        base.external_backend_classes = lambda: classes
        base.is_installed = lambda name: self.installed.get(name, False)
        unlock = types.ModuleType("agent.vault_backends.unlock")
        unlock.lock = lambda name=None: self.locked.append(name)
        agent = sys.modules.get("agent") or types.ModuleType("agent")
        for name, module in {
            "agent": agent,
            "agent.vault_backends": package,
            "agent.vault_backends.base": base,
            "agent.vault_backends.unlock": unlock,
        }.items():
            self.saved[name] = sys.modules.get(name)
            sys.modules[name] = module
        return self

    def __exit__(self, *_: Any) -> None:
        for name, module in self.saved.items():
            if module is None:
                sys.modules.pop(name, None)
            else:
                sys.modules[name] = module


class SourcesTest(unittest.TestCase):
    def test_every_manager_hermes_knows_is_a_row_with_its_state(self) -> None:
        bitwarden = FakeBackend("bitwarden", "Bitwarden")
        bitwarden.unlocked = True
        with FakeHermes([bitwarden], {"bitwarden": True}):
            rows = vault.sources()
        self.assertEqual(
            rows,
            [
                {"name": "onepassword", "display_name": "1Password", "enabled": False,
                 "installed": False, "unlocked": False},
                {"name": "bitwarden", "display_name": "Bitwarden", "enabled": True,
                 "installed": True, "unlocked": True},
            ],
        )

    def test_a_hermes_without_the_vault_advertises_nothing(self) -> None:
        saved = {name: sys.modules.pop(name, None) for name in
                 ("agent.vault_backends", "agent.vault_backends.base", "agent.vault_backends.unlock")}
        blocker = types.ModuleType("agent.vault_backends")  # a package with none of the names
        sys.modules["agent.vault_backends"] = blocker
        try:
            self.assertFalse(vault.available())
            with self.assertRaises(vault.Refusal) as caught:
                vault.sources()
            self.assertEqual(caught.exception.status, 501)
        finally:
            sys.modules.pop("agent.vault_backends", None)
            for name, module in saved.items():
                if module is not None:
                    sys.modules[name] = module


class UnlockTest(unittest.TestCase):
    def test_the_password_reaches_the_managers_own_unlock(self) -> None:
        bitwarden = FakeBackend("bitwarden", "Bitwarden")
        with FakeHermes([bitwarden], {"bitwarden": True}):
            answer = vault.unlock("bitwarden", "correct horse")
        self.assertEqual(bitwarden.given, ["correct horse"])
        self.assertEqual(answer, {"name": "bitwarden", "display_name": "Bitwarden", "unlocked": True})
        self.assertNotIn("correct horse", repr(answer))

    def test_a_manager_that_is_not_turned_on_is_refused_by_code(self) -> None:
        with FakeHermes([], {}):
            with self.assertRaises(vault.Refusal) as caught:
                vault.unlock("bitwarden", "correct horse")
        self.assertEqual(caught.exception.code, vault.NOT_ENABLED)

    def test_an_empty_password_never_reaches_the_cli(self) -> None:
        bitwarden = FakeBackend("bitwarden", "Bitwarden")
        with FakeHermes([bitwarden], {}):
            for empty in ("", None, 42):
                with self.assertRaises(vault.Refusal) as caught:
                    vault.unlock("bitwarden", empty)
                self.assertEqual(caught.exception.code, vault.PASSWORD_REQUIRED)
        self.assertEqual(bitwarden.given, [])

    def test_a_failure_keeps_the_clis_words_and_never_the_password(self) -> None:
        bitwarden = FakeBackend("bitwarden", "Bitwarden",
                                fails="Bitwarden unlock failed: Invalid master password {password}")
        with FakeHermes([bitwarden], {}):
            with self.assertRaises(vault.Refusal) as caught:
                vault.unlock("bitwarden", "correct horse")
        refusal = caught.exception
        self.assertEqual(refusal.code, vault.UNLOCK_FAILED)
        self.assertIn("Invalid master password", str(refusal))
        self.assertNotIn("correct horse", str(refusal))
        self.assertIsNone(refusal.__cause__, "the CLI's own exception, and its text, is not chained")


class LockTest(unittest.TestCase):
    def test_lock_names_one_manager_or_every_one(self) -> None:
        with FakeHermes([], {}) as hermes:
            vault.lock("bitwarden")
            vault.lock(None)
        self.assertEqual(hermes.locked, ["bitwarden", None])


class SectionTest(unittest.TestCase):
    class Ctx:
        def __init__(self) -> None:
            self.calls: List[Dict[str, Any]] = []

        def register_system_prompt_section(self, section_id, content, **kwargs):
            self.calls.append({"id": section_id, "content": content, **kwargs})

    def test_a_new_session_is_told_where_a_manager_is_unlocked(self) -> None:
        ctx = self.Ctx()
        with FakeHermes([], {}):
            self.assertTrue(vault.register_section(ctx))
        self.assertEqual(ctx.calls[0]["id"], "gots_vault")
        text = ctx.calls[0]["content"]()
        self.assertIn("Unlock", text)
        self.assertIn("Never ask for", text)
        self.assertLessEqual(len(text), 4_000)

    def test_a_host_with_no_vault_is_told_nothing(self) -> None:
        ctx = self.Ctx()
        saved = sys.modules.get("agent.vault_backends")
        sys.modules["agent.vault_backends"] = types.ModuleType("agent.vault_backends")
        try:
            self.assertFalse(vault.register_section(ctx))
        finally:
            if saved is None:
                sys.modules.pop("agent.vault_backends", None)
            else:
                sys.modules["agent.vault_backends"] = saved
        self.assertEqual(ctx.calls, [])


if __name__ == "__main__":
    unittest.main()
