"""Unit tests for Hermes profile CRUD via built-in Hermes APIs (`plugin/profiles.py`).

Run: python3 -m unittest plugin.tests.test_profiles -v
"""

from __future__ import annotations

import asyncio
import sys
import tempfile
import types
import unittest
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any, Dict, List, Optional
from unittest.mock import patch

import plugin
from plugin import link, profiles
from plugin.tests._helpers import FakeWeb, RouteAdapter, route, temp_hermes_home, wire


class FakeSettlementPending(RuntimeError):
    def __init__(self, canon: str, profile_dir: Path) -> None:
        super().__init__(f"Identity settlement pending for {canon}")
        self.path = profile_dir
        self.retry_command = f"hermes profile delete {canon}"


def _install_fake_hermes(root: Path, *, allow_delete: bool = True) -> Dict[str, Any]:
    """Plants fake ``hermes_cli.profiles`` and ``hermes_cli.profile_provision`` in ``sys.modules``."""
    calls: Dict[str, Any] = {
        "provision": [],
        "rename": [],
        "delete": [],
        "meta": {},
    }

    @dataclass(frozen=True)
    class FakeProfileCreateRequest:
        name: str
        clone_from: Optional[str] = None
        clone_all: bool = False
        clone_config: bool = False
        clone_channels: bool = False
        no_skills: bool = False
        sync_imports: bool = False
        description: Optional[str] = None
        soul: Optional[str] = None
        alias: bool = True
        quiet: bool = True
        mirror_credentials: bool = True
        share_auth: bool = True

    @dataclass
    class FakeProvisionResult:
        path: Path
        warnings: List[str] = field(default_factory=list)

    def normalize_profile_name(name: str) -> str:
        s = str(name).strip()
        if not s:
            raise ValueError("profile name cannot be empty")
        return "default" if s.casefold() == "default" else s.lower()

    def get_profile_dir(name: str) -> Path:
        canon = normalize_profile_name(name)
        return root if canon == "default" else root / "profiles" / canon

    def read_profile_meta(profile_dir: Path) -> Dict[str, Any]:
        return dict(calls["meta"].get(str(profile_dir), {}))

    def provision_profile(req: FakeProfileCreateRequest) -> FakeProvisionResult:
        calls["provision"].append(req)
        canon = normalize_profile_name(req.name)
        if canon == "default":
            raise ValueError("Cannot create a profile named 'default'")
        if " " in canon:
            raise ValueError(f"Invalid profile name {canon!r}")
        pdir = get_profile_dir(canon)
        if pdir.exists():
            raise FileExistsError(f"Profile '{canon}' already exists.")
        pdir.mkdir(parents=True, exist_ok=True)
        (pdir / "config.yaml").write_text("model:\n  default: test\n", encoding="utf-8")
        return FakeProvisionResult(path=pdir, warnings=[])

    def rename_profile(old_name: str, new_name: str) -> Path:
        calls["rename"].append((old_name, new_name))
        old_canon = normalize_profile_name(old_name)
        if old_canon == "default":
            cleaned = new_name.strip()
            if not cleaned:
                raise ValueError("Display name cannot be empty.")
            calls["meta"][str(root)] = {"display_name": cleaned}
            return root
        new_canon = normalize_profile_name(new_name)
        if new_canon == "default":
            raise ValueError("Cannot rename to 'default'")
        old_dir = get_profile_dir(old_canon)
        new_dir = get_profile_dir(new_canon)
        if not old_dir.is_dir():
            raise FileNotFoundError(f"Unknown profile '{old_canon}'")
        if new_dir.exists():
            raise FileExistsError(f"Profile '{new_canon}' already exists.")
        old_dir.rename(new_dir)
        return new_dir

    def delete_profile(name: str, yes: bool = False) -> Path:
        calls["delete"].append((name, yes))
        canon = normalize_profile_name(name)
        if canon == "default":
            raise ValueError("Cannot delete the default profile (~/.hermes).")
        pdir = get_profile_dir(canon)
        if not pdir.is_dir():
            raise FileNotFoundError(f"Unknown profile '{canon}'")
        import shutil

        shutil.rmtree(pdir)
        if not allow_delete:
            raise FakeSettlementPending(canon, pdir)
        return pdir

    pkg = types.ModuleType("hermes_cli")
    profiles_mod = types.ModuleType("hermes_cli.profiles")
    profiles_mod.normalize_profile_name = normalize_profile_name  # type: ignore[attr-defined]
    profiles_mod.get_profile_dir = get_profile_dir  # type: ignore[attr-defined]
    profiles_mod.read_profile_meta = read_profile_meta  # type: ignore[attr-defined]
    profiles_mod.rename_profile = rename_profile  # type: ignore[attr-defined]
    profiles_mod.delete_profile = delete_profile  # type: ignore[attr-defined]

    provision_mod = types.ModuleType("hermes_cli.profile_provision")
    provision_mod.ProfileCreateRequest = FakeProfileCreateRequest  # type: ignore[attr-defined]
    provision_mod.provision_profile = provision_profile  # type: ignore[attr-defined]

    remove_mod = types.ModuleType("hermes_cli.profiles_remove")
    remove_mod.ProfileIdentitySettlementPending = FakeSettlementPending  # type: ignore[attr-defined]

    calls["modules"] = {
        "hermes_cli": pkg,
        "hermes_cli.profiles": profiles_mod,
        "hermes_cli.profile_provision": provision_mod,
        "hermes_cli.profiles_remove": remove_mod,
    }
    return calls


