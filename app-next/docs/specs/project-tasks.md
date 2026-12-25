# A project’s tasks

A second go at [a project’s board](project-board.md), which was too cluttered. It takes Linear’s simplicity and flow, and draws them in this app’s own pieces. A task is one line, and everything you don’t need each time is behind one button. Only the main screens are drawn. Once they are agreed, they replace project-board.md and its stories.

- **Screen:** `ProjectTasksScreen` in `src/components/project-tasks-screen.tsx`, with its marks in `project-tasks-parts.tsx` and the board’s own sample data in `project-board-data.ts`
- **Stories:** `Redesign/Screens/Project tasks/1 How it opens` to `3 A tap away`, in `src/components/redesign-screen-project-tasks-*.stories.tsx`

The rules every screen shares are in [DESIGN.md](../../DESIGN.md). This file holds what is
particular to this screen.

## What keeps it quiet

- **The bot’s face is the state.** Each task starts with the face of the bot on it. The ring round it fills as the task meets its lane’s checks, as a coding session’s ring does with its steps. It turns blue when the task waits on you.
- **One line a task.** Its number, source and changed lines are on its own page.
- **Blue means you, green means at work.** As everywhere in the app.
- **One card a group.** A lane’s tasks stand in one card under its name. Backlog and Done are folded into the last one.
- **One button for settings.** Views, lane checks, sources, merging and pause.

## The app’s own pieces it uses

`LetterCoin` and `FilterChips` head the page as on Projects and Routines, `SectionHead` names each group, `LaneColumn` draws the board’s lanes, `NeedView` what waits on you as on Code, `ThreadBar` and `FlowPill` a task’s page, `OptionsMenu` the … button, and a grade stands in the card Routines’ next run does.

Group 1 is one choice, drawn three ways: how a project opens. All three stay one tap apart.

## Moments

Each moment is one Screens story. A line reads: the story's name in bold, the screen's
`start`, the moment's tag, then the device it was drawn on. The note under it is what the moment
shows. All of them need the plugin to keep tasks of its own, move them between lanes and grade the
work, as [project-board.md](project-board.md) lists for each.
`scripts/test-redesign-screens.tsx` reads this list, so a story named, tagged or started
unlike its line here fails the tests.

### 1 How it opens

- **By state** · `list` · Needs plugin work · phone
  One line a task: the face of the bot on it, its title and its pull request. The ring round the face fills as checks are met. Only what waits on you gets a second line. Backlog and Done are folded.
- **By state** · `list` · Needs plugin work · desktop
  The same moment on a desktop.
- **As a board** · `board` · Needs plugin work · phone
  The same tasks in three of the app’s lanes, each card its title, its face and its pull request. Backlog and Done stand folded at the end. A phone swipes from lane to lane.
- **As a board** · `board` · Needs plugin work · desktop
  The same moment on a desktop.
- **What needs you first** · `you` · Needs plugin work · phone
  What only you can settle, in Code’s own Needs you cards, with the answers right there. Then what is moving. The rest is one line.
- **What needs you first** · `you` · Needs plugin work · desktop
  The same moment on a desktop.

### 2 Working in it

- **You asked for something** · `made` · Needs plugin work · phone
  What you write becomes tasks in the list, and one line over the box says so, with Undo. The chat covers nothing.
- **You asked for something** · `made` · Needs plugin work · desktop
  The same moment on a desktop.
- **The chat behind it** · `chat` · Needs plugin work · phone
  The whole conversation is the second tab, with the tasks it made drawn as the same lines.
- **The chat behind it** · `chat` · Needs plugin work · desktop
  The same moment on a desktop.
- **A task** · `task` · Needs plugin work · phone
  The bot on it and what it is doing float at the top, as in an open thread. Under them its title, its state and pull request, its checks folded to a ring, and the talk.
- **A task** · `task` · Needs plugin work · desktop
  The same moment on a desktop.
- **Its checks, opened** · `checks` · Needs plugin work · phone
  What it still has to pass before it moves on by itself.
- **Waiting for your yes** · `ready` · Needs plugin work · phone
  Approve and Send back stand in the box’s place, as every answer the app asks for does. Approve merges it.

### 3 A tap away

- **The view and its settings** · `options` · Needs plugin work · phone
  The … button holds the three views, lane checks, sources, merging and pause, so none of them stands on the page.
- **What a lane checks** · `lane` · Needs plugin work · phone
  Plain sentences with a switch each.
- **Health** · `health` · Needs plugin work · phone
  A grade, the scores behind it with the weak ones in amber, and four numbers over twelve weeks, a bar each as the app draws runs.
- **Health** · `health` · Needs plugin work · desktop
  The same moment on a desktop.
