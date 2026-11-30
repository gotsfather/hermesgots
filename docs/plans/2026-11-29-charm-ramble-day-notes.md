# A ramble spoken into the charm: a day note the bot reads, and the one tap it waits for

Two repositories. The firmware steps land in `hermesgots-charm`; the plugin and app steps in
`hermesgots`. The companion plan, [meeting capture](2026-11-29-charm-meeting-capture.md), adds a
second kind of capture to the transport this plan builds and names these steps in its `After`.

## Goals

- **G1** I hold a side button, say a thing, and let go. My charm keeps it even when the phone is not
  there, my phone carries it over, and my bot's host hears it into words.
- **G2** One bot reads each ramble and says what it made of it: the todos it took, the note it filed,
  the message it drafted — and what it wants my permission for.
- **G3** A day note: the day's rambles as a timeline I scrub day by day, each entry saying what the
  bot made of it and what is waiting on me.
- **G4** The glass tells me what the charm is holding — recording, saved with minutes in hand,
  sending, sent — and a capture that will not fit is refused before it starts, never overwritten.
- **G5** When I ask, the day opens with a header in the bot's words.

## Non-goals

- A global "Waiting for you" strip above the timeline: waiting is shown per day.
- Merging two interrupted takes into one ramble, or one meeting out of two recordings.
- Bot-to-bot handoff: a ramble is read by one bot and no other.
- Encryption at rest for the audio the charm holds.
- Near-duplicate suppression: two rambles saying one thing are two entries.
- Retiring the charm's spoken turn (`talk.cpp`, its tailnet line, the speaker). It cannot reach a host
  in this scope and is left exactly as built, for the phase that gives the charm a network.
- Editing a ramble's words or its reading after it lands, and hearing the audio again on the host.
- Any use of the charm's own Wi-Fi or tailnet: the phone is the only way off it.
- A drain with the app closed: it runs when the app opens, returns, or the charm's page opens.
- A second thing a ramble may ask for (a code session, a routine run): each needs a repository or a
  job chosen before it could start, so neither is offered.

## Change map

| Layer | Status | Goals | Tested at |
|---|---|---|---|
| `talk_board` → `voice_board` (the microphone island, the codec, the capture task, the frame sink) | changed | G1 | `pio run`, `test/test_talk.cpp` |
| `ramble::Capture` (`include/ramble.h`, `src/ramble.cpp`) — the press's run, the entry, the budget, the drain's place | new | G1, G4 | `test/test_ramble.cpp` |
| `ramble_board` (`src/ramble_board.cpp`) — the encoder's sink, the files, the notify characteristic | new | G1, G4 | `pio run` |
| `CaptureStore` (`src/store.cpp`) — `/ramble/<n>.opus` and `/ramble.idx`, written atomically | changed | G4 | `test/test_ramble.cpp` |
| `control` (`src/control.cpp`) — `Entries`, `Drain`, `Ack`, `Landed` | changed | G4 | `test/test_control.cpp` |
| The view (`src/screen.cpp`, `include/screen.h`) — who a hold speaks to, the band's fourth seat | changed | G1, G4 | `test/test_screen.cpp` |
| `sleep` (`src/sleep.cpp`, `include/sleep.h`) — whether a capture holds the glass lit | affected | G1, G4 | `test/test_sleep.cpp` |
| `main` (`src/main.cpp`) — the capture's tick and the drain's window | changed | G1 | `pio run` |
| Route contract (`docs/PROTOCOL.md`) | changed | G4 | read against `test/test_control.cpp` |
| `charm-protocol.ts` — the four frames, the entry's listing | changed | G4 | `scripts/test-charm-drain.mjs` |
| `charm.ts` — the drain, the audio subscription | changed | G4 | `scripts/test-charm-drain.mjs` |
| `ogg-opus.ts` (`app/src/lib/ogg-opus.ts`) — frames into one Ogg Opus file | new | G1 | `scripts/test-ogg-opus.mjs` |
| `ramble.ts` (`app/src/lib/ramble.ts`) — the day's rule, the entry, the upload | new | G1, G3 | `scripts/test-ramble.mjs` |
| Plugin `ramble` routes (`plugin/ramble.py`) | new | G1, G2, G3, G5 | `plugin/tests/test_ramble.py` |
| The bot's reading (`plugin/ramble_reading.py`) — one model call, a validated shape | new | G2 | `plugin/tests/test_ramble_reading.py` |
| `gots.db` — `ramble`, `ramble_days` | new | G2, G5 | `plugin/tests/test_ramble.py` |
| `info`'s features (`plugin/__init__.py`) — `ramble`, gated on hear-and-write | changed | G3 | `plugin/tests/test_ramble.py` |
| `src/routes/day.tsx` — the day note | new | G3, G5 | `scripts/test-day-note.tsx` |
| The sidebar's row (`src/components/app-shell.tsx`, `src/lib/sidebar-layout.ts`) | changed | G3 | `scripts/test-day-note.tsx` |
| The research feature (`plugin/research.py`) — a mission started by an entry's tap | affected | G3 | `plugin/tests/test_ramble.py` |
| Settings → Charm (`app/src/components/settings/charm.tsx`) — the bot that reads rambles | changed | G2 | `scripts/test-charm-settings.tsx` |
| `scripts/mock-hermes.mjs` — the ramble routes | changed | G3 | `scripts/test-day-note.tsx` |

