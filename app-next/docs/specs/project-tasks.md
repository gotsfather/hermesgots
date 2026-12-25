# A project’s tasks, kept quiet

A second go at [a project’s board](project-board.md), which was too cluttered. It holds the same tasks, lanes, checks and health with far less on the page: a task is one line, a state is one mark, and everything you don’t need each time is behind one button. Only the main screens are drawn. Once they are agreed, they replace project-board.md and its stories.

- **Screen:** `ProjectTasksScreen` in `src/components/project-tasks-screen.tsx`, with its marks in `project-tasks-parts.tsx` and the board’s own sample data in `project-board-data.ts`
- **Stories:** `Redesign/Screens/Project tasks/1 How it opens` to `3 A tap away`, in `src/components/redesign-screen-project-tasks-*.stories.tsx`

The rules every screen shares are in [DESIGN.md](../../DESIGN.md). This file holds what is
particular to this screen.

## What keeps it quiet

- **One mark for a state.** A circle: dashed in Backlog, empty in To do, part full while its checks are met, ticked in Done. It replaces lane tints, state pills and check bars.
- **One line a task.** Its number, source and changed lines are on its own page.
- **Blue means you.** Nothing else on the page is blue.
- **No boxes round boxes.** Rows and headings stand on the page; only a board’s cards have a ground.
- **One button for settings.** Views, lane checks, sources, merging and pause.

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
  One line a task: a mark that says its state, its title, its pull request and who has it. The circle fills as checks are met. Only what waits on you gets a second line. Backlog and Done are folded.
- **By state** · `list` · Needs plugin work · desktop
  The same moment on a desktop.
- **As a board** · `board` · Needs plugin work · phone
  The same tasks in three lanes, with no tints, borders or numbers. Backlog and Done stand folded at the side. A phone swipes from lane to lane.
- **As a board** · `board` · Needs plugin work · desktop
  The same moment on a desktop.
- **What needs you first** · `you` · Needs plugin work · phone
  What only you can settle, with its answers right there, then what is moving. The rest is one line.
- **What needs you first** · `you` · Needs plugin work · desktop
  The same moment on a desktop.

### 2 Working in it

- **You asked for something** · `made` · Needs plugin work · phone
  What you write becomes tasks in the list, and one quiet line says so, with Undo. The chat covers nothing.
- **You asked for something** · `made` · Needs plugin work · desktop
  The same moment on a desktop.
- **The chat behind it** · `chat` · Needs plugin work · phone
  The whole conversation is the second tab, with the tasks it made drawn as the same lines.
- **The chat behind it** · `chat` · Needs plugin work · desktop
  The same moment on a desktop.
- **A task** · `task` · Needs plugin work · phone
  A title, three facts, its checks folded to a count, and the talk with the bot on it.
- **A task** · `task` · Needs plugin work · desktop
  The same moment on a desktop.
- **Its checks, opened** · `checks` · Needs plugin work · phone
  What it still has to pass before it moves on by itself.
- **Waiting for your yes** · `ready` · Needs plugin work · phone
  Approve and Send back stand over the box. Approve merges it.

### 3 A tap away

- **The view and its settings** · `options` · Needs plugin work · phone
  One button holds the three views, lane checks, sources, merging and pause, so none of them stands on the page.
- **What a lane checks** · `lane` · Needs plugin work · phone
  Plain sentences with a switch each.
- **Health** · `health` · Needs plugin work · phone
  A grade, the scores behind it with the weak ones picked out, and four numbers over four months.
- **Health** · `health` · Needs plugin work · desktop
  The same moment on a desktop.
