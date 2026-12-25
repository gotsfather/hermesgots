# Factory, from issue to merged

Factory works through issues by itself: it takes one, builds it in a session, opens a pull request, looks after it until it is ready, and shows you what it costs and where it fails. You see every item on one line from Ready to Merged, and only what needs you stands above it. It is designed in six phases, and each phase's moments show the screen as it is once that phase is built.

- **Screen:** `FactoryScreen` in `src/components/factory-screen.tsx`, with its pages in `factory-pages.tsx`, its pieces in `factory-parts.tsx` and its sample data in `factory-data.ts`
- **Stories:** `Redesign/Screens/Factory/1 Switch it on` to `6 Improve itself`, in `src/components/redesign-screen-factory-*.stories.tsx`

The rules every screen shares are in [DESIGN.md](../../DESIGN.md). This file holds what is
particular to this screen.

## What it changes

- **New:** Factory, a place in the sidebar after Code. It never stands under the composer. Its place is
  drawn in its stories only; the live app's Places don't know it yet (`FACTORY_PLACE` in
  `src/components/places.ts`).
- **Redone:** the four lanes of a project's board ([projects.md](projects.md)). A project shows the same
  line as Factory, with its own items. A lane says who has the work; a stop also says how far it got.
- **Kept:** the Projects gallery, [Code](code.md) sessions, the [Previewer](previewer.md) and
  [Routines](routines.md). An item opens its session in Code.

The plugin already has the engine for phase 1 (`plugin/afk.py`): it takes issues labelled
`ready-for-agent` every 3 minutes and opens draft pull requests.

## Moments

Each moment is one Screens story. A line reads: the story's name in bold, the screen's
`start`, the moment's tag, then the device it was drawn on. The note under it is what the moment
shows, and for Needs plugin work, what the plugin has to grow first.
`scripts/test-redesign-screens.tsx` reads this list, so a story named, tagged or started
unlike its line here fails the tests.

### Phase 1: switch it on

- **Switched off** · `off` · New in the app · phone
  What it does as three stops on one line, and one button. The plugin already does all of it; the app has had no switch.
- **Switched off** · `off` · New in the app · desktop
  The same moment on a desktop.
- **Pick projects and limits** · `setup` · New in the app · phone
  A switch per project with how many issues it takes at once (1 to 5), how many in all (1 to 10), and the share of weekly usage where it stops (50 to 100%). These are the plugin’s own limits, at `/afk` and `/projects/{id}/afk`.
- **Pick projects and limits** · `setup` · New in the app · desktop
  The same moment on a desktop.
- **The line** · `line` · New in the app · phone
  What needs you on top, then every item from Ready to Merged. A phone and a tablet run the line down the page; a desktop lays it across. Read from each project’s tasks and pull requests, as the board is today.
- **The line** · `line` · New in the app · tablet
  The same moment on a tablet.
- **The line** · `line` · New in the app · desktop
  The same moment on a desktop.
- **One item** · `item` · Needs plugin work · phone
  Its own line, what it is doing, what happened so far, and its cost. The plugin has to keep one record that ties an issue to its session, pull request and cost.
- **One item** · `item` · Needs plugin work · desktop
  The same moment on a desktop.
- **It has a question** · `stalled` · New in the app · phone
  The session’s own question, answered here. The plugin already says which claimed issue is stalled and why.
- **It has a question** · `stalled` · New in the app · desktop
  The same moment on a desktop.
- **Nothing waiting** · `quiet` · New in the app · phone
  No issue carries the label. The line stays, with what it merged.
- **Nothing waiting** · `quiet` · New in the app · desktop
  The same moment on a desktop.
- **GitHub refused** · `blocked` · New in the app · phone
  The plugin keeps the reason a pass stopped; this shows it with the one way out. The rail breaks into dashes: nothing new starts.
- **GitHub refused** · `blocked` · New in the app · desktop
  The same moment on a desktop.
- **Paused** · `paused` · Needs plugin work · phone
  Running work finishes and nothing new starts. Today each project is switched off on its own; one pause for all needs a route.
- **Paused** · `paused` · Needs plugin work · desktop
  The same moment on a desktop.
- **Usage limit reached** · `limit` · New in the app · phone
  The plugin already holds new work at your usage limit. Raise it for this week or wait.
- **Usage limit reached** · `limit` · New in the app · desktop
  The same moment on a desktop.