## Flows

### F1: a ramble is spoken, kept, crossed and heard (new). Test: "a capture drained and heard is posted as one ramble with its instant, its offset and its words"

```mermaid
sequenceDiagram
  actor Reader
  participant View as the view
  participant Cap as ramble::Capture
  participant Store as CaptureStore
  participant Phone as charm.ts
  participant Host as plugin ramble routes
  participant Ear as the host's speech model
  Reader->>View: holds A past 400 ms
  rect rgb(255, 245, 200)
  View->>Cap: the run is the capture's
  Cap->>Store: a new entry, a record that says recording
  end
  Reader->>View: lets go
  Cap->>Store: the entry closes with its frames, its ms and its instant
  Phone->>Cap: Entries, then Drain
  Cap-->>Phone: a window of notifications
  Phone->>Cap: an Ack after every window
  Phone->>Phone: one Ogg Opus file from the frames
  Phone->>Host: POST ramble — the file, at, offset, ms
  rect rgb(255, 245, 200)
  Host->>Ear: the file, as lines
  Ear-->>Host: the words
  Host-->>Phone: 202, the entry in `reading`
  end
  Phone->>Cap: Landed — the entry may go
```

A host that cannot hear answers with its reason and starts nothing; the phone keeps its own copy and
the charm keeps its entry, so a ramble spoken into a broken host is spoken again rather than lost.

### F2: the bot reads it (new). Test: "a reading files a todo and a note, and a mission waits for one tap"

```mermaid
sequenceDiagram
  participant Host as plugin ramble routes
  participant Read as the bot's reading
  participant DB as ramble, ramble_days
  Host->>Read: the transcript, the day's earlier entries, the acts it may name
  rect rgb(255, 245, 200)
  Read-->>Host: a title, a gist, up to three acts
  Host->>Host: validate: an unknown act is dropped, a field past its bound is refused
  end
  Host->>DB: the reading, the acts it may do, the proposals it may not
  DB-->>Host: `read`
```

### F3: the day note, as the reader scrubs it (new). Test: "the timeline is the day the reader scrubbed to, with the reading each entry got"

```mermaid
sequenceDiagram
  actor Reader
  participant Day as src/routes/day.tsx
  participant Rule as ramble.ts
  participant Host as plugin ramble routes
  Reader->>Day: opens the day note
  Day->>Rule: which day is today, in this phone's offset
  Rule-->>Day: the day key
  rect rgb(255, 245, 200)
  Day->>Host: GET ramble?day=<key>
  Host-->>Day: the day's entries, each with its reading and what waits
  end
  Day-->>Reader: the timeline, oldest above newest, the header if one was asked for
```

### F4: a waiting entry gets one tap (new). Test: "a tapping entry starts one mission and links it, and a second tap starts nothing"

```mermaid
sequenceDiagram
  actor Reader
  participant Day as src/routes/day.tsx
  participant Host as plugin ramble routes
  participant Mission as the research feature
  Reader->>Day: taps the one button on a waiting entry
  rect rgb(255, 245, 200)
  Day->>Host: POST ramble/{id}/act
  Host->>Mission: research.create over the entry's words, then spawn
  Mission-->>Host: the mission's id
  Host-->>Day: the entry, its mission linked, nothing waiting
  end
```

