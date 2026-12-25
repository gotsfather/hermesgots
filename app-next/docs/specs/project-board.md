# A project’s board

Every project is a board: lanes of tasks, who has each one, and what state it is in. You tell the project’s chat what you need and it makes the tasks; GitHub, Linear and Jira add theirs. Lanes check their cards and move them on. Health says how good the bots’ work is, with a grade. There is no separate place for any of this in the sidebar.

- **Screen:** `ProjectBoardScreen` in `src/components/project-board-screen.tsx`, with its lanes and cards in `project-board-parts.tsx`, its chat in `project-board-chat.tsx`, a task in `project-board-task.tsx`, its sheets in `project-board-sheets.tsx`, Health in `project-board-health.tsx` and its sample data in `project-board-data.ts`
- **Stories:** `Redesign/Screens/Project board/0 Where the chat sits` to `6 Checkup`, in `src/components/redesign-screen-project-board-*.stories.tsx`

The rules every screen shares are in [DESIGN.md](../../DESIGN.md). This file holds what is
particular to this screen.

## What it changes

- **Replaces** a project’s page in [projects.md](projects.md): its four lanes by owner (Needs you, Working,
  To do, Done) become five by state. What needs you is marked on the card, wherever it stands, because a
  lane of its own hides how far the work got.
- **Kept:** the project’s goal, repositories, files, usage, pin and archive, under its options.
- **Groups 1 to 6** are the order to build it in. Group 0 is one choice, drawn four ways.

The plugin already has an engine for the first step (`plugin/afk.py`): it takes issues labelled
`ready-for-agent` every 3 minutes and opens draft pull requests.

## Moments

Each moment is one Screens story. A line reads: the story's name in bold, the screen's
`start`, the moment's tag, then the device it was drawn on. The note under it is what the moment
shows, and for Needs plugin work, what the plugin has to grow first.
`scripts/test-redesign-screens.tsx` reads this list, so a story named, tagged or started
unlike its line here fails the tests.

### 0 Where the chat sits

- **Chat at the foot** · `foot` · Needs plugin work · phone
  The one I’d build. The board keeps the whole width and the chat unfolds from the box over it, the same on every device. What you ask for becomes tasks at once, with one Undo; nothing is built until a bot takes a card from To do. The plugin has to keep tasks of its own and let a bot make them.
- **Chat at the foot** · `foot` · Needs plugin work · desktop
  The same moment on a desktop.
- **Chat beside the board** · `beside` · Needs plugin work · desktop
  The chat stays open on the left and the lanes scroll sideways next to it. You see both at once, but fewer lanes. A phone switches between the two.
- **Chat first** · `first` · Needs plugin work · desktop
  The conversation is the page and the tasks stand beside it, grouped by state. Closest to a Claude project, furthest from a board.
- **List and task side by side** · `split` · Needs plugin work · desktop
  Every task on the left, the one you’re in on the right with its own chat. Good for working through many; the lanes are a tap away.

### 1 Board and chat

- **Every project is a board** · `home` · Needs plugin work · phone
  Each project shows its grade, how its tasks spread over the lanes, who works there and how many need you. The counts can be drawn today; the grade needs the plugin.
- **Every project is a board** · `home` · Needs plugin work · desktop
  The same moment on a desktop.
- **Filled from GitHub alone** · `github` · New in the app · phone
  What the app can show with no plugin work: labelled issues in To do, sessions in progress, pull requests in review, merged ones in Done.
- **Filled from GitHub alone** · `github` · New in the app · tablet
  The same moment on a tablet.
- **Filled from GitHub alone** · `github` · New in the app · desktop
  The same moment on a desktop.
- **The board** · `board` · Needs plugin work · phone
  Five lanes: Backlog, To do, In progress, In review, Done. A card says where it came from, who has it, what they’re doing and its pull request. Backlog is folded until you want it. Tasks made in a chat and the Backlog need the plugin to keep them.
- **The board** · `board` · Needs plugin work · tablet
  The same moment on a tablet.
- **The board** · `board` · Needs plugin work · desktop
  The same moment on a desktop.
