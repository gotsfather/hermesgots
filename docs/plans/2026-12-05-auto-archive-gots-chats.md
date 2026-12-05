# Auto-archived chats, on Hermes's clock

Hermes already archives a session nobody has touched for `sessions.auto_archive_days`, and Gots
already draws an archived session as archived (ADR 0159). So a Gots chat is auto-archived today —
except for the two places Gots and Hermes still disagree about it:

- a pin made in Gots is a field on the chat's record, never Hermes's `sessions.pinned`, so the idle
  sweep archives a chat the reader pinned;
- Gots's archive write leaves `auto_archived` — the sweep's provenance — alone, so a chat the sweep
  hid and the reader then archived here can be un-hidden by a later resume in Hermes while Gots still
  reads it as archived.

This change makes a pin Hermes's pin, the way ADR 0159 made an archive Hermes's archive, and makes
Gots's deliberate archive clear the sweep's provenance. The sweep stays Hermes's: no second
scheduler, no second interval, X is read where Hermes already reads it.

## Goals

- **G1** A Gots chat nobody has touched for X days is put away into Archived automatically, with X
  read from Hermes's `sessions.auto_archive_days` — one number, and no second Gots setting.
- **G2** A chat the reader pinned in Gots is never auto-archived.
- **G3** A pin made on Hermes's own surfaces shows as pinned in Gots.

## Non-goals

- A Gots-side scheduler, or a Gots setting for the interval: the sweep is Hermes's
  `sessions.auto_archive`, and the number is Hermes's `auto_archive_days`.
- Archiving a room on this clock: a room has no Hermes session, and its archive is the reader's own
  mark (ADR 0157).
- Carrying Gots's five-pin cap to Hermes: Hermes has no cap, and a pin made there is not this app's
  to refuse.

## Change map

| Layer | Status | Goals | Tested at |
|---|---|---|---|
| Plugin session metadata (`plugin/sessions.py`) | changed | G2, G3 | `plugin/tests/test_chat_pin.py` |
| Plugin chat routes (`plugin/__init__.py`) | changed | G2 | `plugin/tests/test_chat_pin.py` (the route) |
| Plugin chat list projection (`plugin/chats.py`) | changed | G3 | `plugin/tests/test_chat_pin.py` |
| App host client (`app/src/lib/hermes.ts`) | changed | G2 | `app/scripts/test-chat-pin.tsx` |
| App marks writer (`app/src/lib/chat-marks.ts`) | changed | G2 | `app/scripts/test-chat-pin.tsx` |
| Mock host (`app/scripts/mock-hermes.mjs`) | changed | G2 | `pnpm e2e chat` |
| Hermes's idle sweep (`sessions.auto_archive`) | affected | G1 | Hermes's own `archive_stale_sessions` tests |

## Flows

### F1: A reader pins a chat in Gots (changed). Test: "the pin switch tells Hermes, and the row here lands at once"

```mermaid
sequenceDiagram
  actor User
  participant Marks as App marks writer
  participant Host as Plugin chat route
  participant DB as state.db
  User->>Marks: turns the pin switch on
  Marks->>Marks: writes pinned/pinnedAt on the row
  rect rgb(255, 245, 200)
  Marks->>Host: POST chats/{id}/pinned {pinned: true}
  Host->>DB: UPDATE pinned over the chat's lineage
  Host-->>Marks: {pinned, host}
  end
  Marks-->>User: the switch, and no step back
```

### F2: Hermes's idle sweep puts a chat away (changed). Test: "an idle chat is archived at Hermes's number, and a pinned one is spared"

```mermaid
sequenceDiagram
  participant Sweep as Hermes idle sweep
  participant DB as state.db
  participant Plugin as Plugin list answer
  participant App as App chat list
  rect rgb(255, 245, 200)
  Sweep->>DB: archives tips idle auto_archive_days, pinned rows spared
  end
  App->>Plugin: GET chats
  Plugin->>DB: one pass: archived, pinned
  Plugin-->>App: records with archived / pinned laid in
  App-->>App: the row moves under Archived
```

## Steps

1. **A chat's pin reaches Hermes's own flag.** Goals: G2. After: none. Layers: plugin session
   metadata. Check: `python3 -m unittest plugin.tests.test_chat_pin -v` — the lineage cases fail
   before the write exists and pass after; `plugin/tests/test_chat_archive.py` stays green with the
   provenance case added. Done.
2. **The route and the list answer agree about a pin.** Goals: G2, G3. After: 1. Layers: plugin chat
   routes, plugin chat list projection. Check: the same module's route and projection cases, red then
   green. Done.
3. **The app asks the host to pin, and Hermes's pin shows in Gots.** Goals: G2, G3. After: 2. Layers:
   app host client, app marks writer, mock host. Check: `node --import ./scripts/component-hooks.mjs
   --test scripts/test-chat-pin.tsx`, red then green. Done.

## Decisions

- **The sweep stays Hermes's; Gots makes its pin Hermes's pin instead of scheduling its own.** Made by
  the agent: the user was away when the question was put, and the recommended answer was taken. Two
  sweeps would race, and Hermes's already reads the same number the request names.
  The other boundary was a plugin sweep beside `cleanup.run_daily`, archiving chats itself at
  `auto_archive_days`: rejected because it would race Hermes's sweep over the same rows and still need
  the pin write to spare a pinned chat, so it adds a scheduler and removes nothing.
- **Gots's deliberate archive clears `auto_archived` when the store has the column.** Made by the
  agent: it is what Hermes's own `set_session_archived` does, and without it the two surfaces can
  disagree after a resume (ADR 0159's stated consequence).
- **Hermes's pin is laid into the list answer, never taken out of it.** Made by the agent: an app
  build from before this route pins on the device alone, and a projection that cleared it would strip
  a reader's pin on every sync. A pin removed on the Desktop therefore stays until the reader unpins
  it here.
- **A record the projection changes takes the next clock.** Made by the agent after the review: the
  app applies a remote record only when its clock is strictly newer (`mergeDocs`), so a flag laid in
  without one was answered and never applied — for the pin and for the archive the sweep makes.
- **A pin read back from Hermes carries no `pinnedAt`.** Made by the agent: Hermes's column is a bare
  flag with no clock, and the app's order already reads a clockless pin as the earliest, then by the
  row's own activity — which is the order the request's "every X days" case needs.

## Risks

- A pin made before the chat's first turn has no Hermes session to write, so it stays on the device
  until a session exists; the idle sweep can't archive a chat nothing was sent in either (the daily
  cleanup deletes it instead).
- Hermes's sweep also archives sessions that are not Gots chats. That is Hermes's own behaviour and
  this change does not narrow it.
- A plugin older than `session_pin` leaves a pin on the device alone, exactly as before.

## Not now

- A Gots sweep for rooms, from the request's "gots sessions" read as conversations rather than
  sessions.
- Surfacing `sessions.auto_archive` in Gots's own settings, from the same reading: it is a Hermes
  setting and the General page mirrors Hermes's own tab.
