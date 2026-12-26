# A project’s tasks

A project is its tasks: a list on a phone, a board on anything wider, and a chat that turns what you ask for into more of them. It takes Linear’s simplicity and flow, and draws them in this app’s own pieces. A task is one line, and everything you don’t need each time is behind one button.

- **Screen:** `ProjectTasksScreen` in `src/components/project-tasks-screen.tsx`, with its marks in `project-tasks-parts.tsx` and its sample data in `project-tasks-data.ts`. All projects are in `project-tasks-home.tsx`, a task’s page in `project-task-page.tsx`, the sheets in `project-tasks-sheets.tsx` and health in `project-health.tsx`
- **Stories:** `Redesign/Screens/Project tasks/1 How it opens` to `5 Other moments`, in `src/components/redesign-screen-project-tasks-*.stories.tsx`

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
- **One button for the rest.** Health, lane checks, sources, merging, sprints and pause.

## A task’s page

It opens on what the task is for, in a sentence. Then the proof, because that is what you say yes to.

- **Something to see:** pictures and recordings, before and after first.
- **It needs you:** the question itself.
- **Neither:** nothing stands there. No box holds a place for what isn’t there yet, and a figure stays in the row of the test it came from.

Then what the bot tested before it called itself ready. Until it has tested anything, the same list says what has to be true for the task to be done. Every row that passed or failed opens the recording or the log that shows it, so a bot’s word alone never counts as a test. What it couldn’t test is listed too, last. Its facts stand in one card, a line each: its lane, where it came from, its pull request and its lane’s checks. The card is beside the rest on a desktop and under it on anything narrower. The talk opens from the chat button, as on the project.

The app never merges. Open on GitHub takes you to the pull request, and the task moves to Done once GitHub says it’s merged. Send back stays in the app: it tells the bot what to change. Both stand in the header on a desktop, and at the foot of anything narrower.

The plugin keeps no pictures, recordings or test results for a task today. A bot would have to save them as it works, and the plugin hand them to the app.

## Where tasks come from

- **The chat** and **meetings** are the app’s own. A meeting’s action items wait in Backlog, because nobody asked for them yet.
- **GitHub:** issues with one label. The plugin already takes issues labelled `ready-for-agent`, one label for every project, and looks every 3 minutes. Hearing of them as they happen needs a webhook, and GitHub can only send one to an address it can reach from outside. Where it can’t, the host goes on looking, and the sheet says so.
- **Linear and Jira:** not in the plugin yet. Linear lets only a workspace admin, or an app an admin approved, add its webhook.
- **An issue from someone outside the team** stands in Backlog and asks you first. Its words could tell a bot to do something you didn’t ask for.

## Who merges

You do, on GitHub, unless you hand it over. Then it’s still not the app: a bot switches on GitHub’s own auto-merge for the pull requests that meet your rules, and GitHub merges each once its required checks pass. The repository has to allow auto-merge and require at least one check or review. A private repository needs a paid GitHub plan for it.

## Sprints

Off until you want them. The lanes stay the same: a sprint is every task outside Backlog, with one line on top that says how far it is. What isn’t done moves to the next one.

## The app’s own pieces it uses

`LetterCoin` heads the page as on Projects, `WorkAside` holds the chat as it does a coding session’s work, `SectionHead` names each group, `LaneColumn` draws the board’s lanes, `OptionsMenu` the … button.

## Moments

Each moment is one Screens story. A line reads: the story's name in bold, the screen's
`start`, the moment's tag, then the device it was drawn on. The note under it is what the moment
shows. All of them need the plugin to keep tasks of its own, move them between lanes and grade the
work. It does none of that today: it takes labelled issues, opens draft pull requests, and has a switch
that stops it taking more.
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

- **All your projects** · `all` · Needs plugin work · phone
  What waits on you across every project comes first. Then each project: who is at work in it, and its grade.
- **All your projects** · `all` · Needs plugin work · desktop
  The same page, with the projects side by side.
- **In a sprint** · `sprint` · Needs plugin work · phone
  One line over the list: its dates, how many tasks are done, and a bar of done and at work.
- **In a sprint** · `sprint` · Needs plugin work · desktop
  The same line over the board.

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
- **Nobody’s on it yet** · `unowned` · Needs plugin work · phone
  What it is for, and what has to be true for it to be done. Start now puts a bot on it.
