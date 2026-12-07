# A thought caps at a height and opens on a tap, and a running call is said by its row

## Goals

- **G1** A thought in a work row's list stands no taller than one height; the words past it are hidden.
- **G2** A thought holding more words than that shows a shadow at its bottom edge, and nothing else: no
  text, no button, no count of what is hidden.
- **G3** Tapping a capped thought opens all of it; tapping it again closes it back to the height.
- **G4** A thought that fits under the height shows no shadow and is not a tap target at all.
- **G5** While a call of a reply runs, nothing under the reply and nothing in the bar over it says the
  call in words with a spinner. The work row's own words, pulsing, are what says it (ADR 0092).
- **G6** A reply that is thinking or writing still words the bar as it does today, so the bar goes on
  saying what the thread is doing where no row of it can.

## Non-goals

- Cutting the reply's own answer, or a call's result, at a height.
- Counting the hidden words, or naming them in a control ("more", "Read it all").
- Animating the thought open and closed.
- Removing the spinner from the status line where the line is the only thing saying a turn works.

## Change map

| Layer | Status | Goals | Tested at |
|---|---|---|---|
| The thought's own row (`components/chat/thought-item.tsx`) | changed | G1–G4 | the browser flow `e2e/thinking-line.mjs`: a DOM without layout cannot measure a cap (ADR 0019) |
| The thread's line (`lib/bar-line.ts`) | changed | G5–G6 | `scripts/test-bar-line.mjs`, over the pure rule |

## Flows

No flow crosses layers: the thought's cap is one component's geometry, and the line is a pure rule over
a reply's stored facts that the bar and the thread's foot both read.

## Steps

1. **The line never words a running call.** Goals: G5, G6. After: none. Layers: the thread's line. Check:
   `node --experimental-strip-types --test scripts/test-bar-line.mjs`, the new case red then green.
2. **A thought caps and opens on a tap.** Goals: G1–G4. After: none. Layers: the thought's own row.
   Check: `pnpm e2e thinking-line` — the new legs assert the capped height, the shadow over a long
   thought and none over a short one, and a tap that opens it past the cap and closes it back.

## Decisions

- **The cap is 176px.** Made by the agent: seven lines of the thought's own type, which is enough of a
  stretch to judge whether to read on and still leaves the calls under it in view inside a phone's
  sheet.
- **The shadow is the sheet's own colour fading over the words, not a drop shadow.** Made by the agent:
  `DESIGN.md` keeps shadows for what floats over the page, and this is the page closing over text that
  is still there.
- **The whole thought is the target, and it is not a `<button>`.** Made by the agent: the user asked for
  no text and no button anywhere, and a thought's markdown may hold links a button would swallow; the
  row takes `role="button"`, a tab stop and `aria-expanded` only while it holds hidden words.
- **A running call is said by its row alone, so the bar falls to the bot's presence while one runs.**
  Made by the agent: the status line's words are the app's own states, and a call already has a row of
  its own that pulses; repeating it in a spinner and a sentence puts two live marks on one reply.
- **The boundary could have gone the other way** — the cap drawn by the list that holds the thoughts
  (`tool-group.tsx`) instead of by the thought — and the thought is simpler: it is the thing that is
  tall, it has one caller, and a thought drawn anywhere else gets the same shape without the list
  knowing.

## Risks

- While a call runs, a chat's bar reads the bot's presence rather than the call's words. The reply's row
  under it is the live thing, and the flow that reads the bar is what will say so.
- A long thought costs one layout measure when its words change, and one `ResizeObserver`
  while its sheet is open.
- A thought still streaming while its sheet is open can grow past the cap under the reader; the shadow
  appears when it does, and a thought the reader opened stays open.

## Not now

- The same cap on a subagent's own transcript or a routine run's reply, which draw the same rows but are
  not this request.
- A remembered open/closed state per thought across reloads.
