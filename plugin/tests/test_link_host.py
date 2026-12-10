"""A host links once, and every profile home it serves arrives with it.

The app's link sheet links a *host*: ``hermes gots link`` claims one code, and every profile that
host serves is given the same token, an address of its own and a sealed record, so the app grows one
bot per profile. A profile added later is adopted on the next check-in, and ``unlink`` forgets them
all rather than leaving the others checking in to a host that is gone.
"""

import os
import tempfile
import unittest
from pathlib import Path
from unittest import mock

from plugin import link


def profile_home(root: Path, name: str | None = None) -> Path:
    """One profile home under ``root``, in the layout ``link.profile_name`` reads."""
    path = root if name is None else root / "profiles" / name
    path.mkdir(parents=True, exist_ok=True)
    (path / "config.yaml").write_text("gateway: {}\n", encoding="utf-8")
    (path / ".env").write_text("", encoding="utf-8")
    return path


def state_of(root: Path) -> dict:
    """The state one home holds, as ``link.load_state`` reads it."""
    return link.load_state(root)


def sealed_for(body: dict) -> dict:
    """One ``PUT bots`` body's sealed record, opened by the test's own ``seal``."""
    return body["sealed"]


class LinkHostTest(unittest.TestCase):
    def setUp(self) -> None:
        self.temporary = tempfile.TemporaryDirectory()
        self.root = Path(self.temporary.name)
        self.home = profile_home(self.root)
        self.alpha = profile_home(self.root, "alpha")
        self.beta = profile_home(self.root, "beta")
        self.state = {
            "token": "mh_host",
            "site": "https://gots.example",
            "userId": "u-1",
            "hostId": "h-1",
            "inbox": {"keyId": "k-1", "publicKey": "pk"},
            "origins": ["https://gots.example"],
        }
        self.calls: list[dict] = []

    def tearDown(self) -> None:
        self.temporary.cleanup()

    def homes(self) -> list[Path]:
        """The profile homes this host serves, as the multiplexer would answer."""
        return [self.home, self.alpha, self.beta]

    def published(self) -> dict:
        """Every ``PUT bots`` the run made, by the id it wrote to."""
        return {call["bot_id"]: sealed_for(call["body"]) for call in self.calls}

    def linking(self) -> mock._patch:
        """``seal`` and the registry call, so a link runs with no network and no key."""

        def record_call(site, method, route, *, token=None, bot_id=None, body=None):
            self.calls.append({"route": route, "bot_id": bot_id, "body": body})
            return {"bots": {}}

        patched = mock.patch.multiple(
            link,
            seal=lambda public_key, value, aad: value,
            call=mock.Mock(side_effect=record_call),
        )
        patched.start()
        self.addCleanup(patched.stop)
        return patched

    def test_linking_one_profile_links_every_profile_the_host_serves(self):
        self.linking()
        # The profile that claimed the code takes its own key and address first, then publishes, as
        # the CLI and the dashboard do.
        self.state["url"] = "https://gots.example"
        link.apply_env(
            self.home,
            link.env_changes(self.home, "https://gots.example", ["https://gots.example"]),
        )
        link.publish(self.home, self.state, process_env=False, force=True)
        linked = link.link_host(
            self.home, self.state, url="https://gots.example", homes=self.homes()
        )
        self.assertEqual(
            sorted(path.name for path in linked),
            ["alpha", "beta"],
            "the profiles this one linked, and not itself",
        )
        # Each profile home holds the host's own token and its own address under /p/<name>.
        self.assertEqual(state_of(self.alpha)["token"], "mh_host")
        self.assertEqual(state_of(self.alpha)["url"], "https://gots.example/p/alpha")
        self.assertEqual(state_of(self.beta)["url"], "https://gots.example/p/beta")
        # And each was published as its own bot, sealed under its own id.
        self.assertEqual(
            sorted(self.published()),
            sorted(
                [link.bot_id(self.state, "default"), link.bot_id(self.state, "alpha"),
                 link.bot_id(self.state, "beta")]
            ),
            "one record a profile",
        )
        # Every profile that had no key was handed one, since the app cannot reach it without it.
        for home in (self.alpha, self.beta):
            self.assertTrue(link.env_value(home, "API_SERVER_KEY"), f"{home.name} keeps a key")

    def test_a_profile_served_at_the_host_s_own_address_keeps_it(self):
        self.linking()
        # The linked profile is a named one; the default profile is still the host's own address.
        self.state["url"] = "https://gots.example/p/alpha"
        link.link_host(
            self.alpha,
            self.state,
            url="https://gots.example/p/alpha",
            homes=self.homes(),
        )
        self.assertEqual(state_of(self.home)["url"], "https://gots.example")

    def test_a_profile_linked_to_another_account_is_left_alone(self):
        self.linking()
        link.save_state(self.beta, {"token": "mh_other", "site": "https://elsewhere.example"})
        link.link_host(
            self.home, self.state, url="https://gots.example", homes=self.homes()
        )
        self.assertEqual(state_of(self.beta)["token"], "mh_other", "its own link stands")
        self.assertNotIn(link.bot_id(self.state, "beta"), self.published())

    def test_a_profile_added_later_is_adopted_without_another_link(self):
        self.linking()
        link.save_state(self.home, self.state)
        added = profile_home(self.root, "gamma")
        self.assertTrue(link.adopt(added, self.state, "https://gots.example", process_env=False))
        self.assertEqual(state_of(added)["url"], "https://gots.example/p/gamma")
        self.assertIn(link.bot_id(self.state, "gamma"), self.published())
        # A second pass leaves it alone: it is linked now, so nothing is sealed or written again.
        self.calls.clear()
        self.assertFalse(link.adopt(added, self.state, "https://gots.example", process_env=False))
        self.assertEqual(self.calls, [])

    def test_unlinking_forgets_every_profile_the_host_linked(self):
        self.linking()
        link.save_state(self.home, self.state)
        link.link_host(
            self.home, self.state, url="https://gots.example", homes=self.homes()
        )
        self.calls.clear()
        link.unlink(self.home)
        self.assertEqual(
            [(call["route"], call["bot_id"]) for call in self.calls],
            [("host", None)],
            "one host removed, and only that",
        )
        for home in (self.home, self.alpha, self.beta):
            held = state_of(home)
            self.assertNotIn("token", held, f"{home.name} keeps no token")
            self.assertEqual(held.get("site"), "https://gots.example", "the site stays as a default")
            self.assertTrue(held.get("unlinked"), f"{home.name} says it was taken away by hand")

    def test_a_sibling_never_takes_the_launch_profiles_key(self):
        # The process environment holds the profile that ran the link; no sibling may read it.
        self.linking()
        with mock.patch.dict(os.environ, {"API_SERVER_KEY": "the-launch-profiles-key"}):
            link.link_host(
                self.home, self.state, url="https://gots.example", homes=self.homes()
            )
        for home, profile in ((self.alpha, "alpha"), (self.beta, "beta")):
            key = link.env_value(home, "API_SERVER_KEY")
            self.assertTrue(key, f"{home.name} mints its own key")
            self.assertNotEqual(key, "the-launch-profiles-key", "and not the launch profile's")
            self.assertEqual(
                self.published()[link.bot_id(self.state, profile)]["apiKey"],
                key,
                "the record publishes the key that home holds",
            )

    def test_a_profile_reached_at_its_own_address_spreads_nothing(self):
        self.linking()
        # A named profile on its own server: no sibling stands behind that address.
        adopted = link.link_host(
            self.alpha,
            self.state,
            url="http://host.example:8643",
            homes=self.homes(),
        )
        self.assertEqual(adopted, [], "nothing is linked from an address of its own")
        self.assertEqual(self.calls, [], "and nothing is published")

    def test_an_unlinked_profile_stays_unlinked(self):
        self.linking()
        link.save_state(self.alpha, {"site": "https://gots.example", "unlinked": True})
        self.assertFalse(link.adopt(self.alpha, self.state, "https://gots.example", process_env=False))

    def test_a_revoked_profile_is_not_carried_into_another_account(self):
        self.linking()
        link.save_state(self.alpha, {**self.state, "site": "https://elsewhere.example", "revoked": True})
        self.assertFalse(
            link.adopt(self.alpha, self.state, "https://gots.example", process_env=False),
            "a profile revoked by one account is not handed to another",
        )

    def test_a_sibling_gets_its_own_key_even_when_the_process_env_holds_one(self):
        # The launch profile's key sits in the process environment; a sibling must never inherit it.
        self.linking()
        with mock.patch.dict(os.environ, {"API_SERVER_KEY": "the-launch-profiles-key"}):
            self.assertTrue(
                link.adopt(self.alpha, self.state, "https://gots.example", process_env=False)
            )
        self.assertTrue(link.env_value(self.alpha, "API_SERVER_KEY"), "its own key, in its own .env")
        self.assertIn(link.bot_id(self.state, "alpha"), self.published())

    def test_a_profile_the_account_removed_is_linked_again(self):
        self.linking()
        link.save_state(
            self.alpha, {**self.state, "url": "https://gots.example/p/alpha", "revoked": True}
        )
        self.assertTrue(link.adopt(self.alpha, self.state, "https://gots.example", process_env=False))
        self.assertFalse(state_of(self.alpha).get("revoked"), "a revoked token is no link")
        self.assertIn(link.bot_id(self.state, "alpha"), self.published())

    def test_a_revoked_profile_is_not_the_one_the_others_follow(self):
        self.linking()
        link.save_state(self.home, {**self.state, "revoked": True})
        link.save_state(self.alpha, {**self.state, "token": "mh_live"})
        self.assertEqual(link.holder([self.home, self.alpha]), self.alpha)

    def test_a_profile_that_publishes_nothing_is_not_marked_linked(self):
        self.linking()
        with mock.patch.object(link, "record", return_value=None):
            self.assertFalse(
                link.adopt(self.alpha, self.state, "https://gots.example", process_env=False)
            )
        self.assertNotIn("token", state_of(self.alpha), "so the next pass tries it again")

    def test_one_profile_failing_does_not_stop_the_others(self):
        self.linking()
        recorded = link.call

        def call(site, method, route, *, token=None, bot_id=None, body=None):
            if bot_id == link.bot_id(self.state, "alpha"):
                raise link.LinkError("registry refused", 500)
            return recorded(site, method, route, token=token, bot_id=bot_id, body=body)

        with mock.patch.object(link, "call", side_effect=call):
            linked = link.link_host(
                self.home,
                self.state,
                url="https://gots.example",
                homes=self.homes(),
            )
        self.assertNotIn(self.alpha, linked, "the one that failed is not reported linked")
        self.assertIn(link.bot_id(self.state, "beta"), self.published(), "the rest still linked")


if __name__ == "__main__":
    unittest.main()