### F5: a capture that will not fit is refused before it starts (new). Test: "a capture that would pass 90% is refused with its own word and writes nothing"

The press asks the store for room before the microphone opens; the answer is `Full`, one buzz, no file,
and the band's seat carries the word.

## Steps

1. **Preparatory refactor: the microphone the capture borrows.** The microphone island, the libopus
   encoder, the capture task and the frame sink move out of `src/talk_board.cpp` into
   `src/voice_board.cpp` behind `include/voice_board.h`; `talk_board` keeps the turn's transport and
   is handed the voice it records from. The same island, the same task, the same 20 ms frames, the
   same tailnet request, the same `No mic` doors. Prepares: 2, 6. After: none. Layers: `talk_board` →
   `voice_board`. Check: `bash scripts/test-host.sh` green before and after with `test_talk.cpp`
   unchanged, and `pio run` builds. Done.

2. **The capture's rules, on a desktop.** `ramble::Capture` gets a press's run of its own: a hold past
   400 ms opens an entry, the release closes it, a 120-second cap ends it, and the entry is
   `{kind, at, frames, ms}` with frames appended one at a time. The store's rule is one comparison —
   the entry's cap fits in what is left under a 2,400 KB budget, refusing at 90% — checked before the
   microphone opens. The drain's place, its window, and `Landed`'s delete live here too, all
   transport-free, so the whole of it is driven by a clock, a memory store and a counted microphone.
   Goals: G1, G4. After: none. Layers: `ramble::Capture`. Check: `test/test_ramble.cpp` — "a 399 ms
   hold opens no entry", "a release closes an entry with its frames and its ms", "a capture that would
   pass 90% is refused with its own word and writes nothing", "an ack moves the place and an entry is
   dropped only by Landed", "the drain holds while a capture records" — red first, then green. Done.

3. **A hold writes a ramble to the flash, and the band says so.** `ramble_board` puts the encoder's
   frames into `/ramble/<n>.opus`, closes it with `/ramble.idx` beside it, and the view gains the one
   rule that decides who a hold speaks to plus the band's fourth seat's four states: recording,
   `Saved 4m` for what waits, sending, sent. The index is written the way `store.cpp` writes every
   record — a magic, a temp file, an atomic rename, validated on load, a file from before this build
   still read — because it is the one file a power cut corrupts, and it is what says how much of a
   capture the phone already holds. A capture says whether it holds the glass lit: a ramble does, a
   meeting does not, and `sleep` naps on that fact — so a ten-minute recording runs with the screen
   dark and a tap wakes it to the seat without ending the capture. `main` gives the capture one tick a
   pass, and the microphone is the turn's while a turn is live, so the two can never open it together.
   Goals: G1, G4. After: 1, 2. Layers: `ramble_board`, `CaptureStore`, the view, `sleep`, `main`.
   Check: `test/test_screen.cpp` "the seat says Saved with the minutes waiting, and Full when the
   store refused" red first, then green; `test/test_sleep.cpp` "a capture naps the glass and a tap
   shows the seat" red first, then green; `test/test_ramble.cpp` "an index half-written by a power
   cut is not a capture" red first, then green; `pio run` builds. Done.

4. **The charm hands a capture over the link.** Four ops on `control` — `Entries` (`0x50`, the ask,
   answered with a listing of at most four entries), `Drain` (`0x51`), `Ack` (`0x52`), `Landed`
   (`0x53`) — and one notify characteristic, `1fa26b14-…`, where a notification is
   `[entry u8][firstSeq u16][count u8]` and ten frames. `ramble_board` sends a window ahead of an ack
   and nothing while a capture records. `docs/PROTOCOL.md` gains the block. An ack moves the cursor
   the phone will resume from and nothing else: a LittleFS file cannot be shortened in place, so
   bytes are freed by `Landed` alone, and the plan says so rather than promising space back.
   Goals: G4. After: 2, 3. Layers: `control`, `ramble_board`, `ramble::Capture`, route contract.
   Check: `test/test_control.cpp` — "Entries lists each waiting capture with its kind, frames, ms and
   instant", "Drain on an index the charm does not hold is BadIndex", "an Ack past the entry's frames
   is BadMessage", "Landed deletes only the entry it names" — red first, then green. Done.

