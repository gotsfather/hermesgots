# A meeting recorded on the charm, waiting in an inbox, and made the meeting it becomes

Two repositories. The firmware steps land in `hermesgots-charm`; the app steps in `hermesgots`. Every
firmware layer here is one [the ramble plan](2026-11-29-charm-ramble-day-notes.md) puts in place — the
capture engine, the file, the drain, the band's seat — so this plan adds a second kind of capture and
the phone's side of it, and nothing on the host. Steps are `M1…M4` here and `R1…R10` there; an `After`
names either plan's labels, and the two plans are one task graph with no cycle across them.

## Goals

- **G1** I start a recording from my phone, and the charm keeps recording when the phone walks away —
  ten minutes, with the glass dark and the microphone still running.
- **G2** When the phone comes back the recording crosses to it and waits in an inbox, undecided: no
  bot, no title, nothing to answer at the moment it was made.
- **G3** I assign it to a bot and it becomes the meeting the app already builds: transcribed into
  parts, its notes written with citations, on the same screen as a meeting recorded on the phone.
- **G4** The charm says it is recording and for how long, and a recording that hits its limit or its
  room ends itself and says so rather than losing the end of it.

## Non-goals

- Merging two recordings into one meeting: two recordings are two meetings.
- A meeting started by a gesture on the charm; the phone starts it.
- Recording more than one capture at a time, of either kind.
- Encryption at rest for the audio waiting on the charm or in the inbox.
- Naming a recording before it is assigned, trimming it, or splitting it.
- Any use of the charm's Wi-Fi or tailnet, or a transcript on the charm.
- Keeping the phone's copy after the meeting exists, or syncing it to a second device.
- Expiring an inbox row nobody assigns.

## Change map

| Layer | Status | Goals | Tested at |
|---|---|---|---|
| `ramble::Capture` (`include/ramble.h`, `src/ramble.cpp`) — the meeting kind, its cap, its start and stop by op | changed | G1 | `test/test_ramble.cpp` |
| `ramble_board` (`src/ramble_board.cpp`) — the frames a meeting's drain sends, the seat's word | affected | G1, G2 | `pio run` |
| `CaptureStore` (`src/store.cpp`) — a meeting's file beside a ramble's | affected | G1 | `pio run` |
| `control` (`src/control.cpp`) — `Recorder` (`0x54`) | changed | G1 | `test/test_control.cpp` |
| Route contract (`docs/PROTOCOL.md`) — the second kind | changed | G1 | read against `test/test_control.cpp` |
| `charm-protocol.ts` — the `Recorder` frame, the entry's kind | changed | G1 | `scripts/test-charm-drain.mjs` |
| `charm.ts` — the drain hands what it drained to a consumer by kind | affected | G2 | `scripts/test-charm-drain.mjs` |
| `ramble.ts` (`app/src/lib/ramble.ts`) — a meeting's entry is kept, never posted | changed | G2 | `scripts/test-ramble.mjs` |
| `charm-recordings.ts` (`app/src/lib/charm-recordings.ts`) — the inbox's rules, `db.charmRecordings` | new | G2, G3 | `scripts/test-charm-recordings.mjs` |
| The Meetings screen (`app/src/routes/meetings.tsx`) — the inbox group above the list, a recording's sheet | changed | G2, G3 | `scripts/test-charm-recordings.tsx` |
| Settings → Charm (`app/src/components/settings/charm.tsx`) — Record and Stop | changed | G1 | `scripts/test-charm-settings.tsx` |
| `charm-words.ts` — the group's, the row's and the sheet's words | changed | G3 | `scripts/test-charm-words.mjs` |
| `meetings.ts` — `addRecording` reached from a charm recording | affected | G3 | `scripts/test-charm-recordings.mjs` |
| The meetings feature (`plugin/meetings.py`, unchanged) | affected | G3 | `plugin/tests/test_meetings.py` |
| The mock host (`app/scripts/mock-hermes.mjs`) | changed | G2, G3 | `scripts/test-charm-recordings.tsx` |

## Flows

### F1: the phone starts a meeting, then leaves (new). Test: "a meeting begun by the op records with the glass dark and ends at its cap"

```mermaid
sequenceDiagram
  actor Reader
  participant Page as Settings → Charm
  participant Proto as charm-protocol.ts
  participant Cap as ramble::Capture
  participant Store as CaptureStore
  Reader->>Page: Record
  rect rgb(255, 245, 200)
  Page->>Proto: Recorder(meeting, start)
  Proto->>Cap: the ask, over control
  Cap->>Store: one entry, its cap ten minutes and 1,200 KB
  end
  Reader->>Page: walks away with the phone
  Note over Cap,Store: frames keep landing, the screen naps
  Cap->>Store: at the cap, the entry closes and keeps what it has
  Cap-->>Reader: one buzz, and the seat says Saved 10m
```

A start with no room is the same walk one step shorter: the store's 90% rule answers before the
microphone opens, the phone draws the reason, and no file and no phrase are spent.

### F2: the recording drains onto the phone and waits (new). Test: "a drained meeting is one inbox row with its instant, its offset and its length"