class ProfilesTest(unittest.TestCase):
    def setUp(self) -> None:
        self.tmp = tempfile.TemporaryDirectory()
        self.root = Path(self.tmp.name)
        self.root.mkdir(parents=True, exist_ok=True)
        self.fake = _install_fake_hermes(self.root)

    def tearDown(self) -> None:
        self.tmp.cleanup()

    def test_feature_gates_follow_hermes_imports(self) -> None:
        with patch.dict(sys.modules, self.fake["modules"]):
            self.assertEqual(
                profiles.offered(),
                [profiles.CREATE_FEATURE, profiles.RENAME_FEATURE, profiles.DELETE_FEATURE],
            )

        with patch.dict(
            sys.modules,
            {
                **self.fake["modules"],
                "hermes_cli.profile_provision": None,
            },
        ):
            self.assertEqual(profiles.create_available(), profiles.NO_CREATE)
            self.assertEqual(
                profiles.offered(),
                [profiles.RENAME_FEATURE, profiles.DELETE_FEATURE],
            )

        with patch.dict(
            sys.modules,
            {
                "hermes_cli.profile_provision": None,
                "hermes_cli.profiles": None,
            },
        ):
            self.assertEqual(profiles.create_available(), profiles.NO_CREATE)
            self.assertEqual(profiles.rename_available(), profiles.NO_RENAME)
            self.assertEqual(profiles.delete_available(), profiles.NO_DELETE)
            self.assertEqual(profiles.offered(), [])

    def test_create_profile_calls_provision_profile_and_mints_key(self) -> None:
        with (
            patch.dict(sys.modules, self.fake["modules"]),
            patch.object(link, "served_homes", return_value=[self.root]),
            patch.object(link, "enable_platform"),
        ):
            created = profiles.create_profile("Researcher", description="Deep dives")
            self.assertEqual(created["name"], "researcher")
            self.assertFalse(created["linked"])
            self.assertEqual(len(created["api_key"]), 64)
            self.assertEqual(len(self.fake["provision"]), 1)
            req = self.fake["provision"][0]
            self.assertEqual(req.name, "Researcher")
            self.assertEqual(req.description, "Deep dives")
            self.assertTrue(req.mirror_credentials)
            self.assertTrue(req.share_auth)
            with self.assertRaises(profiles.ProfileError) as ctx:
                profiles.create_profile("researcher")
            self.assertEqual(ctx.exception.status, 409)

    def test_create_profile_adopts_when_host_is_linked(self) -> None:
        link.save_state(
            self.root,
            {
                "token": "mh_tok",
                "site": "https://gots.example",
                "userId": "u1",
                "hostId": "h1",
                "inbox": {"keyId": "k1", "publicKey": "pk"},
                "origins": ["https://gots.example"],
                "url": "https://hermes.example",
                "botId": "b_default",
            },
        )

        def fake_adopt(home: Path, state: Dict[str, Any], base: str, *, process_env: bool) -> bool:
            link.set_env(home, "API_SERVER_KEY", "k_adopted_1234567890")
            link.save_state(
                home,
                {
                    **state,
                    "url": link.address_for(home, base),
                    "botId": link.bot_id(state, link.profile_name(home)),
                },
            )
            return True

        with (
            patch.dict(sys.modules, self.fake["modules"]),
            patch.object(link, "served_homes", return_value=[self.root]),
            patch.object(link, "adopt", side_effect=fake_adopt) as adopt_mock,
        ):
            created = profiles.create_profile("coder")
            self.assertTrue(created["linked"])
            self.assertEqual(created["base_url"], "https://hermes.example/p/coder")
            self.assertEqual(created["api_key"], "k_adopted_1234567890")
            self.assertTrue(created["bot_id"])
            adopt_mock.assert_called_once()

    def test_create_profile_links_when_host_used_new_gots_link(self) -> None:
        link.set_url(self.root, link.load_state(self.root), "https://hermes.example")
        with (
            patch.dict(sys.modules, self.fake["modules"]),
            patch.object(link, "served_homes", return_value=[self.root]),
            patch.object(link, "enable_platform") as enabled,
        ):
            created = profiles.create_profile("Researcher", description="Deep dives")
        self.assertTrue(created["linked"])
        self.assertEqual(created["base_url"], "https://hermes.example/p/researcher")
        self.assertTrue(created["api_key"])
        enabled.assert_called_once_with(self.root / "profiles" / "researcher")

    def test_rename_default_sets_display_name_and_republishes(self) -> None:
        link.save_state(
            self.root,
            {
                "token": "mh_tok",
                "site": "https://gots.example",
                "userId": "u1",
                "hostId": "h1",
                "inbox": {"keyId": "k1", "publicKey": "pk"},
                "url": "https://hermes.example",
                "botId": "b_default",
            },
        )
        with (
            patch.dict(sys.modules, self.fake["modules"]),
            patch.object(link, "publish", return_value=True) as pub,
        ):
            renamed = profiles.rename_profile("default", "My Hermes")
            self.assertEqual(renamed["name"], "default")
            self.assertEqual(renamed["display_name"], "My Hermes")
            self.assertEqual(self.fake["rename"], [("default", "My Hermes")])
            pub.assert_called_once()
            link.set_env(self.root, "API_SERVER_KEY", "secret-key-1234567890")
            rec = link.record(self.root, link.load_state(self.root), process_env=False)
            assert rec is not None
            self.assertEqual(rec["name"], "My Hermes")

    def test_rename_named_profile_moves_dir_republishes_and_unpublishes_old(self) -> None:
        coder_dir = self.root / "profiles" / "coder"
        coder_dir.mkdir(parents=True)
        link.set_env(coder_dir, "API_SERVER_KEY", "secret-key-1234567890")
        old_state = {
            "token": "mh_tok",
            "site": "https://gots.example",
            "userId": "u1",
            "hostId": "h1",
            "inbox": {"keyId": "k1", "publicKey": "pk"},
            "url": "https://hermes.example/p/coder",
            "botId": "old_bot_id",
        }
        link.save_state(coder_dir, old_state)

        def fake_publish(
            home: Path,
            state: Dict[str, Any],
            *,
            process_env: bool,
            force: bool = False,
            adopts: Optional[str] = None,
        ) -> bool:
            state["botId"] = link.bot_id(state, link.profile_name(home))
            if adopts:
                state["adopts"] = adopts
            link.save_state(home, state)
            return True

        with (
            patch.dict(sys.modules, self.fake["modules"]),
            patch.object(link, "publish", side_effect=fake_publish) as pub,
            patch.object(link, "unpublish_bot", return_value=True) as unpub,
        ):
            renamed = profiles.rename_profile("coder", "writer")
            self.assertEqual(renamed["name"], "writer")
            self.assertEqual(renamed["renamed_from"], "coder")
            self.assertEqual(renamed["base_url"], "https://hermes.example/p/writer")
            self.assertTrue((self.root / "profiles" / "writer").is_dir())
            pub.assert_called_once()
            self.assertEqual(pub.call_args.kwargs.get("adopts"), "old_bot_id")
            unpub.assert_called_once()
            self.assertEqual(unpub.call_args[0][0]["botId"], "old_bot_id")

    def test_delete_named_profile_unpublishes_and_refuses_default(self) -> None:
        coder_dir = self.root / "profiles" / "coder"
        coder_dir.mkdir(parents=True)
        link.save_state(
            coder_dir,
            {
                "token": "mh_tok",
                "site": "https://gots.example",
                "userId": "u1",
                "hostId": "h1",
                "url": "https://hermes.example/p/coder",
                "botId": "coder_bot_id",
            },
        )
        with (
            patch.dict(sys.modules, self.fake["modules"]),
            patch.object(link, "unpublish_bot", return_value=True) as unpub,
        ):
            with self.assertRaises(profiles.ProfileError) as ctx:
                profiles.delete_profile("default")
            self.assertEqual(ctx.exception.status, 400)

            deleted = profiles.delete_profile("coder")
            self.assertEqual(deleted["name"], "coder")
            self.assertTrue(deleted["deleted"])
            self.assertFalse(deleted["settlement_pending"])
            self.assertFalse(coder_dir.exists())
            self.assertEqual(self.fake["delete"], [("default", True), ("coder", True)])
            unpub.assert_called_once()

    def test_delete_profile_handles_settlement_pending(self) -> None:
        fake = _install_fake_hermes(self.root, allow_delete=False)
        coder_dir = self.root / "profiles" / "coder"
        coder_dir.mkdir(parents=True)
        with (
            patch.dict(sys.modules, fake["modules"]),
            patch.object(link, "unpublish_bot", return_value=True),
        ):
            deleted = profiles.delete_profile("coder")
            self.assertTrue(deleted["deleted"])
            self.assertTrue(deleted["settlement_pending"])
            self.assertIn("hermes profile delete coder", deleted["retry_command"])

    def test_check_in_detects_host_side_named_profile_rename(self) -> None:
        writer_dir = self.root / "profiles" / "writer"
        writer_dir.mkdir(parents=True)
        link.set_env(writer_dir, "API_SERVER_KEY", "secret-key-1234567890")
        link.save_state(
            writer_dir,
            {
                "token": "mh_tok",
                "site": "https://gots.example",
                "userId": "u1",
                "hostId": "h1",
                "inbox": {"keyId": "k1", "publicKey": "pk"},
                "url": "https://hermes.example/p/coder",
                "botId": "old_coder_bot",
                "published": "stale_digest",
            },
        )

        def fake_publish(
            home: Path,
            state: Dict[str, Any],
            *,
            process_env: bool,
            force: bool = False,
            adopts: Optional[str] = None,
        ) -> bool:
            state["botId"] = link.bot_id(state, link.profile_name(home))
            if adopts:
                state["adopts"] = adopts
            link.save_state(home, state)
            return True

        with (
            patch.dict(sys.modules, self.fake["modules"]),
            patch.object(link, "publish", side_effect=fake_publish) as pub,
            patch.object(link, "unpublish_bot", return_value=True) as unpub,
            patch.object(link, "call", return_value={"keyId": "k1", "bots": {link.bot_id({"hostId": "h1"}, "writer"): True}}),
            patch("plugin.community.sync"),
        ):
            status = link.check_in(writer_dir, process_env=False)
            self.assertEqual(status, "linked")
            pub.assert_called_once()
            self.assertEqual(pub.call_args.kwargs.get("adopts"), "old_coder_bot")
            unpub.assert_called_once()
            self.assertEqual(unpub.call_args[0][0]["botId"], "old_coder_bot")
            updated = link.load_state(writer_dir)
            self.assertEqual(updated["url"], "https://hermes.example/p/writer")