- **Nobody’s on it yet** · `unowned` · Needs plugin work · desktop
  The same moment on a desktop, with its facts beside it.
- **Next up** · `todo` · Needs plugin work · phone
  The same page once a bot has it. It starts by itself, or now if you say so.
- **Next up** · `todo` · Needs plugin work · desktop
  The same moment on a desktop.
- **A task at work** · `task` · Needs plugin work · phone
  What it was asked for, what the bot tested so far with the one it’s on, and its facts.
- **A task at work** · `task` · Needs plugin work · desktop
  The same moment on a desktop, with its facts beside the tests.
- **What it still has to pass** · `checks` · Needs plugin work · phone
  Its lane’s checks open where they stand, in the card of facts.
- **It asks you something** · `question` · Needs plugin work · phone
  The question takes the place of the pictures, with an answer a tap away.
- **A test failed** · `failed` · Needs plugin work · phone
  The failed test comes first, with what it took and what it allows. The bot is already on it.
- **Ready to merge** · `ready` · Needs plugin work · phone
  Before and after, then a recording and the older case a swipe away. Under them each thing the bot tested, and what it didn’t. Open on GitHub is the way on: you merge it there.
- **Ready to merge** · `ready` · Needs plugin work · tablet
  All four pictures at once.
- **Ready to merge** · `ready` · Needs plugin work · desktop
  The pictures over the tests, with its facts beside them.
- **A task’s chat, opened** · `talk` · Needs plugin work · phone
  The same sheet the project’s chat uses, about this task only.
- **A task’s chat, opened** · `talk` · Needs plugin work · desktop
  The same pane on a desktop.
- **A finished task** · `done` · Needs plugin work · phone
  What was wrong and what is different, in a sentence. The figures are in the tests.
- **A finished task** · `done` · Needs plugin work · desktop
  The same moment on a desktop.
- **A finished task, with pictures** · `done-seen` · Needs plugin work · phone
  What was made comes first here too.
- **A finished task, with pictures** · `done-seen` · Needs plugin work · desktop
  The same moment on a desktop.

### 3 A tap away

- **Project options** · `options` · Needs plugin work · phone
  The … button holds health, lane checks, sources, merging, sprints and pause, so none of them stands on the page.
- **What a lane checks** · `lane` · Needs plugin work · phone
  Plain sentences with a switch each.

- **Where tasks come from** · `sources` · Needs plugin work · phone
  Each source, what it brings and where that lands. Two of them aren’t connected.
- **Where tasks come from** · `sources` · Needs plugin work · desktop
  The same sheet on a desktop.
- **From GitHub** · `github` · Needs plugin work · phone
  Which issues count, where they land, and whether you’re asked about an outsider’s.
- **GitHub can’t reach your host** · `github-slow` · Needs plugin work · phone
  The host looks every 3 minutes instead, and one button leads to what would fix it.
- **From Linear** · `linear` · Needs plugin work · phone
  Each lane beside its state in Linear, and one button to bring in what is there.
- **Who merges** · `merging` · Needs plugin work · phone
  You, or GitHub.
- **GitHub merges for you** · `auto-merge` · Needs plugin work · phone
  The rules a pull request has to meet before a bot switches auto-merge on for it. You merge the rest.
- **GitHub merges for you** · `auto-merge` · Needs plugin work · desktop
  The same sheet on a desktop.
- **How sprints run** · `sprint-set` · Needs plugin work · phone
  How long one is, when it starts, and where unfinished tasks go.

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

### 5 Other moments

- **Nothing in it yet** · `empty` · Needs plugin work · phone
  One sentence and one button. The chat’s button stands where it always does.
- **Nothing in it yet** · `empty` · Needs plugin work · desktop
  The same moment on a desktop.
- **New work is paused** · `paused` · Needs plugin work · phone
  One line says what pausing does, with the way back. The plugin’s own switch does this today.
- **New work is paused** · `paused` · Needs plugin work · desktop
  The same line over the board.
- **A bot gave up** · `stuck` · Needs plugin work · phone
  After two tries it stops and asks, and what it tried stands under the question.
- **An issue from outside your team** · `outsider` · Needs plugin work · phone
  What they wrote, and whether a bot may read it.