- **The same tasks as a list** · `list` · Needs plugin work · phone
  One line a task, grouped by state, person or request.
- **The same tasks as a list** · `list` · Needs plugin work · desktop
  The same moment on a desktop.
- **Who’s on what** · `people` · Needs plugin work · phone
  The list grouped by person: you, each bot, and nobody.
- **Work inside a task** · `task` · Needs plugin work · phone
  Its state, owner, pull request and the conversation with the bot on it. On a desktop it opens beside the board and its box takes the board’s place, so what you write goes to that bot. A session’s chat works today; a task of its own around it doesn’t.
- **Work inside a task** · `task` · Needs plugin work · tablet
  The same moment on a tablet.
- **Work inside a task** · `task` · Needs plugin work · desktop
  The same moment on a desktop.
- **Every project’s tasks** · `all-tasks` · Needs plugin work · phone
  What is moving in all projects, in one list.
- **A new project** · `empty` · New in the app · phone
  Empty lanes that say what fills them, and the box.
- **A new project** · `empty` · New in the app · desktop
  The same moment on a desktop.
- **Paused** · `paused` · New in the app · phone
  Nothing new starts, and what runs may finish. The plugin has the switch today; the new app doesn’t show it.

### 2 Lane checks

- **A board that moves its own cards** · `checks` · Needs plugin work · phone
  Each lane says what moves a card on, with a bolt where that happens by itself and a hand where it waits for you. A card shows how many of its lane’s checks it has met. The plugin moves nothing between lanes today.
- **A board that moves its own cards** · `checks` · Needs plugin work · tablet
  The same moment on a tablet.
- **A board that moves its own cards** · `checks` · Needs plugin work · desktop
  The same moment on a desktop.
- **What a lane checks** · `lane` · Needs plugin work · phone
  The lane’s checks, who may work in it, how many at once, and how often a bot tries before it asks you.
- **What a lane checks** · `lane` · Needs plugin work · desktop
  The same moment on a desktop.
- **Add a check** · `add-check` · Needs plugin work · phone
  Three kinds: GitHub knows, a bot judges, you decide. The judge is never the bot that wrote the code, and the sheet says a judge can be wrong.
- **What’s left before review** · `working` · Needs plugin work · phone
  A task with two of its four checks met, each naming who says so.
- **What’s left before review** · `working` · Needs plugin work · desktop
  The same moment on a desktop.
- **Fixing a failed check** · `fixing` · Needs plugin work · phone
  The bot reads the failure, says what it found and pushes a fix, up to the lane’s number of tries. Today a session stops once its pull request is open.
- **Fixing a failed check** · `fixing` · Needs plugin work · desktop
  The same moment on a desktop.
- **Stuck after two tries** · `stuck` · Needs plugin work · phone
  It stops and asks one question instead of trying forever.
- **Moved by hand too early** · `gate` · Needs plugin work · phone
  You can always move a card. The board says which checks aren’t met first.
- **Moved by hand too early** · `gate` · Needs plugin work · desktop
  The same moment on a desktop.
- **Live from GitHub** · `live` · Needs plugin work · phone
  GitHub sends each change as it happens, so nothing is polled. The host needs an address GitHub can reach.
- **GitHub can’t reach it** · `live-down` · Needs plugin work · phone
  It says so and falls back to looking every 3 minutes, as it does today.
- **As a sprint** · `sprint` · Needs plugin work · desktop
  Two weeks and how much is done, over the same lanes. Off unless you want it: a bot’s work isn’t measured in weeks.

### 3 Health

- **How good it is** · `health` · Needs plugin work · phone
  The grade, what a merged pull request costs and on what, four trends, where cards wait, and what cost most. Costs are estimated from tokens. The plugin counts tokens a session today, not an outcome.
- **How good it is** · `health` · Needs plugin work · tablet
  The same moment on a tablet.
- **How good it is** · `health` · Needs plugin work · desktop
  The same moment on a desktop.
- **Too early to grade** · `health-early` · Needs plugin work · phone
  No grade from fewer than 10 finished tasks.