- **While it reads** · `loading` · New in the app · phone
  The shared skeleton, with the place’s title already there.
- **In a project** · `project` · New in the app · phone
  The same line with one project’s items. It takes the place of the project board’s four lanes.
- **In a project** · `project` · New in the app · tablet
  The same moment on a tablet.
- **In a project** · `project` · New in the app · desktop
  The same moment on a desktop.

### Phase 2: carry it to green

- **Looking after pull requests** · `care-line` · Needs plugin work · phone
  A new stop, Checks, between Building and Your review. The plugin has to watch a claimed pull request after it opens.
- **Looking after pull requests** · `care-line` · Needs plugin work · tablet
  The same moment on a tablet.
- **Looking after pull requests** · `care-line` · Needs plugin work · desktop
  The same moment on a desktop.
- **Fixing a failed check** · `care` · Needs plugin work · phone
  The failed test in its own words, and which of two tries this is. The plugin has to send a failed check back into the session.
- **Fixing a failed check** · `care` · Needs plugin work · desktop
  The same moment on a desktop.
- **Answering review comments** · `comments` · Needs plugin work · phone
  Each comment is fixed, answered, or left for you. Nothing in the plugin reads review comments today.
- **Answering review comments** · `comments` · Needs plugin work · desktop
  The same moment on a desktop.
- **Stuck after two tries** · `stuck` · Needs plugin work · phone
  It stops and asks. Give a hint, let it try once more, or take over. The plugin has to count tries and stop at two.
- **Stuck after two tries** · `stuck` · Needs plugin work · desktop
  The same moment on a desktop.
- **Live** · `events` · Needs plugin work · phone
  GitHub tells the host when something changes, and a slow look every 30 minutes catches what was missed. Hermes can receive webhooks; the plugin has to be woken by them.
- **Live** · `events` · Needs plugin work · desktop
  The same moment on a desktop.
- **How it hears** · `events-setup` · Needs plugin work · phone
  A tunnel, a public address, or keep looking every 3 minutes as today. The last needs no plugin work.
- **How it hears** · `events-setup` · Needs plugin work · desktop
  The same moment on a desktop.
- **Webhook stopped** · `events-down` · Needs plugin work · phone
  It falls back to looking every 3 minutes and says so. Nothing is lost.
- **Webhook stopped** · `events-down` · Needs plugin work · desktop
  The same moment on a desktop.

### Phase 3: scorecard

- **How well it works** · `score` · Needs plugin work · phone
  Finished, cost per merge, your touches and what was undone; then merges a week, where it gets stuck, each project and the budget. The plugin has to keep each item’s outcome.
- **How well it works** · `score` · Needs plugin work · tablet
  The same moment on a tablet.
- **How well it works** · `score` · Needs plugin work · desktop
  The same moment on a desktop.
- **Too early to say** · `score-early` · Needs plugin work · phone
  Under ten finished items it shows counts and no trend.
- **Too early to say** · `score-early` · Needs plugin work · desktop
  The same moment on a desktop.
- **Where it gets stuck** · `score-lacks` · Needs plugin work · phone
  One reason, its items, what they cost, and a way to fix the cause.
- **Where it gets stuck** · `score-lacks` · Needs plugin work · desktop
  The same moment on a desktop.
- **Budget used** · `score-budget` · Needs plugin work · phone
  Running work finishes and new work waits. A budget in money is new; the plugin limits only usage today. On a subscription the cost is an estimate.
- **Budget used** · `score-budget` · Needs plugin work · desktop
  The same moment on a desktop.

### Phase 4: merge rules

- **Who merges** · `rules` · Needs plugin work · phone
  You merge, you say OK, or low-risk work merges itself. The last stays locked until its practice calls match yours 19 times in 20. What is always yours can be changed here, and the checks and second review can’t.
- **Who merges** · `rules` · Needs plugin work · desktop
  The same moment on a desktop.
- **Practice calls** · `shadow` · Needs plugin work · phone
  For each pull request it writes down what it would do, then you decide. This is how it earns the right to merge.
- **Practice calls** · `shadow` · Needs plugin work · desktop
  The same moment on a desktop.
- **Ready, with proof** · `ready` · Needs plugin work · phone
  What the merge rests on: checks, screenshots, a second bot’s review, and no protected files. The plugin can merge and refuses a draft or a failed check; the second review and the screenshots are new.
