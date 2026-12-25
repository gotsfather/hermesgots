# A project’s tasks

A second go at [a project’s board](project-board.md), which was too cluttered. It takes Linear’s simplicity and flow, and draws them in this app’s own pieces. A task is one line, and everything you don’t need each time is behind one button. Only the main screens are drawn. Once they are agreed, they replace project-board.md and its stories.

- **Screen:** `ProjectTasksScreen` in `src/components/project-tasks-screen.tsx`, with its marks in `project-tasks-parts.tsx` and the board’s own sample data in `project-board-data.ts`. Health is in `project-health.tsx`
- **Stories:** `Redesign/Screens/Project tasks/1 How it opens` to `4 Health`, in `src/components/redesign-screen-project-tasks-*.stories.tsx`

The rules every screen shares are in [DESIGN.md](../../DESIGN.md). This file holds what is
particular to this screen.

## What keeps it quiet

- **The width picks the layout.** A phone shows a list. A tablet and a desktop show a board. There is no view to choose.
- **No tabs.** The page is its tasks. Pills filter a list everywhere in the app, so they don’t switch pages here.
- **One button for the chat.** The page has no box: you ask in the chat. It opens from a round button at the bottom right of a phone, as a sheet, and from the header on a tablet and a desktop, as a pane beside the board.
- **The bot’s face is the state.** Each task starts with the face of the bot on it. The ring round it fills as the task meets its lane’s checks, as a coding session’s ring does with its steps. It turns blue when the task waits on you.
- **One line a task.** Its number, source and changed lines are on its own page.
- **Blue means you, green means at work.** As everywhere in the app.
- **One card a group.** A lane’s tasks stand in one card under its name. Backlog and Done are folded into the last one.
- **One button for the rest.** Health, lane checks, sources, merging and pause.

## A task’s page

It opens on what was made, because that is what you say yes to.

- **Something to see:** pictures and recordings, before and after first.
- **Nothing to see:** two figures from its tests, how it was and how it is.
- **It needs you:** the question itself.

Then what the bot tested before it called itself ready. Every row that passed or failed opens the recording or the log that shows it, so a bot’s word alone never counts as a test. What it couldn’t test is listed too, last. The pull request and the lane’s checks fold to a line each. The talk opens from the chat button, as on the project.

The app never merges. Open on GitHub takes you to the pull request, and the task moves to Done once GitHub says it’s merged. Send back stays in the app: it tells the bot what to change.

The plugin keeps no pictures, recordings or test results for a task today. A bot would have to save them as it works, and the plugin hand them to the app.

## The app’s own pieces it uses

`LetterCoin` heads the page as on Projects, `WorkAside` holds the chat as it does a coding session’s work, `SectionHead` names each group, `LaneColumn` draws the board’s lanes, `OptionsMenu` the … button.

## Moments

Each moment is one Screens story. A line reads: the story's name in bold, the screen's
`start`, the moment's tag, then the device it was drawn on. The note under it is what the moment
shows. All of them need the plugin to keep tasks of its own, move them between lanes and grade the
work, as [project-board.md](project-board.md) lists for each.
`scripts/test-redesign-screens.tsx` reads this list, so a story named, tagged or started
unlike its line here fails the tests.

### 1 How it opens

- **Its tasks** · `tasks` · Needs plugin work · phone
  A list, one line a task: the face of the bot on it, its title and its pull request. The ring round the face fills as checks are met. Only what waits on you gets a second line. Backlog and Done are folded.
- **Its tasks** · `tasks` · Needs plugin work · tablet
  The same tasks as a board: three of the app’s lanes, each card its title, its face and its pull request. Backlog and Done stand folded at the end.
- **Its tasks** · `tasks` · Needs plugin work · desktop
  The same board on a desktop.
- **Backlog, opened** · `backlog` · Needs plugin work · phone
  A folded group opens where it stands.
- **Backlog, opened** · `backlog` · Needs plugin work · desktop
  A folded lane opens into its place on the board, and Put away folds it again.

### 2 Working in it

- **You asked for something** · `made` · Needs plugin work · phone
  What you write becomes tasks in To do, and one line at the foot says so, with Undo. The chat stays closed.
- **You asked for something** · `made` · Needs plugin work · desktop
  The same moment on a desktop.
- **The chat, opened** · `chat` · Needs plugin work · phone
  A sheet over the list, from the round button at the bottom right. The tasks it made are drawn as the same lines, each as it stands now.
- **The chat, opened** · `chat` · Needs plugin work · tablet
  A pane beside the board, which scrolls sideways when it runs out of room.
- **The chat, opened** · `chat` · Needs plugin work · desktop
  The same pane on a desktop. Its cross closes it, and Chat in the header opens it again.
- **A task at work** · `task` · Needs plugin work · phone
  What it was asked for, then what it is doing where the pictures will stand, what it tested so far, and its pull request.
- **A task at work** · `task` · Needs plugin work · desktop
  The same moment on a desktop, with the tests beside the pull request.
- **What it still has to pass** · `checks` · Needs plugin work · phone
  Its lane’s checks open where they stand, under the pull request.
- **It asks you something** · `question` · Needs plugin work · phone
  The question takes the place of the pictures, with an answer a tap away.
- **A test failed** · `failed` · Needs plugin work · phone
  What the failed test allowed and what it got, as two figures. The bot is already on it.
- **Ready to merge** · `ready` · Needs plugin work · phone
  Before and after, then a recording and the older case a swipe away. Under them each thing the bot tested, and what it didn’t. Open on GitHub is the way on: you merge it there.
- **Ready to merge** · `ready` · Needs plugin work · tablet
  All four pictures at once.
- **Ready to merge** · `ready` · Needs plugin work · desktop
  The tests beside the pull request.
- **A task’s chat, opened** · `talk` · Needs plugin work · phone
  The same sheet the project’s chat uses, about this task only.
- **A task’s chat, opened** · `talk` · Needs plugin work · desktop
  The same pane on a desktop.
- **Nothing to look at** · `figures` · Needs plugin work · phone
  A change nobody can see opens on two figures from its tests.
- **Nothing to look at** · `figures` · Needs plugin work · desktop
  The same moment on a desktop.

### 3 A tap away

- **Project options** · `options` · Needs plugin work · phone
  The … button holds health, lane checks, sources, merging and pause, so none of them stands on the page.
- **What a lane checks** · `lane` · Needs plugin work · phone
  Plain sentences with a switch each.

### 4 Health

A checkup is a run that reads finished sessions on your own host and scores them. The plugin has none today.

- **How good the work is** · `health` · Needs plugin work · phone
  The letter beside the checkups that led to it, three edits that would lift it, and the scores it is made of, weakest first.
- **How good the work is** · `health` · Needs plugin work · tablet
  The letter and its climb share the top, with the two lists side by side.
- **How good the work is** · `health` · Needs plugin work · desktop
  The same page with the desktop’s width.
- **A fix, opened** · `fix` · Needs plugin work · phone
  One edit to a skill or a rules file, as a diff. Opening its pull request puts it on the board like any task.
- **A fix, opened** · `fix` · Needs plugin work · desktop
  The same moment on a desktop.
- **A checkup running** · `checkup` · Needs plugin work · phone
  Its stages, with a count while it scores. The last grade stays until it’s done.
- **Too early to grade** · `early` · Needs plugin work · phone
  No grade from fewer than 10 finished tasks.
