# Read marks travel with the account, and every main feature's row wears its news

Supersedes the device-local sentence of [ADR 0046](./0046-the-code-list-is-arranged-by-status-and-a-dot-marks-what-this-device-hasnt-read.md)
and its restatement in [ADR 0056](./0056-a-code-rows-dot-needs-a-read-mark-before-it-can-show.md):
a mark is no longer "held on the device and never synced". What both records otherwise decide — the
comparison against an item's activity, a missing mark reading as nothing, and the dot's place — stands.

The sidebar drew no news but the Chat row's. A coding session, a research mission or a meeting could
move while the reader was on another screen and no row of the app said so. Now each of the four main
features — Chat, Code, Research and Meetings — wears the dot an unread chat's row wears, when any
item that row leads to is unread: a chat or a room past its mark for Chat, a started and unclosed
project session for Code, and a mission or a meeting whose Host-written `updated_at` is past its mark
for Research and Meetings.

The rows asked for a product sentence the old decision did not have: **checked on any device, checked
everywhere**. A reader who answers a mission on their phone must not find it still news on the laptop
an hour later. So read marks are carried by the account, as a sealed document of their own — a record
per item at the mark itself, merged the way every account document is, with the later mark winning for
an id. A mark written here is pushed on a debounced pass; a mark the account answers is taken only
where it is later than the one this device holds, so two devices reading the same item settle rather
than fight, and a mark never moves backwards.

The store stays where it was — this device's localStorage — because a mark is still written by
rendering the item, and the screen writing it must not wait on a network. The account document is what
that store is carried through, not what it is read from: signed out, or with no key on the device, the
rows read the same marks they always did, and the dots behave exactly as ADR 0046 and 0056 describe.

What writes a mark is unchanged, and is the part the request is emphatic about: the **item** has to
open. A chat or a coding session writes its mark as its thread renders; a mission writes it on its
own screen, a meeting on its own screen and on a topic of it; no list draws a mark at all. The rows
count what those screens lead to, and nothing else: the lists' searches, pills and folds do not
change what a feature's news is.

## Considered options

- Keep marks device-local, as ADR 0046 and 0056 decided: rejected by the requirement this was asked
  with — a mark that does not travel cannot say "checked on any device, checked everywhere". Their
  objection (a dot going quiet on the phone because the desktop read it) is now the wanted behaviour:
  the dot is news about the account, not about the seat.
- Carry the marks on each chat's record, through the plugin, as the sync's `CHAT_FIELDS` do: rejected
  because research missions and meetings are not chats at all — their lists live on the Host's own
  research and meetings tables — so the chat record could only ever answer for two of the four rows.
- One "last seen" timestamp per feature in the settings document: rejected because it cannot say
  *which* item was checked. Opening an old mission would clear the dot a newer one had earned, and
  each device's own list order would leak into the mark.
- Marks on each Host's plugin, keyed by item: rejected because a reader's news is not one server's —
  four bots hold four mission lists and the account is the only thing they share — and because it
  would ask the plugin to store a fact about the reader that no Hermes surface reads.
- A new IndexedDB table for marks so a Dexie live query could drive the sync: rejected as a schema
  change and a migration for something the store already does; the store's own change signal is
  enough, and `onLocalReadMarks` keeps a pulled mark from being pushed back.

## Consequences

- `read-marks.ts` grows a snapshot, an adopt-for-pull and a local-write signal; `sync.ts` adds the
  `reads` document to the account lane and a debounced pass of its own, and `netlify/lib/docs.ts`
  learns the name.
- The marks are monotonic and bounded on the device, so a mark that is evicted returns on the next
  pull and is evicted again. Nothing reads it; the item simply draws no dot until it is opened once
  more, as ADR 0056 already says of an evicted mark.
- A deleted chat's mark stays in the account document with no row to read it. Marks are small, and a
  tombstone per deleted item would cost more than the entry it removes.
- Research and Meetings rows read their Hosts' lists from the sidebar, not only from their screens:
  once as the row mounts, on the Host's word when it streams, and on a slow timer as the net. A bot
  turned off draws no row and is not read; Meetings asks nothing at all while its switch is off.
- A mark is written from the item's own clock (`updatedAt`, last activity, `updated_at`) as it has
  always been, which is the host's clock on missions and meetings. A device whose clock is badly out
  of step with its Host will misread its own news, exactly as chats already do.
