# A bot's door opens its chat without taking the chat screen down

## Goals

- **G1** Selecting a bot from the strip at the top of the Chat list no longer refreshes the whole chat
  on a display with room for two panes: the list keeps its lane and the chat stays drawn until the
  bot's chat lands, exactly as a thread press does.
- **G2** It is smooth for a bot whose host names no **Main** too: the Chat list keeps its lane beside
  the bot's door, and the door draws itself rather than the item lane standing empty.

## Non-goals

- The bot's doorway `/b/<bot>` keeps its job (ADR 0211, ADR 0221): a bot whose Main this device has
  never held is still asked for one on the way in, and nothing is ever made here.
- Bot Chat v1's sidebar row, which takes the same doorway, is untouched.

## Change map

| Layer | Status | Goals | Tested at |
|---|---|---|---|
| UI — `src/components/bot-strip.tsx` | changed | G1 | e2e `chat`, the strip at 1280px |
| UI — `src/components/chat/bot-door.tsx`, `src/App.tsx` | changed | G2 | e2e `chat`, the strip at 1280px |
| App shell — `src/lib/pane.ts` | changed | G2 | e2e `chat`, the lane at 1280px |
| Record — `docs/adr/0222-*.md`, `docs/adr/0211-*.md` | new, changed | G1, G2 | — |

## Flows

### F1: a reader presses a bot's tile over the Chat list, at a width with room (changed)

```mermaid
sequenceDiagram
  actor Reader
  participant Tile as BotStrip tile
  participant Address as the address bar
  participant Shell as AppShell panes
  participant Door as BotMain door
  Reader->>Tile: press
  rect rgb(255, 245, 200)
  Tile->>Address: /c/<main> — the chat's own address, where this device holds the Main
  end
  Shell-->>Reader: the Chat lane stays, the chat it opened fades under the one landing
  rect rgb(255, 245, 200)
  Door->>Address: /b/<bot> — only where no Main is held
  Shell-->>Reader: the Chat lane stays, the door draws in the item lane
  end
```

### F2: the pressed bot has no Main on this device (changed). Test: the `chat` flow's no-Main leg

```mermaid
sequenceDiagram
  actor Reader
  participant Door as BotMain door
  participant Host as the bot's host
  participant Shell as AppShell panes
  Reader->>Door: /b/<bot>
  rect rgb(255, 245, 200)
  Shell-->>Reader: the Chat lane stands beside the door, the door's own chat-shaped screen drawn
  end
  Door->>Host: ask once for the bot's chat list
  Host-->>Door: no Main
  Door-->>Reader: *Asking this bot's host for a chat.*, then *This bot's host couldn't make a chat.* and Try again
```

## Steps

1. **The claim: a tile press keeps the chat screen it was pressed on.** Adds to the `chat` flow, at
   1280px, a leg that watches every frame of a press: the Chat list keeps its 412px lane and the item
   lane never stands empty — once for a bot whose Main this device holds, once for a bot it does not.
   Goals: G1, G2. After: none. Layers: UI (the flow). Check: `pnpm e2e chat` — the new legs fail on
   the lane at `/b/<bot>` and on the empty item lane.
2. **A bot's tile opens its own chat, and its door stands beside the list.** A tile whose bot has a
   Main this device holds links that chat's own address; a bot with none still links its doorway, which
   now keeps the Chat list in its lane, is the pane's own item, and draws its own chat-shaped screen
   from the moment its bot is read, saying it is asking while the host is asked. Goals: G1, G2. After:
   1. Layers: UI, App shell. Check: `pnpm e2e chat` green; `pnpm lint`, `pnpm typecheck`, `pnpm test`,
   `pnpm build` green.
3. **The record.** ADR 0222 states the decision and ADR 0211 records the amendment. Goals: G1, G2.
   After: 2. Layers: record. Check: `pnpm format --check` (or the docs' own lint) and the ADR's
   cross-links resolving.

## Decisions

- **A tile opens the chat, not the doorway, where this device holds the Main.** Made by the agent,
  because the door's own landing for a known Main is that chat's address — the doorway only costs the
  screen it stands on — and it overturns ADR 0211's "a link to `/b/<bot>`", recorded as ADR 0222.
  The other place the boundary could go was the shell: hold the previous route's element while a
  doorway resolves. Rejected as bigger, because React Router hands the pane one element per address
  and holding the last is a second router on top of this one.
- **The Chat list stands beside a bot's door under the app's one list layout.** Made by the agent,
  because New chat and New room already stand beside it that way: a screen that is not a row of the
  list is still that list's item.
- **The door says it is asking.** Made by the agent (from the user's Q1), because the first visit now
  draws the door before the host has answered, and *This bot's host couldn't make a chat.* would be
  a sentence the screen has not yet earned.

## Risks

- The strip's Main and the door's Main are two reads (`BotStrip`'s `mains` map, `useBotMain`). A host
  that ever published two Mains could land the tile on one and the door on another. Both are the
  bot's own chat, and the strip's own dot already speaks for the one it holds.
- The frame-by-frame claim is measured in a browser, so it is an e2e leg and not a unit test (ADR 0019).

## Not now

- Bot Chat v1's sidebar row leads through the same doorway and blanks the same way. Left alone: that
  layout is frozen and the press is a different screen's.
- `mainChatOf` reads the oldest Main; `useBotRows` may hand the newest. Unifying that is its own fix.
