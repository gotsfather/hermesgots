# A bot's profile: one margin, dated threads, the routine card, tiles that stand

## Goals

- **G1** Every tab body in a bot's profile keeps the same margin from the top and the sides — no tab
  starts flush under the tab bar, and no tab's rows run to the screen's edge.
- **G2** The Threads tab groups its rows under Today, Yesterday, This Week, This Month, the month's
  name for an earlier month of this year, and the year for anything older.
- **G3** The Threads tab leaves out the threads the reader archived.
- **G4** The Profile tab always draws the bot's three file tiles — Soul, User, Memory — even when the
  host can't answer for them; a press on a tile while the host can't answer says so in a toast
  instead of opening a screen.
- **G5** The Upcoming tab draws each routine as the card the Routines screen draws, sorted A to Z,
  grouped into Daily, Weekly, Monthly and Custom schedules.

## Non-goals

- A search, a filter or a sort control on the Threads tab.
- Changing the Routines screen's own groups, pills or view.
- Editing a file from its tile when the host can't be read.

## Change map

| Layer | Status | Goals | Tested at |
|---|---|---|---|
| The tab body (`components/bot-profile.tsx`) | changed | G1–G5 | `scripts/test-bot-profile.tsx`, `scripts/test-bot-profile-files.tsx` |
| The threads rule (`lib/thread-groups.ts`) | new | G2, G3 | `scripts/test-thread-groups.mjs`, over the pure rule |
| The profile's file read (`lib/profile-files.ts`) | changed | G4 | `scripts/test-bot-profile-files.tsx`, a host that refuses the read |
| The routine card (`components/routine-card.tsx`) | new | G5 | `scripts/test-routines-page.tsx`, the card drawn by the routines screen |
| The routines section (`components/routine-section.tsx`) | changed | G5 | `scripts/test-routines-page.tsx` |
| The routine grouping rule (`lib/routine-groups.ts`) | new | G5 | `scripts/test-routine-groups.mjs`, over the pure rule |

## Flows

No flow crosses layers: the two new rules fold rows and jobs into groups, the file read answers what
the host said and whether it answered at all, and the profile draws what they answer. Nothing new
reaches a host route.

## Steps

1. **Preparatory refactor: the routine card stands on its own.** Prepares: 4. After: none. Layers: the
   routine card, the routines section. Check: `pnpm test:component` over `scripts/test-routines-page.tsx`,
   green before and after.
2. **Threads fold into their days' groups, and archived ones stay out.** Goals: G2, G3. After: none.
   Layers: the threads rule, the tab body. Check: `node --test scripts/test-thread-groups.mjs` red then
   green, then `pnpm test:component` over `scripts/test-bot-profile.tsx`.
3. **A file tile stands whether or not the host answers.** Goals: G4. After: none. Layers: the profile's
   file read, the tab body. Check: `pnpm test:component` over `scripts/test-bot-profile-files.tsx`, the
   refused host's case red then green.
4. **Upcoming draws the routine card, grouped by its schedule.** Goals: G5. After: 1. Layers: the routine
   grouping rule, the tab body. Check: `node --test scripts/test-routine-groups.mjs` red then green, then
   `pnpm test:component` over `scripts/test-bot-profile.tsx`.
5. **Every tab shares one margin.** Goals: G1. After: 2, 3, 4. Layers: the tab body. Check: the
   `bot-settings` browser flow at 390px and 1024px, and the verify-gots captures of each tab, looked
   at — a margin is geometry, so no DOM without layout can measure it (ADR 0019).

## Decisions

- **One shared tab inset: the page's 16px gutter on the sides and 16px above.** Made by the agent,
  because the header already draws on that gutter (ADR 0166) and the only other place the boundary
  could go is a per-tab margin, which is the inconsistency the request asks to remove.
- **A thread's group is read off the clock the tab orders by (`latest`).** Made by the agent, because a
  group that read a different clock would put a row above rows that are newer than it.
- **Daily is a day or less, Weekly a whole week, Monthly a month, and everything else Custom.** Made by
  the agent, because those are the schedule shapes Hermes stores (`interval`, `cron`, `once`) and an
  interval like every 36 hours has no honest name among the first three.
- **The routine card moves to `components/` with its options menu whole.** Made by the agent, because
  the request asks for the routines screen's card and a card that lost its menu would be a fourth
  kind of card.
- **The one margin is checked in a browser, not a component test.** Made by the agent, per ADR 0019:
  a margin is geometry no DOM without layout can measure, so the `bot-settings` flow and the captured
  screens are its proof.

## Risks

- The Threads tab draws the same rows under headings now, so a chat that is archived disappears from
  this tab; the Archived pill on the bot's chat list remains its way back.

## Not now

- A search field over the profile's threads.
- Grouping the routines screen's cards by schedule, from this request.
