# A read status lives on the host that holds the item

**Amends [ADR 0188](0188-a-read-status-travels-and-a-mark-stays.md), whose two facts and later-of-the-two
rule stand, and whose carrier changes.** A status is still the moment an item was read on any device, a
mark is still this device's alone, and a dot still measures the later of them.

The account's sync read and wrote six documents, each its own request: bots, the appearance switches,
the prompt library, the read statuses, the share links and the coding choices. Every one of those
requests checked the sign-in again and resolved the account with one to three Blob reads, so a pass
cost 7 to 13 function calls. **Read statuses were the most frequent trigger**: every chat, session,
mission, meeting and canvas a reader opens moves one, and each move asked for a whole pass.

**The decision: the moment an item was read is kept on the host that holds the item**, beside it, the
way a pin, a mute and an archive already sit in the plugin's chat list.

- **One route, batched per host.** `POST reads` takes `{ reads: [{ id, kind, at }] }` and merges each
  forward only; the app queues a read and flushes a host's batch about two seconds after the last one,
  with `keepalive`, so a reader who opens a chat and leaves at once still owes the read.
- **A moment only moves forward, and the cursor is not the moment.** `GET reads?since=` counts from
  when the host wrote the row (`reads.seen`), because the one hand-over below sends a moment older than
  one this host has already answered, and a cursor over the moments would leave that row invisible on
  every device that had pulled past it.
- **A chat's read rides the list.** `POST chats` answers each record with `readAt` laid in from the
  table, so learning that a chat was read costs no second call. It is laid over the answer and never
  into the store: a read is not a change to the chat, and moving the record's clock for one would move
  the sync fingerprint.
- **A read is sent through `POST reads`, not through the chat-list merge.** A record posted into the
  merge would have to move the chat's `changedAt` to win it, and `changedAt` is in `fingerprint()`, so
  every read would still fire a full account pass — the call this decision exists to remove.
- **The document survives for the hosts that cannot take a read.** `localReads()` carries a status only
  when its bot's plugin lacks `read_sync`, or when this device cannot route it at all — an item whose
  row is gone, a read a tray made with no bot in hand. Nothing is lost, and nothing a host took is
  written twice.
- **One hand-over, recorded by the device.** On the first account sync after the upgrade,
  `moveReadsToHosts` reads the one row that can still say whose a status is — the chat's — and sends
  every status a host will take, before `Settings.readsMovedAt` records that it is done.
- **A read moment is plaintext on the host.** The host already holds the item itself, so this is a
  change of where a small fact sits rather than what it exposes.

## Considered options

- **Batching the document and keeping it.** Rejected: it still costs a Netlify call per read, which is
  the trigger this decision removes, and the account would keep a second copy of a fact one host owns.
- **Writing both places for one release.** Rejected: it halves the gain, keeps the account copy alive,
  and leaves the hand-over for later anyway.
- **Posting `readAt` through the chat-list merge.** Rejected for the clock reason above.

## Consequences

- A host that is away cannot take a read. The status stands on the device and goes on the next read of
  that host or the next pass, which is the same moment the item is reachable again.
- An APK older than this build stops seeing reads made on other devices. Its own dots still clear from
  its own reads, and a read it makes still reaches the document, because the device cannot route one it
  did not record.
- A mission's, a meeting's and a canvas's statuses written before this build have no local row to say
  whose they are, so the hand-over leaves them on the document. They keep working, at the old cost.
- The account's documents cost one read and one write once the client uses the batched routes
  (`GET ?docs=all`, `POST ?route=write`); the read half is in `sync.ts`'s `readAllDocs`, and the write
  half is not yet.
