# On a new device, Code's newest sessions arrive first and the rest wait for Load older

## Goals

- **G1** A device that has just signed in to an old account writes its newest code sessions first, so
  Code is usable while the account's history arrives, instead of filling with the oldest ones first.
- **G2** Code sessions older than a month are not loaded onto that device at all until the reader
  presses Load older.

## Non-goals

- Bounding a bot's plain chats: the ask is Code's, and a chat is not a project session.
- Hiding rows a device already holds: the guard is on what a merge writes, not on what a list draws,
  so a session already loaded — or loaded by the press — is drawn as it is today.
- A paged merge: the host still answers its whole chat list in one document.

## Change map

| Layer | Status | Goals | Tested at |
|---|---|---|---|
| The merge's window rule (`src/lib/sync-window.ts`) | new | G1, G2 | `scripts/test-sync-window.mjs` |
| The chat-list sync (`src/lib/sync.ts`) | changed | G1, G2 | `scripts/test-sync-window.tsx` |
| The Code screen (`src/routes/code.tsx`) | changed | G2 | `scripts/test-code-load-older.tsx` |
| The decision record (`docs/adr`) | new | — | read by a person |

## Flows

### F1: a device signs in, and its merge fills Code newest first (changed). Test: "a device signing in writes its newest sessions first and holds the older ones back"

```mermaid
sequenceDiagram
  actor User
  participant Sync as chat-list sync
  participant Hook as host chat store
  participant Rule as merge window rule
  participant DB as device database
  User->>Sync: signs in, app opens
  Sync->>Hook: POST /chats (this device's own records)
  Hook-->>Sync: every record it holds, in its own insertion order (oldest first)
  rect rgb(255, 245, 200)
  Sync->>Rule: order the pull, and split what waits
  Rule-->>Sync: the month's records newest first, and the count held back
  Sync->>DB: write them newest first
  Sync->>User: the sync's state carries the count held
  end
```

### F2: the reader asks for the older sessions (new). Test: "Code offers Load older for what the sync held, and the press brings the sessions in"

```mermaid
sequenceDiagram
  actor User
  participant UI as Code screen
  participant Sync as chat-list sync
  participant Hook as host chat store
  User->>UI: opens Code
  UI-->>User: the sessions it holds, newest first, and Load older
  User->>UI: presses Load older
  UI->>Sync: loadOlderChats(every bot that holds something)
  Sync->>Hook: POST /chats again, this bot's window open
  Hook-->>Sync: every record, as before
  Sync->>Sync: apply them newest first, holding nothing
  UI-->>User: every session, and no control
```

## Steps

1. **The month is a rule of its own.** Layers: the merge window rule. After: none. Check:
   `node --test scripts/test-sync-window.mjs` — red on the missing module, then green: a pull is
   ordered by each record's activity, newest first; a code session older than a month is held; a
   pinned one, a plain chat, a room's marks and a deletion are not.
   Done.

2. **A merge writes the newest first and holds the older code sessions.** Layers: the chat-list sync.
   After: 1. Check: `scripts/test-sync-window.tsx` against a host holding four sessions from 400 days
   to 2 days — red today (`four-hundred-days` lands before `two-days`), green after: only the month's
   records are written, newest first, and the sync's state names what each bot holds.
   Done.

3. **Code offers Load older, and the press brings them in.** Layers: the Code screen, the decision
   record. After: 2. Check: `scripts/test-code-load-older.tsx` over the same host — red on the missing
   control, green after: the row stands under the band while anything is held, the press opens the
   window, the older sessions arrive as rows, and the control leaves. Then `pnpm test`, `pnpm lint`,
   `pnpm typecheck` and `pnpm build`, and `pnpm e2e code-list` over the mock.
   Done.

## Decisions

- **The window reads the record's own activity clock**, `updatedAt` with the record's `at` behind it,
  because that is the clock a row's age is drawn from; a session begun years ago and worked in this
  morning is a recent session. Made by the agent.
- **Only a record carrying a `projectId` is held.** A plain chat and a room's marks sync exactly as
  they do now, because the ask is Code's. Made by the agent.
- **A pinned session is never held**, whatever its age: a pin is the reader keeping a row to hand, and
  a pin that arrived a minute after everything else would read as a lost pin. Made by the user (Q1).
- **A deletion is never held.** A session deleted on another device must leave this one as it does
  now, or a record nothing draws would stand in the store for ever. Made by the agent.
- **A month is 30 days.** A calendar month has no fixed length, and the constant reads in one line.
  Made by the agent.
- **What is held rides the sync's own state, per bot**, so a screen knows there is more without asking
  the host again, and the press is one call for every bot that holds something. Made by the agent.

## Risks

- The host still answers its whole chat list, so the request on a new device is as large as before;
  what changes is how much this device writes and draws.
- A held session is not on the device, so anything reading a project's sessions locally — the
  project's own page — shows fewer of them until the press.
- A device that already holds the account's history sees no new control: nothing is missing, so
  nothing is held.
- The press writes every older session in one pass; rows arrive newest first while it runs.

## Not now

- Paging the older rows in by month, from the request's own wording.
- A `since` or a limit on the plugin's own merge, so the envelope were smaller as well.
- The same window for plain chats, from the request naming code sessions.
