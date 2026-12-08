# The routines screen's folded bots say how much of each bot is broken, and sit close together

## Goals

- **G1** Folded sections sit close: two folded bot headings stand 8px apart, while an open section
  keeps its air below its last card, so a screen of folded bots reads as a compact list rather than
  a handful of lines spread over an empty page.
- **G2** A heading's mark never overstates: a bot whose every routine that can run is failing says
  **Failing**; a bot with only some failing says **Some failing**; a bot with none failing says
  **Paused** where something is paused, and nothing at all where everything is healthy.
- **G3** The heading's count is the number alone — **4** — since the screen is already routines; a
  screen reader still hears "4 routines".
- **G4** A paused routine says **Paused** once, in its badge: the footer's right-hand slot, which
  otherwise names the next run, stands empty on a paused card.

## Non-goals

- A bot's face in the heading.
- Expand all / Collapse all on the bar.
- Naming the failing routine in a folded heading.
- A summary line of bots, routines and failures under the pills.
- Moving the heading's chevron to the row's trailing edge.

## Change map

| Layer | Status | Goals | Tested at |
|---|---|---|---|
| The routines screen (`app/src/routes/routines.tsx`) | changed | G1, G2, G3 | `app/scripts/test-routines-page.tsx`, `pnpm e2e routines-list` |
| The routines domain (`app/src/lib/cron.ts`) | changed | G2 | `app/scripts/test-routines-page.tsx` |
| One bot's routines (`app/src/components/routine-section.tsx`) | changed | G4 | `app/scripts/test-routines-page.tsx` |
| The browser flows (`app/scripts/e2e/routines-list.mjs` new, `scripts/e2e/cli.mjs`, `docs/e2e-flow-audit.md`) | new, changed | G1 | `pnpm e2e routines-list` |
| The docs (`docs/agents/app-layout.md`) | changed | G2, G3 | — |

## Flows

### F1: A reader folds every bot, and the headings say what is broken (changed). Test: "routines-list"

```mermaid
sequenceDiagram
  actor Reader
  participant Screen as The routines screen
  participant Domain as The routines domain
  participant Host as The bots' hosts
  Reader->>Screen: press every heading
  Screen->>Screen: write the fold record, close the section
  Screen->>Domain: routineMark(bot's jobs)
  rect rgb(255, 245, 200)
  Domain-->>Screen: Failing / Some failing / Paused / nothing
  end
  Screen-->>Reader: one compact heading per bot, 8px apart, the mark naming how much is broken
  Host-->>Screen: (nothing: the fold writes nothing and asks nobody)
```

## Steps

1. **The heading counts a number.** Goals: G3. After: none. Layers: the routines screen. Check:
   `pnpm test`'s `a bot's heading counts the jobs the pill keeps` case, red on "4 routines" and
   green on "4".
2. **The mark names how much is broken.** Goals: G2. After: 1. Layers: the routines domain, the
   routines screen. Check: `a heading's mark names how much of the bot is broken`, red on
   "Failing" over a partly-failing bot and green on "Some failing".
3. **A paused card says Paused once.** Goals: G4. After: none. Layers: one bot's routines. Check:
   `a paused routine's card says Paused once`, red on the footer's second "Paused" and green with
   the footer empty.
4. **Folded sections sit 8px apart.** Goals: G1. After: 2. Layers: the routines screen, the browser
   flows. Check: `pnpm e2e routines-list`, red on a 24px gap and green on the 8px gap at 390 and
   1024px.

## Decisions

- **The mark says Failing only when every routine that can run is failing, Some failing when some
  are, Paused when nothing is failing and something is paused, and nothing when the bot is
  healthy.** Made by the user, who asked for exactly this split, because a bare Failing over a
  partly-failing bot is misleading.
- **A paused routine is not counted among the routines that can run,** so a paused job left with an
  old failure streak cannot make its bot read Failing or Some failing. Made by the agent, because
  the mark answers "what is broken now" and a paused job does not run.
- **The heading's count is the bare number, with the spoken label keeping "4 routines".** Made by
  the user, because the screen is routines already.
- **A paused routine says Paused in its badge alone; the footer names no next run.** Made by the
  user, because the same word twice in one card is noise.
- **Folded sections stand 8px apart (gap-2), and an open section keeps 12px (pb-3) below its last
  card, with the heading's 44px press target unchanged.** Made by the agent: the user asked for less
  air between folded headings, and 8px packs eight of them into one screen without shrinking the
  fold's target.
- **The boundary between pieces runs through the screen and the domain, not through `GroupHeading`.**
  GroupHeading is shared with Code's sections and other lists, whose counts and marks are not
  routines; giving it a routines-specific mark would change three screens to fix one. Made by the
  agent, per KISS and YAGNI.
- **The arena was skipped:** nothing here is a new layer or a public shape, the plan is four small
  steps, grilling put no big decision to the user, and no second plan would place the boundary
  differently. Made by the agent.

## Risks

- A reader who has read "Failing" for months now sees "Some failing" on the same bot; the change in
  wording is the point, but it is a change.
- The count loses its noun for sighted readers, so "4" beside a bot name relies on the screen's
  title for context; the spoken name keeps the words.
- Tightening the gap is this screen's alone; Code's sections and other lists keep their spacing, so
  the app's vertical rhythm is no longer one number everywhere.

## Not now

- A bot's face in the heading, from the review's suggestions.
- Expand all / Collapse all in the bar's menu.
- A folded failing bot naming its failing routine.
- A summary line under the pills.
