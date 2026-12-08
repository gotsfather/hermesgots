# The sidebar's Waiting for input row stands on its row's centre, wearing the row mark

## Goals

- **G1** In the sidebar's Waiting for input list, a row's icon is centred on the row — the same
  mark a Code list row wears (a 40px disc in the row's tone with what the row is doing in it) —
  and carries none of a Code row's extras: no pin, no last-activity time, no bot's face.

## Non-goals

- The icon rail's collapsed waiting row: a 44px rail row draws a bare 20px glyph like every other
  rail row, and keeps doing so.
- Every other sidebar row: a bot's row keeps its 36px face and the feature rows their glyphs.
- The second line's words (the host's reason, and the project it belongs to).

## Change map

| Layer | Status | Goals | Tested at |
|---|---|---|---|
| UI — `components/item-list.tsx`'s row mark | changed | G1 | `scripts/test-sidebar-waiting.tsx` |
| UI — the sidebar's `Waiting` section (`components/conversation-list.tsx`) | changed | G1 | `scripts/test-sidebar-waiting.tsx` |

No flow crosses layers: the sidebar draws rows from a poll it already reads, and nothing outside the
DOM changes.

## Steps

1. **Preparatory refactor: a row's mark becomes a component of its own.** `ItemRow`'s leading block —
   the 40px disc, the bot's face on its corner, the unread dot — moves into an exported `RowMark`,
   which `ItemRow` then draws unchanged. Prepares: 2. After: none. Layers: UI. Check: `pnpm
   test:component` passes before and after, the Code, chat and routine rows reading the same marks.
2. **The waiting row wears the row mark, and it stands on the row's centre.** The row draws
   `RowMark` with the warning tone and its reason's glyph, and drops the `self-start` that held the
   glyph against the row's padding top. Goals: G1. After: 1. Layers: UI. Check: the new component
   test in `scripts/test-sidebar-waiting.tsx` — red before, green after — and the browser
   measurement of the mark's centre against the row's: 10px high before, 0px after.
3. **The centre is held by a script anyone can run.** `scripts/regression-waiting-row.mjs` seeds one
   waiting session against the mock, measures the row's box and its mark's, and fails when the mark is
   the wrong size or off the centre. Goals: G1. After: 2. Layers: UI. Check:
   `node scripts/regression-waiting-row.mjs` — red on step 2's parent (the row draws no mark), green
   after, and it needs the app and the mock up, as every `regression-*.mjs` does.

## Decisions

- **The mark is shared; `ItemRow` itself is not.** Made by the agent, because `ItemRow` carries a
  screen row's geometry — a negative margin wider than the list, a 64px minimum, a 16px title — that
  the sidebar must not inherit: ADR 0153 fixes the sidebar's two-line rows at 56px with its own
  padding, and surrounding the shared row with overrides would be more code than sharing the disc.
  The boundary between the two choices sits at the mark.
- **The mark wears the warning tone, not a bare glyph.** Made by the agent, because a Code row for
  the same session already draws `warning` when its claim waits (`rowTone`), so the same session
  looked like two different things depending on the screen.
- **No bot's face on the corner, and no time.** Made by the user, in the request: the row's extras
  are what they asked the row not to have.

## Risks

- The sidebar's rows are 56px and the disc's column is 40px, so the row keeps its height; a
  component test could not see the centring, so the browser measurement is the evidence, and the
  component test only pins that the row draws the shared mark.
- Nothing else reads the mark's DOM beyond `[data-slot="row-mark"]`, which the wait row now wears and
  the e2e flows already select.

## Not now

- A geometry assertion inside the e2e sweep: the two flows that draw this row (`approval`,
  `afk-stalled`) fail on this branch's base for reasons of their own, so an assertion added to either
  could not be run here. Step 3's script holds the same fact outside the sweep until they are green.
- Giving the rail's waiting row a disc, from this hunt: the rail's rows are glyphs by design.
