# The routines screen, round two: a grid of cards, a run read in place, and an agenda of words

## Goals

- **G1** A bot's heading names it and counts its routines, and says nothing else; its fold's chevron
  stands at the row's end.
- **G2** A bot's routines are a grid: one column on a phone and two from 1024px. (The first build gave
  it three and four columns at 1280 and 1536px; the reader asked for two everywhere after seeing them.)
- **G3** A press on a run's bar opens that run's summary inside the card — how it ended, when it ran,
  how long it took and the host's error — and the panel's own corner icon opens the run's transcript.
- **G4** The screen remembers the drawing the reader picked — List or Agenda — on this device.
- **G5** An agenda row is the time in a gutter that ends where the rows begin, then the routine and a
  second line saying whose it is and the state that day is in — its last run's ending, or Scheduled
  ahead — in that state's ink, with how many runs the day holds spoken in the row's name; no dot
  stands beside it.

## Non-goals

- A summary of a bot's whole set on its heading, which round one added and this round removes.
- A sheet over the screen for a run's summary, instead of the panel inside the card.
- Reordering a bot's routines by any rule of their own.
- Remembering the agenda's day, or the pills, across visits.

## Change map

| Layer | Status | Goals | Tested at |
|---|---|---|---|
| The routines screen (`app/src/routes/routines.tsx`) | changed | G1, G4 | `app/scripts/test-routines-page.tsx` |
| The routines domain (`app/src/lib/cron.ts`) | changed (deleted: `routineMark`) | G1 | `app/scripts/test-routines-page.tsx` |
| One bot's routines (`app/src/components/routine-section.tsx`) | changed | G2, G3 | `app/scripts/test-routines-page.tsx` |
| The list heading (`app/src/components/item-list.tsx`) | changed | G1 | `app/scripts/test-routines-page.tsx` |
| The agenda (`app/src/components/routine-agenda.tsx`, `components/ui/tasks-events-timeline.tsx`) | changed | G5 | `app/scripts/test-routines-page.tsx` |
| The device record (`app/src/lib/routine-view.ts`) | new | G4 | `app/scripts/test-routine-view.mjs` |
| The browser flows (`scripts/e2e/routines-list.mjs`, `routine-run.mjs`, `cli.mjs`) | changed | G2, G3 | `pnpm e2e routines-list`, `pnpm e2e routine-run` |
| The docs (`docs/agents/app-layout.md`, `docs/adr/0212-…`, `docs/e2e-flow-audit.md`) | new, changed | G1–G5 | — |

## Flows

### F1: A reader presses a bar and reads the run where it ran (changed). Test: "a run's bar opens its summary in the card…"

```mermaid
sequenceDiagram
  actor Reader
  participant Card as One bot's routines (the card)
  participant Screen as The routines screen
  Reader->>Card: press a run's bar
  rect rgb(255, 245, 200)
  Card-->>Reader: a panel under the bars: state, when, how long, the host's error
  end
  Reader->>Card: press the panel's corner icon
  Card->>Screen: navigate to /routines/run/<run>
  Screen-->>Reader: the run's transcript, read-only
```

### F2: A reader comes back to the screen (changed). Test: "the drawing the reader picked is this device's…"

```mermaid
sequenceDiagram
  actor Reader
  participant Screen as The routines screen
  participant Record as This device's record
  Reader->>Screen: pick Agenda in the view menu
  Screen->>Record: write "agenda"
  Reader->>Screen: open the screen again
  Record-->>Screen: "agenda"
  Screen-->>Reader: the agenda, the day's rows in words
```

## Steps

1. **The drawing is this device's.** Goals: G4. After: none. Layers: the device record, the screen.
   Check: `test-routine-view.mjs` red (no module) then green; the component case mounts twice.
2. **A heading is a name, a count and a chevron at its end.** Goals: G1. After: 1. Layers: the
   screen, the routines domain, the list heading. Check: the fold case, red on a group mark and an
   accessible name carrying it.
3. **A bot's routines are a grid.** Goals: G2. After: 2. Layers: one bot's routines. Check:
   `pnpm e2e routines-list`, red at 1024px (four cards in one column) then green at four widths.
4. **An agenda row is words.** Goals: G5. After: none. Layers: the agenda and its timeline. Check:
   the agenda case, red on a dot and on "No runs yet", green on "Not recorded" and "Scheduled".
5. **A bar opens its run's summary.** Goals: G3. After: 3. Layers: one bot's routines. Check: the
   summary case, red on a bar that navigates (mutation run) then green.

## Decisions

- **The heading's mark is removed rather than reworded.** Made by the user, who asked for the name
  and count alone; it reverses round one's G2, and the sidebar's dot stays the way a reader learns
  something is failing.
- **The chevron goes at the row's end for every group heading, not this screen's alone.** Made by the
  agent: `GroupHeading` is shared with Code's sections and the lists, and one heading shape is simpler
  than a variant of it.
- **The grid's breakpoint is the app's own tablet width, 1024px, and two columns is the most it
  takes.** The request first named three at a laptop and four wider; the reader narrowed it to two
  after seeing the cards at four, so the widths above a tablet lay out the same as a tablet.
- **A run's summary opens inside the card, not in a sheet.** Made by the user, who named the inline
  card; it keeps the bars and their summary together and leaves the list where the reader was.
- **The bar says it is open with `aria-expanded` and a ring, and a second press closes it.** Made by
  the agent: the panel must be reachable and dismissible by everyone, not only by a sighted tap.
- **An agenda row's state is the run's own ending, and "Not recorded" where the host names no run.**
  Made by the agent: a routine's current state is not what a day's row is about.
- **The arena was skipped:** no new public shape, five small steps, no big decision, and no second
  plan would put the boundary elsewhere than this one does.

## Risks

- A reader who relied on a heading's Failing word now finds it only in the sidebar's dot and the
  cards.
- A card grows when its summary opens, and in a grid the row grows with it.
- Four columns at 1536px make each card narrow; the bars are 24 slots in that width and read as a
  texture rather than separate runs.

## Not now

- Naming a bot's failing routine on its heading.
- Expand all / Collapse all.
- A summary line of bots, routines and failures under the pills.
