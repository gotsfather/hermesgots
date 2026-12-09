# The Chat list's `…` swaps its bot grid for an Agents list, and the grid stands two rows deep

## Goals

- **G1** The Chat list's `…` offers one more row, a toggle. Off, the list draws exactly what it draws
  today. On, it draws an **Agents** section where the grid of bot tiles stood.
- **G2** The Agents section lists every bot the pressed pill keeps, one row each — the bot's face, its
  name, what its **Main** last said and when — ordered by that Main's tail, newest first; a Main nothing
  has been said in, and a bot this device holds no Main for, stand where an agent with no message stands
  and say *No messages yet*.
- **G3** The grid of bot tiles stands **two rows** deep, four tiles to a row on a phone, six from the
  tablet step, and four again once the split view takes the list's lane (1280px, or 1024px with the
  sidebar collapsed); more bots than two rows hold page sideways, a page being the next two rows.

## Non-goals

- Subagents (delegations) as the section's agents: the reader picked bots (Q1).
- Any change to the order the tiles stand in (A–Z by this device's label, ADR 0149) or to the Threads
  rows under them.

## Change map

| Layer | Status | Goals | Tested at |
|---|---|---|---|
| Rule — `src/lib/chat-list.ts` (`agentsOf`) | new | G2 | `scripts/test-chat-list.mjs` |
| Device record — `src/lib/chats-agents.ts` | new | G1 | `scripts/test-chats.tsx` |
| UI — `src/components/chat/agents-section.tsx` | new | G2 | `scripts/test-chats.tsx` |
| UI — `src/routes/chats.tsx` (the `…`'s row and what stands above the rows) | changed | G1, G2 | `scripts/test-chats.tsx` |
| UI — `src/components/bot-strip.tsx` | changed | G3 | e2e `chat` |
| Record — `docs/adr/0233-*.md`, `docs/agents/app-layout.md` | new, changed | G1–G3 | — |

## Flows

### F1: a reader turns the Chat list's `…` toggle on (changed). Test: "the `…` swaps the grid for agents"

```mermaid
sequenceDiagram
  actor Reader
  participant Menu as BarMenu row
  participant Record as chats-agents record
  participant List as Chat list body
  Reader->>Menu: press "Agents List"
  rect rgb(255, 245, 200)
  Menu->>Record: write on (this device only)
  Record-->>List: re-draw
  end
  List-->>Reader: the Agents section stands where the tile grid stood, newest answer first
```

The grid's two rows cross no layer: a layout change in one component.

## Steps

1. **The rule: a bot's newest answer, ordered.** `agentsOf(bots, rows)` answers one entry a bot — the bot,
   the newest reply among its chats this list read, and that reply's words — newest first, a bot with no
   reply last in the order it was handed. No new read: it is the tails the list already holds. Goals: G2.
   After: none. Layers: rule. Check: `pnpm test` — the new cases in `scripts/test-chat-list.mjs` fail on
   the missing export before the rule lands, and pass after.
2. **The toggle and the section.** The `…` gains its row (`Agents List` / `Agents Grid`, remembered on
   this device, off until pressed, and standing under a rule below *Link a bot*); with it on, the Agents
   section draws in the place the grid stood, each
   row a bot's face over its name with its last answer and when, linking where its tile links. Goals: G1,
   G2. After: 1. Layers: device record, UI, screen. Check: `pnpm test` — the new cases in
   `scripts/test-chats.tsx` fail before the row exists, and pass after.
3. **The grid's two rows and its widths.** The strip pages two rows at a time, four tiles a row on a
   phone, six from the tablet step, four from 1024px, a swipe landing on whole pages. Goals: G3. After:
   2. Layers: UI. Check: `pnpm e2e chat` — the strip legs (whole tiles a page, none cut) fail at three a
   page before, and measure four and six after.
4. **The record.** ADR 0233 states the decision; `docs/agents/app-layout.md` names the new files and the
   changed rows. Goals: G1–G3. After: 3. Layers: record. Check: the ADR's cross-links resolve and
   `pnpm test`'s install-instruction sweep stays green.

## Decisions

- **The section lists bots, not subagents.** Made by the user (Q1), because they asked for "all the
  agents listed by the order of recent bot chat response".
- **The section stands in place of the tile grid, not beside it.** Made by the user (Q2).
- **Two wrapping rows a page, paging sideways.** Made by the user (Q3's follow-up message), because a
  grid taller than the list's front page would push the threads down. The row is four tiles on a phone,
  six from the tablet step, and four once the split view takes the lane — the user's later correction,
  after 4 / 6 / 4 drew fewer faces on a 1024px screen than on an 820px one.
- **The rule reads each bot's Main, not its threads.** Made by the user after the first build, because
  "agents are to be sorted by main's tail and not threads tail" — so the list now reads the Mains' tails
  too (`mainRows`), one tail a bot, in the walk it already makes.
- **The toggle is this device's record, not a synced setting.** Made by the agent, because it is a
  drawing of this screen, as the routines screen's view is; the account's appearance record carries no
  such switch.
- **One pure rule in `chat-list.ts` rather than a module of its own.** Made by the agent: the other place
  the boundary could go is a per-bot "latest response" read, one query a bot, which is a second read over
  data the list has already paid for. Keeping it in the list's rule module is one import and no new read.

## Risks

- With more bots than two rows hold, a reader who never swipes sees only the first page — the same
  bargain the strip makes today.
- The Agents section shows only what this device holds; a bot whose Main has not synced says *No
  messages yet* until it does.

## Not now

- An answer's own words read from the bot's own message rather than the row's line (a row the reader has
  just written in says their words), from this plan's rule.