- **Ready, with proof** · `ready` · Needs plugin work · tablet
  The same moment on a tablet.
- **Ready, with proof** · `ready` · Needs plugin work · desktop
  The same moment on a desktop.
- **Merged by itself** · `merged-itself` · Needs plugin work · phone
  Every rule it met, that main still passes, and one press to undo it.
- **Merged by itself** · `merged-itself` · Needs plugin work · desktop
  The same moment on a desktop.
- **Held by a rule** · `held` · Needs plugin work · phone
  Everything passed, but it changes something you keep for yourself.
- **Held by a rule** · `held` · Needs plugin work · desktop
  The same moment on a desktop.
- **Undone** · `reverted` · Needs plugin work · phone
  It broke main, undid itself, reopened the issue and switched off merging by itself for that project.
- **Undone** · `reverted` · Needs plugin work · desktop
  The same moment on a desktop.

### Phase 5: more sources

- **Work from everywhere** · `sources-line` · Needs plugin work · phone
  Jira and Linear items on the same line, each with its source’s mark, and the inbox above it.
- **Work from everywhere** · `sources-line` · Needs plugin work · tablet
  The same moment on a tablet.
- **Work from everywhere** · `sources-line` · Needs plugin work · desktop
  The same moment on a desktop.
- **Inbox** · `triage` · Needs plugin work · phone
  New items with what it suggests: start, split, ask, close a copy, or read first. Nothing starts until you press.
- **Inbox** · `triage` · Needs plugin work · desktop
  The same moment on a desktop.
- **From outside your team** · `stranger` · Needs plugin work · phone
  The text as it was written, held until you’ve read it. Pressing Start starts that text: if they edit it, it waits again. Today the plugin reads the issue when it starts, not when you labelled it.
- **From outside your team** · `stranger` · Needs plugin work · desktop
  The same moment on a desktop.
- **Sources** · `sources` · Needs plugin work · phone
  GitHub, Jira and Linear, and whether issues from outside your team are held.
- **Sources** · `sources` · Needs plugin work · desktop
  The same moment on a desktop.
- **Connect Jira** · `source-connect` · Needs plugin work · phone
  Which project and column to take work from, and how Jira is kept in step.
- **Connect Jira** · `source-connect` · Needs plugin work · desktop
  The same moment on a desktop.
- **A source signed out** · `source-broken` · Needs plugin work · phone
  What keeps going, what stops, and one way back.
- **A source signed out** · `source-broken` · Needs plugin work · desktop
  The same moment on a desktop.

### Phase 6: improve itself

- **Ideas** · `improve` · Needs plugin work · phone
  One change at a time, from what got stuck most. It never changes its own rules without you.
- **Ideas** · `improve` · Needs plugin work · tablet
  The same moment on a tablet.
- **Ideas** · `improve` · Needs plugin work · desktop
  The same moment on a desktop.
- **One idea** · `proposal` · Needs plugin work · phone
  The exact lines it would change, the items behind it, and a pull request you merge.
- **One idea** · `proposal` · Needs plugin work · desktop
  The same moment on a desktop.
- **What it tried** · `improve-tried` · Needs plugin work · phone
  Before and after for each change. One that made things worse is undone.
- **What it tried** · `improve-tried` · Needs plugin work · desktop
  The same moment on a desktop.
- **Nothing to change** · `improve-empty` · Needs plugin work · phone
  It says so instead of inventing an idea.
- **Nothing to change** · `improve-empty` · Needs plugin work · desktop
  The same moment on a desktop.

## Layout

- **The line:** 44 px stops on a 3 px rail. A desktop lays them across in equal columns. A phone and a
  tablet run the rail down the page with 40 px stops, and a tablet sets two cards beside each other.
  Nothing scrolls sideways.
- **A stop's colour:** blue where the items wait for you, green where work is going on, purple for
  merged, grey for the rest. The count is inside it, so colour is never the only sign.
- **Stopped:** the rail turns to dashes when nothing new can start.
- **One item:** its verdict is the largest thing on its page, on its own tint, with at most three moves.
- **Charts:** one colour each, with the number beside every bar.

## Rules

- It never merges until you allow it, and then only low-risk work.
- It tries a repair twice, then asks.
- It makes one change to itself at a time, as a pull request, and measures it.
- Text from outside your team starts nothing until you have read it.
