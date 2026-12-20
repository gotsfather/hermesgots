# Threads, in full

All threads is one bot’s whole list: its side chats, the rooms it sits in and its open coding sessions, exactly what the profile’s Threads tab holds today. It opens as a page of its own, pushed over Main chat from the sidebar’s `All threads` row, and holds its own Back bar, a search field, the filter pills, the Pinned band and the dates. Today’s day-by-day list — what needs you, what is working, what runs later, what finished — is the sidebar’s list, not this page’s. Each frame is the live prototype at a different moment; its tag says whether it works today, is new in the app, needs plugin work, or is a future idea.

- **Screen:** `ThreadsScreen` in `src/components/threads-screen.tsx`
- **Stories:** `Redesign/Screens/Threads` in `src/components/redesign-screen-threads.stories.tsx`

The rules every screen shares are in [DESIGN.md](../../DESIGN.md). This file holds what is
particular to this screen.

## Moments

Each moment is one Screens story. A line reads: the story's name in bold, the screen's
`start`, the moment's tag, then the bots it draws and the device it was drawn on where they
matter (no device means a phone). The note under it is what the moment shows.
`scripts/test-redesign-screens.tsx` reads this list, so a story named, tagged or started
unlike its line here fails the tests.

### The page and its pills

- **All** · `all` · New in the app
  Today’s groups by date, Today to the month’s name, and today’s pills. New: the Code pill, and pins drawn as their own band.
- **Archived** · `archived` · Works today
  The Archived pill, as on today’s chat list. Archiving a chat clears its pin, as it does today.

### Tidying up

- **Search** · `search` · New in the app
  The header’s magnifier opens a field over the list. It matches a thread’s title and last line, like today’s chat search. Search inside one bot’s list is the only new part.
- **Hold to select** · `select` · New in the app
  Today’s selection mode: Archive, Resolve and Delete, Resolve greyed unless every pick is a session. New: it reaches this list.
- **One thread’s options** · `menu` · Works today
  Pin, Rename, Mute notifications, Archive, Delete: today’s row actions. A room offers Disband, where its host allows it. A sheet below a desktop; on a desktop it drops from Options or the thread’s ….
- **Five pins at most** · `pinfull` · Works today
  The sixth pin is refused with the app’s own sentence. The limit counts pins across the whole app.
- **No threads yet** · `empty` · New in the app
  Today’s empty text, “No threads with Hermes yet”. New: the box under it starts the first one, in place of a button.

### Opening one, and starting one

- **Waiting on you** · `waiting` · Works today
  A session with “2 questions to answer”, the app’s own wait text. The question docks where the box was, as in Detail 2.
- **Resolved** · `resolved` · Works today
  “This session is resolved.” with Reopen, today’s card. Reopening brings it back into the list.
- **Read-only** · `readonly` · Works today
  “This session is read-only.” with its reason, today’s card. Nothing can be sent, so there’s no box.
- **Start one from the list** · `sending` · New in the app
  Write and send: today’s app-made chat runs, then Hermes’s own auto-title names it. Starting from the list is new layout.
- **Start a code session** · `code` · New in the app
  The box offers Thread and Code session. Picking Code session slides Thread away and brings the project chip in beside it, asks “What should it do?”, puts the mode badge on + and picks from the host’s ready projects; the + sheet carries the Mode switch (Plan | Accept edits | Auto), and the first message starts that session in its worktree and mode, as Code’s box does. Picking Code session again slides the project away and brings Thread back.
- **Work beside it** · `work` · New in the app · desktop
  A thread outside a project, at work: its steps and sub-agents stand beside it in a coding session’s work panel, and the chat keeps its column. A phone draws no panel and keeps the to-do pill on the box.

## Rules

The board's own measures and rules for this screen, as the canvas wrote them.

### Sizes

- List: 16 px sides, rows at least 64 px with 18 px corners and 44 px pictures; the page's own bar stands at the top, since it is a step off the hub and draws no floating header.
- The page's bar is one 44 px Back button, the title *All threads*, and the bot's name with *History & archive* under it: no New button, since the sidebar's plus is always a tap away.
- The filter pills slide the list under them sideways, in their order, and switch without motion when motion is reduced.
- Search is the page's own field under the bar, always drawn, 44 px tall and full width. It matches a thread's title and last line, and it empties to the pills.
- A group with nothing in it is left out.
- Group headings: 13 px, with a count, and the blue “Needs you” heading as the only colour.
- Start box: the chat composer’s 52 px box with a choice row above it, 8 px above the places row, hidden while you select. Thread shows the + and ask for “Start a new thread with Hermes”; Code session is the second step: picking it slides Thread away, brings the project chip in beside it, puts the session’s mode badge on +, and asks “What should it do?”; its + sheet shows the Mode switch (Plan | Accept edits | Auto) and the line saying what the picked mode does, and picking Code session again slides the project away and brings Thread back. The choice opens on Thread every time the list opens; starting a code session does not keep Code session picked. With only Thread offered there is no row.
- The box has the new-thread composer’s features in place: + opens the add sheet over the list with Photos, Camera, Files, Skills and commands and Point at a thread or a bot, and the box draws the `/` and `@` pick menus and accents matched skills and mentions. Picked files sit as chips above the box, and the first message is only started once Send is tapped; + and closing the sheet keep the picked Thread or Code session choice, its project, its mode and what was typed.
- The + sheet has no Start a code session setting: a code session is chosen with the box’s Code session choice and its project chip. This first-message composer lives in `thread-start.tsx` and is shared by Code home and the blank New code session page; those two fix code and hide the type choices, leaving only the project chip.