```mermaid
sequenceDiagram
  actor Reader
  participant Page as Meetings
  participant Drain as charm.ts
  participant Inbox as charm-recordings.ts
  participant Kept as db.charmRecordings
  Reader->>Page: opens Meetings, phone back in range
  Page->>Drain: drain what the charm holds
  Drain->>Drain: Entries, Drain, the window's ack, one Ogg Opus file
  rect rgb(255, 245, 200)
  Drain->>Inbox: the file, its instant, its offset and its ms
  Inbox->>Kept: one row, no bot, waiting
  end
  Kept-->>Page: a row above the list, its length and its day
```

A drain cut in the middle, and the place it resumes at, is the ramble plan's F1: the ack moves a
cursor and `Landed` frees the bytes, so the phone asks again from where it stopped.

### F3: a recording becomes the meeting (new). Test: "assigning a recording creates a meeting with one part, uploads it and finishes it"

```mermaid
sequenceDiagram
  actor Reader
  participant Sheet as a recording's sheet
  participant Inbox as charm-recordings.ts
  participant Upload as meetings.ts addRecording
  participant Host as the meetings feature
  Reader->>Sheet: Assign to a bot
  rect rgb(255, 245, 200)
  Sheet->>Inbox: the Ogg as a file, and its facts
  Inbox->>Upload: addRecording(bot, title, file)
  Upload->>Host: POST meetings (parts: 1), the part, finish
  end
  Host-->>Reader: the meeting, transcribing
  Inbox->>Inbox: the row goes — the meeting holds it now
```

### F4: a recording the inbox will not take (new). Test: "a full inbox leaves the recording on the charm and acknowledges nothing"

The drain asks the inbox first; eight rows or ten megabytes already waiting answers no, so nothing is
sent, nothing is acked, and the charm keeps the entry — the reader is told on the screen and by the
seat still saying `Saved`.

## Steps

1. **The charm records a meeting for ten minutes with nobody near it.** `ramble::Capture` gains its
   second kind: started and stopped by an op rather than a hold, capped at 600 s and 1,200 KB, closed
   by whichever comes first, with the store's 90% rule checked at the start so a refusal costs no
   phrase and no microphone. `Recorder` (`0x54`, `[kind u8][action u8]`) joins `control`; the seat
   draws `Rec 4m` while it runs and `Saved 10m` once it closes; a tap on a lit glass ends it, because
   the phone may be in the next room. `docs/PROTOCOL.md` gains the second kind. Goals: G1, G4.
   After: R1, R2. Layers: `ramble::Capture`, `control`, route contract, `ramble_board`,
   `CaptureStore`. Check: `test/test_ramble.cpp` — "a meeting begun by the op records with the glass
   dark and ends at its cap", "a meeting that would pass 90% is refused at the start with its own word
   and writes nothing", "a tap ends a meeting" — red first, then green; `test/test_control.cpp` "a
   Recorder start names its kind, and its stop closes the entry it started" red first, then green.

2. **Record and Stop from the charm's page, and the recording is kept, not posted.** The page's
   Record row writes `Recorder` over the link it already holds and becomes Stop while the charm
   records; a drained entry of the meeting kind is written to `db.charmRecordings` as one Ogg with its
   instant, its offset and its ms, and is never uploaded by the drain's own path — a recording with no
   bot has no host to go to. The Record row is offered only where Meetings is on, and says why once
   where it is not: a recording whose destination is switched off is a trap. Goals: G1, G2. After:
   R4, R5, 1. Layers: `charm-protocol.ts`, `charm.ts`, `ramble.ts`, `charm-recordings.ts`,
   Settings → Charm. Check: `scripts/test-charm-drain.mjs` "a drained meeting is kept and never
   posted" red first, then green; `scripts/test-charm-settings.tsx` "Record asks the charm for a
   meeting and the row becomes Stop" and "the Record row is withheld where Meetings is off, with its
   reason" red first, then green.

3. **The inbox is drawn.** `charm-recordings.ts` holds the rules the screen and the drain share: the
   order (newest first), what a row is called, the device's bound — eight recordings or ten megabytes,
   whichever comes first — and what a recording says when the bound is reached: the drain stops,
   nothing is acked, and the charm keeps it. The Meetings screen draws the rows above its list, only
   while something waits, each with its day, its length and how much of it the phone holds; a row is
   deleted behind the one destructive confirmation, and its bytes go with it. A partial row is drawn
   as partial and cannot be assigned until it is whole. Goals: G2. After: 2. Layers:
   `charm-recordings.ts`, the Meetings screen, `charm-words.ts`, the mock host. Check:
   `scripts/test-charm-recordings.mjs` "a drained meeting is one inbox row with its instant, its
   offset and its length", "the inbox is newest first and stops at eight rows or ten megabytes", "a
   full inbox leaves the recording on the charm and acknowledges nothing", and "a partial recording
   is drawn as partial and cannot be assigned" — red first, then green;
   `scripts/test-charm-recordings.tsx` "a recording from the charm is one row above the list with its
   day and its length" red first, then green.

