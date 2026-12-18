# Linking bots

How a bot is installed, linked and brought online.

Paths are relative to `app/` unless they start with `plugin/`, `bench/` or `website/`. The root
`AGENTS.md` is where a run starts; this file is read when its map names it.

A host links itself instead of a code being typed in. On the host's default profile,
`hermes gots link` configures the profile's `.env`, saves the host's address and prints a
`gots://link?url=…&key=…` deep link and terminal QR code; the phone camera opens the app and links
that host. The first host a device links becomes its sync server, and every later host joins the
same sync group as a bot host. The old `<code> --site <url>` link and registry remain only for the
deprecated `app/`.

**Where it starts:** setup's link step on a device that holds nothing yet
(`app-next/src/components/setup/setup.tsx`, steps `welcome`, `link`, `found`, `meet`, ending with
`setupDone`), the Hosts page's **Link a host** row
(`app-next/src/screens/settings-place.tsx`), the New bot sheet's **Link a host** panel when it has
no linked host or through its **Link another host** button
(`app-next/src/screens/new-bot-sheet.tsx`), and a `gots://link` arrival. The link step shows
`hermes gots link` and the inline **Host address** and **API key** fields (`LinkHostForm` in
`app-next/src/components/link-host-form.tsx`), which run the same link flow as the QR deep link; no
sheet stands in front of them. A `gots://link` arrival is handled in `app-next/src/App.tsx` beside
the canvas link, and Android's manifest declares the `gots`/`link` intent filter. Settings has a
**Hosts** page listing every linked host and its bots, marking the host that matches the stored sync
server with a **Sync server** badge, and holding **Forget this device**.

**The host command.** `hermes gots link` runs `_cmd_link_host` in `plugin/link.py` and refuses a
named profile with `Only the default profile links to Gots.` (exit 2), leaving it untouched.

- It asks for the address the phone reaches this Hermes host at (`--url` sets it without asking;
  the default is the saved URL, else Hermes's dashboard public URL, else
  `http://<hostname>:<API_SERVER_PORT>`), validates it as an http(s) address and saves it in
  `$HERMES_HOME/plugin-data/gots/link.json` (0600).
- Through `plugin/host_env.py` it writes the missing `.env` lines: `API_SERVER_ENABLED=true`, a
  64-character `API_SERVER_KEY` (`openssl rand -hex 32`) when none is held, and
  `API_SERVER_CORS_ORIGINS` with `https://app.hermesgots.dev` and `https://localhost` plus every
  repeatable `--origin` value; `--yes` accepts the defaults. It turns `platforms.gots.enabled` on
  in the profile's `config.yaml`, then prints the gateway restart hint and warns about a plain
  `http://` address outside loopback.
- It prints the `gots://link?url=…&key=…` deep link and a terminal QR code through the `qrcode`
  module, or `Address:` and `Key:` lines when `qrcode` is absent. The deep link carries the host's
  API key, so the QR code is a credential like a password. The no-code path never calls the
  registry.

**What the app does with a link.** `linkHost` (`app-next/src/lib/link-host.ts`) normalizes the
address (adding `https://` when no scheme is typed, stripping a trailing slash and `/v1`) and
`parseHostLink` reads `gots://link?url=…&key=…`; `hostBotId` gives a host the stable id
`host:<address>`. It calls `GET /info` with the host's Bearer key and refuses a host whose profile
is not `default` (`not_default_profile`) or that does not advertise `sync_host`
(`not_sync_host`).

- **The first link makes the host this device's sync server.** With no sync server stored locally,
  it calls `GET /sync/group` then `POST /sync/group`, stores `{ url, key, group }` as
  `gots-next:sync-server` (`readSyncServer`/`writeSyncServer`), and adds one bot row built from
  `/info`: `baseUrl` `<address>/v1`, `apiKey`, name from `display_name` or `Hermes`, `hostId`,
  `hermesProfile: "default"`, model `hermes-agent` and character `bubble`.