### The list the sidebar draws

- The sidebar holds the day: Pinned first, then Needs you, Working, Idle, Later and Done, each a group with a count. A group with nothing in it is left out.
- Needs you: every thread with a live wait, worded by the app’s wait text (“Approve rm -rf node_modules”, “2 questions to answer”). Working: running threads with today’s spinner. Idle: today’s live threads that are neither. Later: the bot’s routines whose next run falls before midnight, each opening the routine’s own page. Done: threads resolved or archived today, the five most recent with Show more and Show less.
- The `All threads` row under the list opens this page.
- The phone’s Menu button carries the count of this bot’s waits in a blue badge, in Threads’ old place in the row.

### Starting a code session

- The Threads list's Code session choice is how a new thread starts as a session: where the host's plugin offers `sessions` and `projects`, it adds the choice to the box, with the picked project’s chip beside it on the second step; picking again changes it. Its picker is headed Select Project and lists the projects whose folders are ready, newest work first; with none it says so and offers Projects. On a tablet or desktop the picker drops from the project chip as a menu, rising above it near the foot of the window; a phone raises its bottom sheet. With sessions or the project list missing, only Thread is offered and no row is drawn. The parent choice never fades; if no project is ready, its chip says so and shows the host’s message when tapped.
- The + sheet has no Start a code session setting, in a new thread or anywhere else; the choice and chip are the one way to pick it.
- A pick keeps what you typed and staged. The header reads New session over the project's name, and picking again changes it.
- The first message makes the chat in that project, so the plugin's workspace route gives it its worktree and the thread opens as a session, with its work beside it. It starts in the mode picked in +, and each visit to the list starts on Auto.
- The choice and target chips fade their labels out before their width collapses, and widen a chip before its label fades in, so no label sits clipped at half width.
- Only a new thread becomes a session: a started one's earlier turns ran outside any worktree, so the app doesn't move it into a project. The `@` menu lists no projects, since naming one wouldn't start a session.

### What the page shows

- The same rows the profile’s Threads tab lists today: side chats (Main is left out), rooms and open coding sessions.
- Dates follow the app’s own groups: Today, Yesterday, This week, This month, then the month and the year.
- Pills: All, Unread, Archived, Chats and Rooms as on today’s chat list, plus Code for sessions (new). The page's field searches the same rows.
- Pins stay pinned across the app and at most five; here they sit in a band above the dates (new).
- Resolved and archived sessions leave this list, as they do today.

### A row

- Picture: a chat bubble, a code mark for a session, or both members’ faces for a room.
- Spinner ring while it works, a blue alert while it waits on you, a green tick when a session is ready.
- Title, then the last line or the wait. A session adds its project and its pull request’s state.
- Unread dot from the read point, a bell when muted, a pin when pinned, as rows have today.
- A screen reader hears the kind, the title, the line and “Hold to select” in one label.

### Tidying up

- Hold a row 450 ms, or right-click, to start selecting. Tap more rows to add them.
- With one row picked, Options opens that row's actions (Pin, Rename, Mute notifications, Archive, Delete).
- Archive, Resolve and Delete work on many at once through the plugin’s existing batch route.
- Delete asks once and says it can’t be undone. A room says “Disband this room?” instead.
- Archiving a chat moves it under the Archived pill and clears its pin. Unarchive brings it back.
- A sixth pin is never refused silently: the app’s own sentence explains the limit.

### What this needs, honestly

- Works today: every row, wait text, pill, date group, row action, session card and the pin limit.
- New in the app: the page of its own with its Back bar and search field, routines among threads in the sidebar, the Code pill, the pin band, selection in this list, the box at the bottom, starting a code session from a new thread.
- Needs plugin work: naming the running tool on a list row. A hand-off by agent_ask leaves no thread in the other bot’s list today. Showing it there would need the host to record it.
- Future: a super agent’s combined Threads. Today’s flat Chat list already mixes every bot’s threads, so that is the place to start.
- No new plugin route is needed for anything tagged Works today or New in the app.

### Not in this build yet

These work today and are part of this design, but the new app doesn’t draw them yet. Each waits on a place that reads what it needs.

- A session row’s project, its pull request’s state and the green ready tick: they come with Projects and Code, which read them.
- A room’s wait in Needs you and in the Threads count: it is read from the room’s own log, which comes with Rooms.