4. **Assigning it to a bot makes the meeting.** A recording's row opens a sheet: its time, its length,
   a bot picker listing only the bots whose host can hear a recording — with the host's own sentence
   beside the ones that cannot, the `noAudio` answer the Meetings screen already reads — and a title
   prefilled from its day and its time, editable. Assigning hands the Ogg to `addRecording` as one
   part (1.2 MB is under the chunk bound, so there is nothing to chunk), and the row is dropped only
   once the meeting exists on its host; a refused upload leaves the row with the host's words under
   it. Goals: G3, G4. After: 3. Layers: the Meetings screen, `charm-recordings.ts`, `meetings.ts`,
   the meetings feature, `charm-words.ts`. Check: `scripts/test-charm-recordings.mjs` "assigning a
   recording creates a meeting with one part, uploads it and finishes it", "a recording the host
   refused stays in the inbox with its reason", "a bot whose host cannot hear is not offered" — red
   first, then green; `python3 -m unittest plugin.tests.test_meetings -v` stays green, its
   create/add/finish cases driving the same route a charm's recording now takes.

## Decisions

- **A meeting is started from the phone, not from a gesture.** Made by the agent, and the question was
  put to the user and went unanswered, so it is the agent's to be overturned: the phone is in the room
  when a meeting begins, its screen is where the meeting is named and where the recordings are listed,
  and the charm's A-hold is the ramble's. A meeting can begin with the phone and carry on without it,
  which is what "without a phone" has to mean — nobody starts a meeting in an empty room.
- **One capture engine, two kinds.** Made by the agent, because the microphone, the encoder, the file,
  the drain and the budget are the ramble's already; a meeting with a store of its own would be a
  second of each, and the flash has one of each to give.
- **Ten minutes, 1,200 KB, inside a 2,400 KB budget.** Made by the agent, from the arithmetic: 16 kbps
  is 2,000 B/s, so ten minutes is 1.2 MB, the whole filesystem is thirty minutes, and the budget keeps
  a megabyte for the pictures, the pet, the alert and the log. Ten is the promise; the cap is what the
  glass says, and a longer meeting is a second recording.
- **A recording has no bot until it is assigned.** Made by the agent, because a bot picked before the
  recording is a guess about who the room was for, and the assignment is the whole point of an inbox.
- **The inbox is a group on the Meetings screen.** Made by the agent, because that is where a
  recording goes next, and the item above a list is closer to the reader than a second list on another
  screen; the Record row is withheld where Meetings is off so an inbox can never exist without its
  destination.
- **The phone's copy is dropped once the meeting exists.** Made by the agent, because the meeting's own
  copy is on its host from the first chunk, and a second copy on the phone is a file nobody reads.
- **No host route is added, and nothing in the meetings API changes.** Made by the agent, because
  `create` with `parts`, `add_part` and `finish` already take one file under nine megabytes, and a
  charm-specific create route would be the same call with a second name.
- **The screen naps while a meeting records.** Made by the agent, because recording with the glass
  dark is the only way ten minutes fits in the battery, and nobody looks at a watch during a meeting.
- **`Recorder` carries the ask and the stop, and nothing else is added to the wire.** Made by the
  agent, because the drain, the ack and the fence are the ramble plan's, and a second vocabulary for
  the same three facts would be two words for one door.

## Risks

- **Ten minutes is the cap, not a promise.** A meeting longer than ten minutes is two recordings, and
  merging them is declined: two inbox rows, two meetings, two sets of notes.
- **Once the phone is away there is no stop.** The phone's Stop cannot reach it, so the cap is what
  ends the recording — a tap on the glass is the only hand the reader has.
- **The inbox has no expiry.** A recording nobody assigns holds the phone's storage for ever, and the
  charm's copy is gone once it crosses, so a delete is final.
- **The drain needs the app in front.** It runs at launch, on `onReturn` and when Meetings opens, so a
  meeting recorded with the phone away waits until the app is next opened, and the seat honestly says
  `Saved 10m` until then.
- **One undrained meeting at a time.** The budget is 2,400 KB shared with rambles, so a second
  ten-minute recording is refused at its start while the first has not crossed.
- **A recording is on one phone.** It syncs nowhere, so a lost phone loses an unassigned meeting.
- **Only a board settles ten minutes.** Screen off, radio idle, one capture at 40–90 mA is 1.5–3% of
  a 450 mAh cell — arithmetic, not a measurement — and the flash's write pattern is the other thing a
  desktop cannot prove.
- **The meeting's own copy is the only one.** A recording whose upload is cut off leaves a meeting in
  `uploading` on its host, and the Meetings screen's retry is what finishes it; the inbox row has gone
  with the file attached to that meeting.

## Not now

- Merging interrupted takes into one meeting, or splitting one recording into two.
- A meeting started by a gesture on the charm.
- Draining a meeting while it is still being recorded, so an hour-long meeting is possible with the
  phone in the room.
- A player for a meeting's audio on its host, or a transcript of it on the charm.
- Assigning one recording to several bots, or to a project at the same time.
- Expiring an inbox row, or a title the bot writes from the recording's first minutes.
