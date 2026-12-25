# A project’s tasks

A second go at [a project’s board](project-board.md), which was too cluttered. It takes Linear’s simplicity and flow, and draws them in this app’s own pieces. A task is one line, and everything you don’t need each time is behind one button. Only the main screens are drawn. Once they are agreed, they replace project-board.md and its stories.

- **Screen:** `ProjectTasksScreen` in `src/components/project-tasks-screen.tsx`, with its marks in `project-tasks-parts.tsx` and the board’s own sample data in `project-board-data.ts`
- **Stories:** `Redesign/Screens/Project tasks/1 How it opens` to `3 A tap away`, in `src/components/redesign-screen-project-tasks-*.stories.tsx`

The rules every screen shares are in [DESIGN.md](../../DESIGN.md). This file holds what is
particular to this screen.

## What keeps it quiet

- **The width picks the layout.** A phone shows a list. A tablet and a desktop show a board. There is no view to choose.
- **No tabs.** The page is its tasks. Pills filter a list everywhere in the app, so they don’t switch pages here.
- **The chat opens beside the work.** It is a pane next to the board on a tablet and a desktop, and a sheet over the list on a phone, from the button beside the box.
- **You ask in the chat.** On a tablet and a desktop the chat holds the only box, so none sits under the board. The chat starts open on a desktop, and closed on a tablet, where the board needs the room. A phone keeps a box at the foot, since its chat covers the list.
- **The bot’s face is the state.** Each task starts with the face of the bot on it. The ring round it fills as the task meets its lane’s checks, as a coding session’s ring does with its steps. It turns blue when the task waits on you.
- **One line a task.** Its number, source and changed lines are on its own page.
- **Blue means you, green means at work.** As everywhere in the app.
- **One card a group.** A lane’s tasks stand in one card under its name. Backlog and Done are folded into the last one.
- **One button for the rest.** Health, lane checks, sources, merging and pause.

## The app’s own pieces it uses

`LetterCoin` heads the page as on Projects, `WorkAside` holds the chat as it does a coding session’s work, `SectionHead` names each group, `LaneColumn` draws the board’s lanes, `ThreadBar` and `FlowPill` a task’s page, `OptionsMenu` the … button, and a grade stands in the card Routines’ next run does.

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
  The same board with the chat beside it, which holds the only box.
- **Backlog, opened** · `backlog` · Needs plugin work · phone
  A folded group opens where it stands.
- **Backlog, opened** · `backlog` · Needs plugin work · desktop
  A folded lane opens into its place on the board, and Put away folds it again.

### 2 Working in it

- **You asked for something** · `made` · Needs plugin work · phone
  What you write becomes tasks in To do, and one line over the box says so, with Undo. The chat stays closed.
- **You asked for something** · `made` · Needs plugin work · desktop
  The same moment on a desktop.
- **The chat, opened** · `chat` · Needs plugin work · phone
  A sheet over the list, from the button beside the box. The tasks it made are drawn as the same lines, each as it stands now.
- **The chat, opened** · `chat` · Needs plugin work · tablet
  A pane beside the board, which scrolls sideways when it runs out of room.
- **The chat, closed** · `closed` · Needs plugin work · desktop
  The board takes the whole width. Chat in the header opens the pane again.
- **A task** · `task` · Needs plugin work · phone
  The bot on it and what it is doing float at the top, as in an open thread. Under them its title, its state and pull request, its checks folded to a ring, and the talk.
- **A task** · `task` · Needs plugin work · desktop
  The same moment on a desktop.
- **Its checks, opened** · `checks` · Needs plugin work · phone
  What it still has to pass before it moves on by itself.
- **Waiting for your yes** · `ready` · Needs plugin work · phone
  Approve and Send back stand in the box’s place, as every answer the app asks for does. Approve merges it.

### 3 A tap away

- **Project options** · `options` · Needs plugin work · phone
  The … button holds health, lane checks, sources, merging and pause, so none of them stands on the page.
- **What a lane checks** · `lane` · Needs plugin work · phone
  Plain sentences with a switch each.
- **Health** · `health` · Needs plugin work · phone
  A page of its own from the … button: a grade, the scores behind it with the weak ones in amber, and four numbers over twelve weeks, a bar each as the app draws runs.
- **Health** · `health` · Needs plugin work · desktop
  The same moment on a desktop.
