# Settings lists hosts, and a host lists its bots

**Amends [ADR 0213](0213-settings-lists-no-bots-and-a-bot-is-entered-from-its-chat.md) and
[ADR 0246](0246-a-host-links-once-and-every-profile-it-serves-arrives.md).** A bot is still entered
from its Main chat's header and its page still stands at `/settings/bots/<botId>`; what changes is
that Settings lists the hosts those bots stand on, and Home's `…` links no host.

Since ADR 0246 a host links once and every profile it serves arrives, so the thing a reader links,
connects and syncs is a host. The app had no place that said which hosts it held: the link row lived
in two bars' `…`, switching a bot off meant opening its chat first, and the Hermes peers screen
(`/settings/peers`) listed hosts a second time to connect them to each other.

**The decision: Settings carries a hosts group, between the account and Appearance.**

- **The group** lists every host the device's bots stand on, one row each: the host's name over how
  many of its bots are on. A linked host is keyed by its registry `hostId`; bots added by hand group
  by `host[:port]`. **Link a host** stands at the group's foot and opens the app's one link sheet. The
  Chat list's `…` keeps its row; Home's gives it up.
- **Connect all** heads the group where two hosts or more have a bot on, and replaces the Hermes
  peers screen, which is gone. On adds every other host as a Hermes peer on each host; off removes
  them. There is no group-level Sync now: switching it off and on again is the sync.
- **A host's page** (`/settings/hosts/<key>`) lists its bots, disabled ones included. Each row is two
  columns: the switch turns the bot on or off on every device (the registry's `enabled`), and the rest
  of the row opens the bot's profile. **Sync now** stands at the header's right, on a linked host only.
- **The bot's profile wears a back**, not a close: it is a screen pushed from a host's page or a
  chat, and the way out is the way back.

**What finishes with the app closed.** A reader may flip a switch and swipe the app away, so every
write here is one the app hands off whole and the far side finishes:

- **A bot's switch** writes this device first, then the registry `PATCH` as a `keepalive` request.
- **Connect all** sends each host its whole share in one `keepalive` `POST peers/mesh`
  (`{ connect, peers: [{ name, url, key? }] }`). The plugin checks the body, answers 202 and writes
  the peers on its own loop, each through the write `POST peers` and `DELETE peers/{name}` already
  make, so pressing it twice writes nothing new. A plugin without the `peers_mesh` feature gets the
  one-write-per-peer path it had before.
- **Sync now** sends `POST link/sync`, which wakes the plugin's check-in loop for its next pass at
  once: adopt any profile the host serves that the account lacks, re-publish what changed and check
  every profile in. The app then reads the registry a few times while the pass lands. A plugin without
  `link_sync` is only read from the registry.

**Consequences.** The Settings menu reads the device's bots again, which ADR 0213 had spared it; the
read is one live query over a table of a handful of rows. A host that is away when Connect all is
flipped misses its share until the switch is flipped again, and the app says which host it could not
reach. Plugin 0.149.0 carries both routes.