5. **The phone collects them, muxes one file, and posts it.** `charm-protocol.ts` builds and reads the
   four frames; `charm.ts` subscribes to the audio characteristic, asks `Entries`, drains each entry in
   turn with the window's ack, resumes at the place it holds, and runs at three moments it already has
   — launch, `onReturn`, and the charm's page opening. `ogg-opus.ts` muxes the frames into one Ogg
   Opus file at 16 kHz mono: an `OpusHead` with the encoder's pre-skip, an empty `OpusTags`, one page
   per fifty frames, and a granule count that is the frames' 48 kHz samples plus the pre-skip.
   `ramble.ts` posts that file with the entry's instant, its offset and its ms, and `Landed` goes out
   only after the host has answered — so a phone that dies mid-upload leaves the capture on the
   charm to be sent again rather than losing it. Goals: G1, G4. After: 4. Layers:
   `charm-protocol.ts`, `charm.ts`, `ogg-opus.ts`, `ramble.ts`. Check:
   `scripts/test-charm-ramble.mjs` "a capture drained and heard is posted as one ramble with its
   instant, its offset and its words", `scripts/test-charm-drain.mjs` "a drain asks what is waiting,
   acks a window at a time, and resumes at the gap", "a take the host refused sends no Landed
   and leaves the entry on the charm", and `scripts/test-ogg-opus.mjs` "frames muxed into one file
   whose granule counts them all, at 16 kHz mono" — red first, then green. Done.

6. **A ramble becomes a record on the bot's host.** `POST ramble` takes the Ogg as its body with
   `at`, `offset` and `ms`, keeps the bytes under `plugin-data/gots/rambles/<id>/`, hears them with
   the speech model `dictation.py` already uses, and answers 202 with the entry at `hearing`. The
   transcript lands on the row and the audio is deleted the moment it does. `info` advertises `ramble`
   only where the host can both hear and write — the gate `meetings.available()` already makes — so a
   host that cannot draws the day note's one refusal rather than an empty day. An entry whose `at` is
   0 (a charm never linked to a clock) is stamped by the phone at the drain, and says so on the row.
   Goals: G1, G2. After: 5. Layers: plugin `ramble` routes, `gots.db`, `info`'s features. Check:
   `plugin/tests/test_ramble.py` — "a posted ramble is stored with its words, its instant and the
   phone's offset", "the audio is gone once the transcript lands", "a host that cannot hear
   advertises no ramble feature", "an entry with no clock is stamped by the phone and says so", "a
   take posted twice is one entry" — red first, then green. Done.

7. **One model call reads it.** `ramble_reading.py` makes one call to the profile's own model, the way
   `meetings.py` writes its notes, with the transcript, the day's earlier entries and the acts it may
   name; it takes back one shape — a title, a gist and at most three acts — and validates it in code,
   never trusting it: an act of a kind it does not know is dropped, a field past its bound is refused,
   and an answer that is not the shape leaves the entry `read` with its transcript and no reading.
   The reading may do a todo, a note, or a message drafted into one of the bot's chats and left
   unsent — the three acts that cost nothing and can be undone. A mission is not done: it is held as
   one proposal with its words, waiting for a tap. A line naming an act the plugin cannot start is
   dropped and the entry still files. Goals: G2. After: 6. Layers: the bot's reading, `gots.db`,
   plugin `ramble` routes. Check: `plugin/tests/test_ramble_reading.py` — "a reading files a todo and a
   note, and a mission waits for one tap", "an act of a kind the reading does not know is dropped and
   the entry still files", "a reading that is not the shape is kept as no reading at all" — red first,
   then green. Done.