- **Later links join the store's group as a bot host.** `GET /sync/group` returns another group:
  `linkHost` refuses it with 409 `another_group` and `syncServer`, adds no bot and sends no join.
  The same group adds the bot without joining again. No group calls `POST /sync/group/join` with
  `{ group, syncServer, address }`; a member record is saved on that host and it calls the sync
  server's member route best effort. A 409 from the join carries its sync server and again adds no
  bot. The group contract and its routes are summarised in `docs/agents/sync.md`; the
  `plugin/sync.py` docstring is canonical.
- **The link is saved and synced in one flow.** `link-host-runtime.ts` gives `linkHostFromLink`
  (QR) and `linkHostFromEntry` (typed address and key) the same path: it saves the bot row in
  `db.profiles` and starts `syncNow()`. On a new device, linking the sync server pulls the `bots`
  document and restores every linked host from its rows.

**The sync pass lists every profile the host serves.** After the `bots` document merges,
`syncNow` (`app-next/src/lib/sync.ts`) runs `discoverProfiles`
(`app-next/src/lib/profile-discovery.ts`). For each linked host whose default-profile row it holds,
it asks `GET /api/plugins/gots/profiles` where the host advertises `profiles_list`. The plugin
answers every profile with its name, display name, address, key and previous names. The app adds a
bot row for each profile the device lacks (unless it holds a `bot:<id>` tombstone) and updates a
row it already has. A profile renamed on the host outside the app keeps its row id: the app matches
it by the host and the key first, then by the current address's id, then by a previous name's
address id, so its chats, face and settings stay with it. When discovery wrote anything, `syncNow`
sends the `bots` document once more so every device receives the added or renamed bots.

**A new bot is made on a linked host, not linked by hand.** New bot
(`app-next/src/screens/new-bot-sheet.tsx`) picks a linked host and creates a profile through the
plugin's `POST /api/plugins/gots/profiles` where the host advertises `profiles_create`. The plugin
answers the new profile's `base_url` and `api_key` — for a host linked by `hermes gots link`, at
`<host>/p/<name>` — and the app saves its bot row locally (clearing any old `bot:<id>` tombstone)
and runs `syncNow`, so the new bot appears in the `bots` document and the sheet closes on it. With
no linked host — or for another computer — the sheet shows the link commands. Bots added by hand
(address and key) remain only in the deprecated app.

**Unlink a host, or forget this device.** Deleting a bot from its profile page takes the link when
it is the host's linked bot (the app's `unlink` path, `deleteHostBots` in `app-next/src/lib/db.ts`):
it removes every local bot that host linked and leaves a `bot:<id>` tombstone for the `bots`
document, while its profiles and chats stay on the host. Where the host advertises
`profiles_delete` and the bot is a named profile, deleting it removes that profile and its data on
the Host instead (`deleteHostProfile`); a bot with no host removes its local row and leaves the
same tombstone, and its sessions stay on the server. **Forget this device** in Settings
(`forgetDevice` in `app-next/src/lib/sync.ts`) clears every local store and the sync server record,
and leaves the host's documents alone. A host whose bots are all gone can be linked back; adding the
sync host back recovers every linked host from the `bots` document.

**The deprecated app's registry path (legacy only).** `hermes gots link <code> --site <url>` (and
`hermes -p <name> gots link …`) still runs `_cmd_link_legacy`: it claims a link code
`MK_<codeId>-<secret>-<fingerprint>` through `/.netlify/functions/registry?route=claim`, checks the
account key's fingerprint against the code, and keeps a host token, site, account id and inbox key in
`link.json`. It seals each bot record (`{ name, profile, baseUrl, apiKey, pluginVersion }`) to the
account's inbox key with an ephemeral P-256 key, ECDH, HKDF-SHA256 (`gots-inbox-v1`) and AES-GCM
(associated data `gots:<userId>:bot:<botId>`), publishes it to the registry and checks in at gateway
start and every 10 minutes. The gateway adopts every profile home the host serves with its own
address (`/p/<name>` for a named profile) and key (ADR 0246); `hermes gots status` checks in once
and `hermes gots unlink` clears that link across the homes that hold its token. The registry's
identity, vault, link codes and sealed bot records live in the Netlify functions kept for this
deprecated app, legacy migration and deferred features; the new app's steady-state sync never calls
them. The Hermes dashboard's Gots page is gone.
