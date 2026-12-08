# A work row that holds only a thought reads it whole in its sheet

## Goals

- **G1** A work row whose only content is a thought opens a sheet in which that thought reads whole: no
  height cap, no shadow, and no tap that opens or closes it.
- **G2** A row that also holds calls keeps today's behaviour for every thought in its list: capped at
  `THOUGHT_CAP`, the shadow over the rest, and a tap that opens and closes it (ADR 0217).
- **G3** Appearance's **Show thoughts** still governs all of it: off, no row of thinking is drawn and
  the status line says the turn is thinking, as now (ADR 0206).

## Non-goals

- Drawing a thought in the thread itself: the row and its sheet stay, and the tap that opens them stays.
- Changing where a thought reads, or which row takes it (ADR 0202, ADR 0205 stand).
- Any change to a thought inside a row that also holds calls (the user's answer to Q2).

## Change map

| Layer | Status | Goals | Tested at |
|---|---|---|---|
| The work row's sheet (`components/chat/tool-group.tsx`) | changed | G1, G2 | `scripts/test-thinking-line.tsx`: the sheet opened on a row with no call, and on one with a call |
| A thought's own drawing (`components/chat/thought-item.tsx`) | changed | G1 | the same file: the thought's box, its cap, its target |
| Appearance's switch (`lib/show-thoughts.ts`) | affected | G3 | `scripts/test-tool-row-words.tsx`, which already pins the switch off |
| The browser flow (`scripts/e2e/thinking-line.mjs`) | changed | G1, G2 | `pnpm e2e thinking-line`: the whole read measured, and the cap on a row that holds calls |

## Flows

No flow crosses layers: one component's box, chosen by the row that holds it.

## Steps

1. **A sheet that holds no call reads its thought whole.** Goals: G1–G3. After: none. Layers: the work
   row's sheet, a thought's own drawing, Appearance's switch. Check:
   `node --import ./scripts/component-hooks.mjs --test scripts/test-thinking-line.tsx scripts/test-tool-row-words.tsx`
   — the new cases red then green: opened with no call, the thought's box carries no cap and is no
   target; opened with a call, both stay; the switch's own cases stay green.
2. **The browser flow reads both shapes.** Goals: G1, G2. After: 1. Layers: the browser flow. Check:
   `pnpm e2e thinking-line` — the at-length turn's sheet reads whole, and the between-calls turn's long
   thought stands at the cap, opens on a tap and closes back. Not run here: this sandbox has no
   Playwright, so the flow is written to the same helpers and fixtures as the legs around it and is
   proven by the CI browser pass.

## Decisions

- **The rule keys on the row holding no call, not on the sheet holding one thought.** Made by the agent:
  it is the same fact the row's own line already reads to say "Thought it through", and a row with no
  call can hold more than one stretch, which must not cap.
- **The thought keeps its brain mark, its rail and the sheet's heading.** Made by the agent: only the
  box's height and its target change, so the sheet reads as it did.
- **A whole thought measures nothing and observes nothing.** Made by the agent: nothing is clipped, so
  the sign that more words are there has nothing to say, and a sheet of only thinking costs no layout
  read.
- **The row's line keeps the span.** Made by the agent: unchanged (ADR 0206 keeps the span where a row
  has nothing else to say).
- **The boundary could have gone in `MessageItem`** — a flag on each run saying it reads whole, set while
  the reply's parts are built. The row's own component is simpler: it already knows whether it holds a
  call (`tools.length`), so no fact about the row travels through a pure rule and its tests.
- **The flow's cap proof moved to a turn whose row holds calls.** Made by the agent after the review:
  the "think at length" turn runs no call, so its sheet is the changed case now; the mock already serves
  a "think long between calls" turn whose long stretch sits between two calls, and the cap, the shadow
  and the tap are read there. The at-length leg now proves the whole read instead.
- **The arena was skipped.** Made by the agent: no new layer, one step, no big decision open, and the
  boundary is named above.
- **The plan's own gate went unanswered for an hour** (the confirmation question timed out), and the
  agent built it anyway because the request itself was the user's instruction. Made by the agent.

## Risks

- A very long working-out now fills its sheet from edge to edge; the reader scrolls it. That is the point
  of the change and its cost.
- A row that holds no call buys no cap even where a reader might have wanted one, since nothing in the
  sheet competes for the space.

## Not now

- Drawing the thought in the thread instead of in the sheet, from the first answer to Q1.
- Extending the whole form to thoughts in rows that hold calls, refused in Q2.