8. **The day note is drawn.** `/day` reads one day, oldest entry above newest, each a row of its
   clock, the bot's gist, what it did and a waiting row where it asked for one; a date stepper steps
   a day at a time, never past today, with a *Today* back; the empty state is one sentence. A sidebar
   row opens it, gated on the host's `ramble` feature the way Meetings' row is gated on its own.
   `ramble.ts` holds the two rules the screen owns and the host must not: the day is the entry's own
   instant plus its own offset, read as a date, so a day runs midnight to midnight and a ramble at
   02:30 is the day it was spoken on — an entry never moves day, and no stored key can disagree with
   it. (This plan first had the day turn over at 04:00, so a ramble at 02:30 belonged to the evening
   before; the user overturned that — a day is the calendar's.) Settings → Charm gains the
   one row this needs: which bot reads rambles, defaulting to the bot already synced. The mock host
   answers three days, so the scrubber is proved with no phone. Goals: G3. After: 6, 7. Layers:
   `src/routes/day.tsx`, `ramble.ts`, the sidebar's row, Settings → Charm, `mock-hermes.mjs`. Check:
   `scripts/test-ramble.mjs` "02:30 is the day it was spoken, in the entry's own offset" and "an
   entry's day never changes when the phone's offset does" red first, then green;
   `scripts/test-day-note.tsx` "the timeline is the day the reader scrubbed to, with the reading each
   entry got", "a day with nothing says so", "the stepper will not go past today", "a host without the
   feature draws one refusal" — red first, then green. Done.

9. **What waits gets one tap.** A reading that proposed a mission draws one row with one button and
   what it would spend; the tap posts `ramble/{id}/act`, the plugin creates the mission over the
   entry's words and spawns it, and the entry keeps the mission as its outcome. A second tap, or an
   entry that asked for nothing, answers 409 and starts nothing. Goals: G2, G3. After: 7, 8. Layers:
   plugin `ramble` routes, `src/routes/day.tsx`, the research feature. Check:
   `plugin/tests/test_ramble.py` "a tapping entry starts one mission and links it, and a second tap
   starts nothing" red first, then green; `scripts/test-day-note.tsx` "a waiting entry offers one tap
   and the tap starts the mission it asked for" red first, then green. Done.

10. **The day's header, on demand.** One action asks the bot for two sentences over that day's
    entries; the answer is kept in `ramble_days`, keyed by the newest change among the entries it was
    written from, so a second ask inside an unchanged day answers what is held rather than spending a
    call. A day with nothing said answers that, in the app's own words, and no call is made. Goals:
    G5. After: 8. Layers: plugin `ramble` routes, `gots.db`, `src/routes/day.tsx`. Check:
    `plugin/tests/test_ramble.py` "a day's header is written once, and again only when an entry
    changed" red first, then green; `scripts/test-day-note.tsx` "the header is drawn above the
    timeline only when it was asked for" red first, then green. Done.

## Decisions

- **Scope is two things: a ramble and a day note.** Made by the user, in the brief: no Wi-Fi, no
  tailnet, no bot of the charm's own, and the phone as its only network.
- **A day lives on the bot's host, not on the phone.** Made by the user (Q2): the phone reads it, so
  a second device sees the same day and nothing on the phone can disagree with the host.
- **A ramble is its own record — transcript, reading, state, outcome — not a message in a thread.**
  Made by the user (Q3).
- **The reading may act on three things and must ask for the fourth.** Made by the user (Q1): a todo,
  a filed note and a drafted message take no tap; a mission, a code session, a routine run or anything
  that sends or spends waits for one.
- **A ramble is read by one model call, and the plugin acts on its validated answer.** Made by the
  agent, because the user's rule is a guarantee and a bot run with tools is only an instruction: a
  prompt cannot stop a bot with a shell from spending, while a validated shape the plugin applies can.
  The cost is that a ramble cannot reach the bot's other tools — a canvas, a mail connector — and the
  reading is a call, not a turn.
- **Each capture is written to flash first, and the drain is the only way out.** Made by the agent,
  because a meeting must survive the phone leaving and a ramble must survive a walk out of range, and
  one path does both.
- **The ack buys a resume offset; only `Landed` frees bytes.** Made by the agent, because LittleFS
  cannot shorten a file in place, and a claim to free space mid-file would be a promise the filesystem
  cannot keep.
- **The transport is one notify characteristic, with the asks as `control` writes.** Made by the
  agent, because GATT properties are fixed and the existing `data` characteristic is write-only, so
  charm-to-phone audio needs its own characteristic; the phone's half reuses `control` and its status
  answers, the idiom `Battery` already uses.
- **The audio goes up as a dictation take.** Made by the agent, because `SUFFIXES` already accepts
  `audio/ogg`, the host already hears it with the same model at the bot's own cleanup level, and a
  second hearing route would be the same code with a second name.
- **The day is derived from the entry's own instant and offset, never stored.** Made by the agent,
  because a stored key is a second copy of a rule that can disagree with it, and an entry carrying its
  own offset cannot move day when the reader's zone does.
- **Ramble on A, the turn left on B.** Made by the agent, because B alone already runs the turn and A
  alone is read by nothing but the gear's chord, so a capture on A costs one rule and retires nothing.
- **The bot that reads rambles is a setting in Settings → Charm, defaulting to the bot already
  synced.** Made by the agent, and the question this answers was put to the user and went unanswered,
  so it is the agent's to be overturned: the day note is one host's, so the bot must be one bot, and
  the charm's carousel selection is not synced back to the phone.
- **The day note is a sidebar row of its own.** Made by the agent, because a day you open most days
  belongs one tap from the shell, and Settings → Charm buries it behind a settings screen.
- **The day's todos are the entry's, not a chat's.** Made by the agent, because a ramble has no chat
  and creating a session per thought only to hold a list is a session per thought; the day note's
  todos are drawn on the entry and counted on the day.
- **One waiting act: a research mission.** Made by the agent, because the plugin can start one over a
  sentence today, and a code session or a routine needs a repository or a job chosen before it could.
- **No audio is kept on the host once the words land.** Made by the agent, because the day note draws
  the words and the reading, and re-hearing is a non-goal.

## Risks

- **A ramble reaches the host only when the app next opens.** There is no background drain: the charm
  holds what it has, the glass says how many minutes, and the newest entry on the day can be hours old.
- **The reading is one call, so a ramble cannot reach the rest of the bot's tools.** A canvas, a
  connector, a project — none of them is reachable from a ramble in this cut, and the day note cannot
  promise otherwise.
- **A day-note todo and a chat's todo are two lists.** The same word, two places; the app never merges
  them, and a reader who expects one list will look for it.
- **The gesture is the agent's, not the brief's.** A reader who expects one button for both finds A's
  hold unfamiliar; the fix is a firmware step, not a setting.
- **A charm whose clock has drifted files a ramble on the wrong day, and it never moves.** The RTC is
  set on every link the phone opens, so the drift is small; a charm carried for days without a link is
  the case that is wrong.
- **The offset is the phone's at the drain, not at the press.** A ramble spoken before a flight and
  drained after it can land on the day the phone is on now, and only across a midnight boundary.
- **The day rule is written twice** — in `plugin/ramble.py` and in `ramble.ts` — and only shared cases
  keep them in step. Each is three lines of date arithmetic now that a day is midnight to midnight.
- **A reading costs a call.** A day of rambles is a day of calls, and a slow model shows on the entry
  as `reading` for a minute.
- **16 kbps mono has to sound like speech.** The capture is CELT-only libopus at 16 kbps, 20 ms
  frames, 40 bytes — half what the turn sends — and whether that is enough for a whisper from a pocket
  is a board's answer, not a desktop's.
- **The flash is the sync's flash too.** 2,400 KB of captures plus the megabyte the pictures, the pet,
  the alert and the log need is the whole 3.44 MiB; a sync that needs the last megabyte while two
  captures wait fails with `StorageFailed`, and the captures are what must go first.
- **A capture that will not drain keeps its bytes.** Entries live until `Landed`, so a host that
  refuses every take fills the store and every press after it answers `Full` — truthful, and the
  reader's only door is the phone.
- **The Ogg muxer has no decoder on its side of the test.** The first host that decodes one is the
  first real proof; a muxer that is subtly wrong shows as a take nothing can hear.

## Not now

- A background drain over the alert path's native BLE, from this plan.
- Streaming a ramble to the host while it is spoken.
- A second waiting act — a code session, a routine run — behind the same entry.
- Merging the day's todos into a chat's todo list.
- A day index route, so the stepper can skip days with nothing on them.
- Re-hearing a ramble, editing its words, or pinning its reading to a model of its own.
- Retiring the charm's spoken turn, and the phase that gives the charm its own network.