class ProfilesRouteTest(unittest.TestCase):
    """The default profile answers every profile the host serves, with its own key and history."""

    def setUp(self) -> None:
        self.home = temp_hermes_home(self)
        link.set_url(self.home, link.load_state(self.home), "https://hermes.example")
        self.alpha = self.home / "profiles" / "alpha"
        self.alpha.mkdir(parents=True)
        link.set_env(self.alpha, "API_SERVER_KEY", "k_alpha_1234567890")
        self.fake = _install_fake_hermes(self.home)
        self.fake["meta"][str(self.alpha)] = {"display_name": "Alpha", "previous_names": ["old-alpha"]}
        self.adapter = RouteAdapter()

    def call(self, *, profile: str | None = None) -> Any:
        request = FakeWeb.Request()
        request.query = {}
        request.headers = {}
        request.match_info = {"profile": profile} if profile else {}
        request.body = b""
        handler = route(self.app, plugin.PREFIX + "/profiles", "GET")
        answer = asyncio.run(handler(request))
        if not isinstance(answer, dict):
            return {"status": answer.status, "payload": answer.body}
        return answer

    def test_default_profile_lists_every_profile_with_its_previous_names(self) -> None:
        with (
            patch.dict(sys.modules, self.fake["modules"]),
            patch.object(link, "served_homes", return_value=[self.home, self.alpha]),
        ):
            self.app = wire(self, self.adapter)
            answer = self.call()

        self.assertEqual(answer["status"], 200)
        rows = {row["name"]: row for row in answer["payload"]["profiles"]}
        self.assertEqual(list(rows), ["default", "alpha"])
        self.assertEqual(rows["default"]["base_url"], "https://hermes.example")
        self.assertEqual(rows["alpha"]["base_url"], "https://hermes.example/p/alpha")
        self.assertEqual(rows["alpha"]["display_name"], "Alpha")
        self.assertEqual(rows["alpha"]["api_key"], "k_alpha_1234567890")
        self.assertEqual(rows["alpha"]["previous_names"], ["old-alpha"])

    def test_a_profile_scoped_request_lists_nothing(self) -> None:
        with (
            patch.dict(sys.modules, self.fake["modules"]),
            patch.object(link, "served_homes", return_value=[self.home, self.alpha]),
        ):
            self.app = wire(self, self.adapter)
            answer = self.call(profile="alpha")

        self.assertEqual(answer["status"], 403)


if __name__ == "__main__":
    unittest.main()