### 4 Merging

- **How far tasks go alone** · `level` · Needs plugin work · phone
  One choice of three, each drawn on the five lanes: you start and merge, bots build and you merge, or bots merge small ones too.
- **How far tasks go alone** · `level` · Needs plugin work · desktop
  The same moment on a desktop.
- **Waits for your yes** · `ready` · Needs plugin work · phone
  A second bot has read it and every comment is settled. Approve merges it; Send back returns the card to In progress with what you write.
- **Waits for your yes** · `ready` · Needs plugin work · desktop
  The same moment on a desktop.
- **When it may merge itself** · `merge` · Needs plugin work · phone
  The In review lane’s own checks: green, small, away from what you keep for yourself, and read by a second bot. Everything else waits for you.
- **When it may merge itself** · `merge` · Needs plugin work · desktop
  The same moment on a desktop.
- **Practice first** · `practice` · Needs plugin work · phone
  It decides without merging and shows how often it matched you, and where it didn’t.
- **Merged by itself** · `merged` · Needs plugin work · phone
  What the merge rested on, and an undo that opens a pull request to take it back.

### 5 More sources

- **Where tasks come from** · `sources` · Needs plugin work · phone
  This chat, GitHub, meetings, Linear and Jira, each with the lane its tasks land in. Only GitHub issues are picked up today.
- **Where tasks come from** · `sources` · Needs plugin work · desktop
  The same moment on a desktop.
- **Match lanes to Linear** · `linear` · Needs plugin work · phone
  Each lane beside its state in Linear, so a card that moves here moves there.
- **Tasks from everywhere** · `mixed` · Needs plugin work · phone
  One list whatever the source; the mark in front says which.
- **Tasks from everywhere** · `mixed` · Needs plugin work · desktop
  The same moment on a desktop.
- **From outside your team** · `stranger` · Needs plugin work · phone
  On a public repository anyone can write an issue, and its words could steer a bot. No bot reads it until you say so.

### 6 Checkup

- **A checkup running** · `checkup` · Needs plugin work · phone
  It reads finished sessions on your own host and scores them. Warp’s skill-doctor works this way for Claude Code, Codex and Warp; Hermes needs its own reader.
- **The checkup’s report** · `report` · Needs plugin work · phone
  The grade, its five scores, three things to fix, and every checkup so far. Scores are the plain share that passed, not lifted to fit a curve.
- **The checkup’s report** · `report` · Needs plugin work · tablet
  The same moment on a tablet.
- **The checkup’s report** · `report` · Needs plugin work · desktop
  The same moment on a desktop.
- **One fix** · `fix` · Needs plugin work · phone
  One edit to a skill or to AGENTS.md, as a diff. It opens a pull request; the next checkup says whether it helped.
- **One fix** · `fix` · Needs plugin work · desktop
  The same moment on a desktop.

## Layout

- **Lanes:** a desktop and a tablet set four side by side, each scrolling by itself, with Backlog folded
  to a 48 px strip. Beside an open task or chat they keep 224 px and scroll sideways. A phone shows one
  lane at a time under a bar of all five with their counts.
- **A lane’s colour** is its own: grey, blue, green, orange, purple. Its name stands beside it, so colour is
  never the only sign.
- **A card:** where it came from and its number, who has it, its title, one line of what is happening, then
  its pull request and one short bar for each check, filled when met. Done folds to a line.
- **An open task:** 440 px beside the board on a desktop, a page on anything narrower.
- **Charts:** one scale each, names beside their colours, and each month read out on hover or focus.

## Rules

- A chat makes tasks at once and can take them back at once. Only To do starts work.
- You can always move a card yourself.
- A bot never judges its own work.
- It tries a repair twice, then asks.
- It merges nothing by itself until you allow it, and then only what passes the merge checks.
- Text from outside your team reaches no bot until you say so.
- The grade weighs code quality 25, efficiency 25, following your rules 20, brevity 15 and use of skills 15.
  A is 90 or more, B 80, C 70, D 60.
