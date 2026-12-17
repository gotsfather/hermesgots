# Meetings, rethought around what came out of them

Meetings is where your bot listens and writes things up. The page opens on one big Record button, then what’s being written up, then every to-do from every meeting in one list. A meeting opens on its summary and a strip of how it went, topic by topic, with each decision, to-do and open question pinned where it was said. Ask about it from the bottom, as in a chat. Recording is full screen, with the bot’s face breathing while it listens. Every frame says whether it works today, is new in the app, needs plugin work, or is for later.

- **Screen:** `MeetingsScreen` in `src/components/meetings-screen.tsx`
- **Stories:** `Redesign/Screens/Meetings` in `src/components/redesign-screen-meetings.stories.tsx`

The rules every screen shares are in [DESIGN.md](../../DESIGN.md). This file holds what is
particular to this screen.

## Moments

Each moment is one Screens story. A line reads: the story's name in bold, the screen's
`start`, the moment's tag, then the bots it draws and the device it was drawn on where they
matter (no device means a phone). The note under it is what the moment shows.
`scripts/test-redesign-screens.tsx` reads this list, so a story named, tagged or started
unlike its line here fails the tests.

### On a phone

- **Meetings** · `home` · New in the app · phone
  One big Record button, then what’s being written up, then every to-do from every meeting, then the meetings by week. Today the list is one list with a New meeting popup.
- **One meeting** · `meeting` · New in the app · phone
  The summary first, then how it went, then Decided, To do and Left open, each with the time it was said. Today’s recap has the same parts.
- **Reading the notes** · `reading` · Works today · phone
  One meeting while its host read is pending: skeleton rows where the summary and moments will draw, then the notes fade in.
- **Recording** · `recording` · Works today · phone
  Full screen, the bot’s face breathing while it listens, a big clock, Pause and End meeting. Today records full screen the same way, up to 3 hours.
- **Ask about it** · `ask` · Works today · phone
  The three suggestions are today’s. Answers come from the transcript, with the times they rest on, and stay with the meeting.

### On a desktop

- **Meetings** · `home` · New in the app · desktop
  Record across the top, in-progress cards side by side, one to-do list across meetings, and meeting cards with their topic strip and tally.
- **One meeting** · `meeting` · New in the app · desktop
  Moments sit on the strip where they were said. Topics and the transcript sit beside it. Start on a to-do opens a Code session in the meeting’s project, as today.

### Being written up, and when it stops

- **Transcribing** · `working` · Works today · desktop
  Today’s steps and its “3 of 9” count, drawn as a stepper. It carries on with the app closed, and a push says when the notes are ready.
- **It stopped** · `failed` · Works today · desktop
  The host’s own words and Try again, which keeps the parts already transcribed. Both work today.

### On a tablet

- **One topic** · `topic` · Works today · tablet
  Its summary, its quote, its moments and the part of the transcript it covers, with the line you tapped lit up. Today has a topic page with the same parts.
- **The transcript** · `transcript` · Works today · tablet
  Every line with its time. It never says who spoke, because the plugin doesn’t guess speakers. Naming them needs plugin work.

### Adding one, and ending one

- **Upload** · `upload` · Works today · desktop
  A recording, or a transcript that skips transcribing. The file types and the 2 MB transcript limit are today’s.
- **Stop recording?** · `ending` · Works today · desktop
  Today’s question and words. Ending it sends the recording to the bot’s host to be written up.

### Empty, and later

- **No meetings yet** · `empty` · New in the app · desktop
  Record and Upload stay on top, with one plain sentence on what you get back.
- **Everyone’s meetings** · `super` · Works today · desktop
  Every bot’s meetings in one list, each named with its bot. Today’s list already merges every enabled bot. A bot that can’t transcribe audio can still take transcripts.

## Rules

The board's own measures and rules for this screen, as the canvas wrote them.

### Sizes

- Record card: a dark 28 px card with a 56 px record button on a desktop, 64 px on a tablet and 72 px on a phone.
- To-do rows: a 44 px tick target, the to-do, its owner and a chip with the meeting and the time.
- Meeting cards: 24 px corners, a 6 px topic strip and tally chips for decisions, to-dos and left open.
- How it went: 40 px topic blocks with 26 px moment pins above them, placed by the time they were said.
- Times use JetBrains Mono. The recording clock is 84 px on a desktop and 64 px on a phone.

### One meeting, top to bottom

- Header: back to Meetings, the bot’s face, the title, when and how long, Copy notes and the … menu.
  Copy notes is its icon alone below a desktop.
- Summary: what the bot wrote, and the tally.
- How it went: topics as blocks, with each decision, to-do and open question pinned where it was said.
- Decided, To do and Left open, each with its time. A to-do has its owner, or Owner not stated, and Start.
- Beside it: topics, then the transcript. Ask about this meeting sits at the bottom.

### What’s already in the app or plugin

- Record in the app, or upload audio, MP4, WebM or a transcript. An unfinished recording can be sent or discarded.
- Upload, transcribe in five minute parts, write it up. It runs with the app closed, with pushes for ready and failed.
- Summary, decisions, to-dos with owners, open questions and topics, each with its time.
- Ask about a meeting, Start a Code session from a to-do, Copy notes, Delete, search and project filters.
- Every enabled bot’s meetings in one list. Meetings is a Labs switch, off until you turn it on.

### What changes

- The New meeting popup becomes a Record card on the page itself, with the project beside it.
- In-progress meetings become cards with a stepper, not rows with a status word.
- Every open to-do from every meeting shows in one list at the top.
- Meeting cards show the topic strip and the tally, so you see what came out without opening them.
- Moments sit on the meeting’s strip where they were said, and Ask sits at the bottom like a chat.

### Where tasks fit

- To do from your meetings is the first piece of the tasks idea: to-dos made from recordings.
- Ticking one off works with plugin 0.154 (`meeting_todo_done`). An older host shows no tick.
- Later, the same list could live in a tasks place, next to the bot’s own to-do list from a chat.

### Motion

- Opening a card is a container transform: the card grows into the meeting’s header on
  `--dur-long2` with `--ease-emphasized-decelerate`; the old card leaves on `--dur-medium1` with
  `--ease-emphasized-accelerate`, and the rest of the page fades out quickly before the detail fades
  in.
- Back from a meeting uses the backward slide.
- A meeting whose notes are still being read draws skeleton rows where the summary and moments will draw, then fades the notes in. Under reduced motion the rows do not pulse and the notes appear without a fade.

### What this needs, honestly

- Works today: recording, upload, the steps and parts, Try again, notes, topics, moments, ask, Start, copy, delete.
- New in the app: the Record card, stepper cards, one to-do list across meetings, topic strips on cards and pins on the page.
- Plugin 0.154: ticking a to-do off (`meeting_todo_done`) and playing a recording back from any line (`meeting_audio`). The host keeps a recording's audio from 0.154 on; older meetings have none, and an older host shows neither control.
- Needs plugin work: naming who spoke. The host's transcriber doesn't tell voices apart.
- Future: asking across all meetings at once, and to-dos in a tasks place.
