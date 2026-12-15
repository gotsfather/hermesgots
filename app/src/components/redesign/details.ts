/**
 * The five detail boards, as the canvas wrote them: each frame with the moment it starts in, what it
 * shows and how true it is today, then the board's spec cards. The stories read their notes and tags
 * from here, so a frame cannot drift from what the board says about it.
 */
import type { ChatStart } from "./chat-seed"
import type { Fact } from "./facts"
import type { HeaderStart } from "./header-roster-screen"
import type { MenuStart } from "./menu-screen"
import type { ProfileStart } from "./profile-screen"
import type { ThreadsStart } from "./threads-screen"

export interface FrameSpec<S extends string = string> {
  /** The moment the frame starts in: a story's name and the screen's `start`, typed by its screen. */
  start: S
  label: string
  note: string
  fact: Fact
  /** The device, for the menu's frames. */
  device?: "phone" | "tablet" | "desktop"
  /** The roster's frames: how many bots. */
  bots?: number
}

export interface SpecCard {
  title: string
  lines: string[]
}

export interface Detail<S extends string = string> {
  title: string
  intro: string
  rows: { title: string; frames: FrameSpec<S>[] }[]
  specs: SpecCard[]
}

export const HEADER: Detail<HeaderStart> = {
  title: "The header and Roster, in full",
  intro:
    "Tap the face for the bot’s profile. Hold it and Roster grows out of the face; slide onto a bot and let go to switch. Every frame below is the live prototype, started in a different moment. The blue number on the face counts the other bots that need you, so you know when to look without leaving the bot you’re with.",
  rows: [
    {
      title: "Hold to switch, with 3 bots",
      frames: [
        {
          start: "rest",
          label: "At rest",
          note: "Three floating buttons and no words. The face is 56 px, the side buttons 48. The 1 says Scout is waiting on you.",
          fact: "app",
          bots: 3,
        },
        {
          start: "holding",
          label: "Holding",
          note: "A ring fills round the face in 450 ms. Let go before it closes and it was a tap: the profile opens.",
          fact: "app",
          bots: 3,
        },
        {
          start: "open",
          label: "Roster opens",
          note: "A light tick, the face lifts, Roster grows out of it. The first row is the bot you used last, so two bots flip in one move.",
          fact: "app",
          bots: 3,
        },
        {
          start: "slide",
          label: "Sliding",
          note: "The row under the finger lights and a hint says who you’ll get. Let go to switch; let go off the rows and Roster stays for taps.",
          fact: "app",
          bots: 3,
        },
      ],
    },
    {
      title: "At 20 bots",
      frames: [
        {
          start: "grouped",
          label: "Grouped",
          note: "Search on top, then Recent, then every bot that needs you, then each host A to Z, as the app’s bot lists head them today. Away bots stay, greyed.",
          fact: "app",
          bots: 20,
        },
        {
          start: "search",
          label: "Search",
          note: "Matches bot names and host names as you type, so “laptop” lists every bot on that host.",
          fact: "app",
          bots: 20,
        },
        {
          start: "nomatch",
          label: "No match",
          note: "Nothing is a dead end: the button offers to make a bot with that name.",
          fact: "app",
          bots: 20,
        },
        {
          start: "super",
          label: "With the super agent",
          note: "No super agent exists yet. If one is built, it sits on top, apart from the bots it speaks for.",
          fact: "future",
          bots: 20,
        },
      ],
    },
  ],
  specs: [
    {
      title: "Sizes",
      lines: [
        "Header row sits 8 px below the safe area, 12 px from each side.",
        "Face button 56 px with a 48 px face; menu and search 48 px. All white at 86% with a 12 px blur and a hairline.",
        "A 92 px white fade behind them, so content never runs under the buttons.",
        "Roster: 342 px wide, 12 px under the face with a small notch, 24 px corners, at most 650 px tall, then it scrolls.",
        "Rows 56 px with 40 px faces; captions 12 px; search 44 px; footer buttons 44 px.",
      ],
    },
    {
      title: "Gestures",
      lines: [
        "Tap: the bot’s profile.",
        "Hold 450 ms (the app’s HOLD_MS): Roster. Slide onto a row and let go: switch.",
        "Let go off the rows: Roster stays open for taps. Tap outside or tap the face: close.",
        "Profile at the top of Roster opens the current bot’s profile; Manage opens the list of bots to reorder or hide.",
        "No sideways swipe on the face, because that edge is the system back gesture on both phones.",
      ],
    },
    {
      title: "What the face tells you",
      lines: [
        "The face is the current bot’s sticker, moving with its mood: ripple when working, wave and blue dot when it waits on you, red dot when its last run failed, grey when its host is away, still when ready. All of it comes from the host’s live runs and presence, which the app reads today.",
        "The blue number counts the other bots that wait on you or need help. It disappears at zero.",
        "In Roster those bots get their own group, Need you, right after Recent.",
        "Rows say the state first and the computer second at 7 bots or fewer; above that the computer is the group.",
      ],
    },
    {
      title: "Keyboard and screen readers",
      lines: [
        "The face is one button, read as “Hermes. 1 other bot needs you. Tap for its profile. Hold, or press the menu key, to switch bots.”",
        "Enter or Space: profile. Down arrow, Shift+F10 or the menu key: Roster, with focus on the first row.",
        "In Roster: arrows move, Enter switches, Escape closes and puts focus back on the face. Typing goes straight to search.",
        "VoiceOver and TalkBack get “Switch bot” as a custom action, so nobody has to time a hold.",
        "Desktop keeps Alt+1 to 9 for the first nine bots and Ctrl+K to find any bot.",
      ],
    },
    {
      title: "Motion and touch",
      lines: [
        "Ring: 450 ms, linear. Roster grows from the face in 200 ms; rows follow 24 ms apart.",
        "The row under a sliding finger scales to 102% in 140 ms.",
        "A light tick when Roster opens and a firmer one on the switch. This needs @capacitor/haptics, which the app doesn’t have yet.",
        "After a switch the hub cross-fades and a short note says “Now in Scout’s hub”.",
        "Reduced motion: no ring sweep or grow, Roster just appears, faces stay still.",
      ],
    },
    {
      title: "Edge cases",
      lines: [
        "One bot: the hold still opens, says it’s the only bot and offers New bot, so the gesture is learnt before it matters.",
        "Long names end in an ellipsis; two bots with one name are told apart by their computer.",
        "A computer goes offline: its bots stay, greyed, with when they were last seen. You can still switch and read.",
        "The current bot is removed on another device: Gots moves to the bot you used before and says so.",
        "Tablet and desktop: the same Roster opens from the face at the top of the sidebar, as a popover beside it.",
      ],
    },
  ],
}

export const CHAT: Detail<ChatStart> = {
  title: "Chat, in full",
  intro:
    "Everything today’s chat can do is still here: work rows, approvals, questions, queueing and steering, retries, the queue after a restart. What changes is how it reads. One line says what the bot is doing, plain steps sit one tap under it, and the technical bits one tap under those. Anything that needs you docks where your thumb already is. Every frame is the live prototype, started at a different moment; the one beside this board starts empty of tricks, so you can type and watch a whole reply.",
  rows: [
    {
      title: "An ordinary day",
      frames: [
        {
          start: "empty",
          label: "First open",
          note: "The bot’s sticker and its own empty-chat lines, as today. New: three of them are buttons, and one tap sends one.",
          fact: "app",
        },
        {
          start: "talk",
          label: "Coming back",
          note: "A long job runs as a helper (today’s subagent), shown as a card you can open. New: a chip on the box counts the files this chat holds.",
          fact: "app",
        },
        {
          start: "working",
          label: "Working",
          note: "Today’s work row and status line, with the app’s own rotating words. The sticker under your message is the only new part.",
          fact: "app",
        },
        {
          start: "steps",
          label: "Tap for the steps",
          note: "Today the row lists each call by its tool. Plain sentences for each step need the host to describe its calls, which the plugin doesn’t do yet.",
          fact: "plugin",
        },
      ],
    },
    {
      title: "When Hermes needs you, or you need Hermes",
      frames: [
        {
          start: "approval",
          label: "Asking for an OK",
          note: "Drawn in the composer’s place, as today. The plain sentence is the approval’s own description; the command is one tap away.",
          fact: "today",
        },
        {
          start: "question",
          label: "Asking a question",
          note: "Today’s question card: choices, ticks for several, a page per question, and an answer in your own words.",
          fact: "today",
        },
        {
          start: "busytype",
          label: "Talking while it works",
          note: "Next goes to the host’s queue; Right now is today’s steer. Both exist; the choice on the box edge is new layout only.",
          fact: "today",
        },
        {
          start: "plus",
          label: "The + button",
          note: "Camera, photos and files, then skills (/) and pointing at a session or a bot (@). The model pill stays behind its Developer switch.",
          fact: "today",
        },
      ],
    },
    {
      title: "When things go wrong, and the bigger picture",
      frames: [
        {
          start: "failed",
          label: "Didn’t send",
          note: "The message stays marked “Not sent”, with Retry under it, as today.",
          fact: "today",
        },
        {
          start: "offline",
          label: "Bot offline",
          note: "The app’s away words, “Host unreachable” or “You’re offline”. The app keeps no queue for an unreachable host, so a send fails with Retry.",
          fact: "today",
        },
        {
          start: "actions",
          label: "Hold a message",
          note: "Copy and Read it aloud work today. Make it a thread is new: it opens a new chat with that message quoted.",
          fact: "app",
        },
        {
          start: "super",
          label: "The super agent",
          note: "No super agent exists yet. Asking another bot does: an @mention makes the bot call agent_ask, and the answer comes back here, named.",
          fact: "future",
        },
      ],
    },
  ],
  specs: [
    {
      title: "Sizes",
      lines: [
        "Chat column: 16 px from each side, bot text 16 px on 1.6 lines, your bubbles at most 290 px wide with 22 px corners.",
        "Composer: 52 px tall, 16 px from the sides, 8 px above the places row. The send button is 40 px; everything you tap is at least 44 px.",
        "Work line: 48 px tall, 16 px corners, a hairline instead of a fill so it reads as quieter than the answer.",
        "Docked cards: 12 px from the sides, 24 px corners, 48 px buttons, with the main choice twice as wide as No.",
        "The header from Detail 1 floats over the top with its 92 px fade; the chat starts 80 px down.",
      ],
    },
    {
      title: "A reply, start to finish",
      lines: [
        "Send, and the bot’s sticker appears under your message with one of the app’s rotating words (Untangling, Weighing…).",
        "Each job becomes one line: spinner while it runs, a tick when it’s done, and a summary like “2 steps · tap to see them”.",
        "Words stream in with a caret. The face in the header turns its ring the whole time, so you see it’s working from any place.",
        "Plain-word steps (“Read the backup log”) need the plugin to describe calls. Until then the row names calls as today: “Ran 2 commands, read 1 file”.",
        "A big job runs as a helper (a subagent): a card here, its own sub-thread behind it, and a count on the status line.",
      ],
    },
    {
      title: "Talking while it works",
      lines: [
        "With an empty box, the send button turns into Stop. Stopped work keeps what it did and says how far it got.",
        "Start typing and the choice shows: Next (default, today’s queue) or Right now (today’s /steer). The Steer by default setting flips the default.",
        "Queued messages wait as outlined bubbles marked “Next up”, with Send now and Remove, and go one by one.",
        "A message with a photo can’t go right now (a steer carries text only), so the choice hides Right now when one is attached.",
        "On a keyboard, Esc with an empty box stops; Enter follows the app’s Enter sends setting.",
      ],
    },
    {
      title: "When it needs you",
      lines: [
        "Approvals and questions dock in the composer’s place, so the answer is under your thumb. The chat keeps a blue line pointing down.",
        "The face dot turns blue. Every bot’s waits come from the host’s live runs, so other faces can count them (Detail 1).",
        "Approvals keep today’s four answers: Allow once, Allow in this chat, Always allow, and No. The plain sentence comes first; the command is one tap away.",
        "Questions page through “1 of 2”, tick for several, and always offer “Answer in my own words”.",
        "Once answered, one quiet line records what you said. One that timed out says “No longer waiting”.",
      ],
    },
    {
      title: "When things go wrong",
      lines: [
        "A message that didn’t send stays put, marked “Not sent”, with Retry. A failed run shows the host’s own reason.",
        "Away host: grey face and the app’s own words, “Host unreachable” or “You’re offline”. Sends fail rather than wait, because nothing holds them.",
        "After a server restart, today’s paused queue becomes the same edge note, with one button to let go of the lost message.",
        "The usage limit notice sits on that edge too, so warnings always come from the same place.",
        "Read-only, resolved and archived sessions belong to threads, so they come in Detail 3.",
      ],
    },
    {
      title: "Holding, many bots, and screen readers",
      lines: [
        "Hold any message 450 ms, or right-click: Copy, Read it aloud (the plugin’s speak route), Make it a thread (new, app only).",
        "Future super agent: every reply would carry a 20 px sticker and its bot’s name. It needs new plugin work.",
        "Hand-offs today: agent_ask gets a one-off answer from another bot. That bot keeps no chat of it, so nothing appears in its own list.",
        "The chat is a polite live log, the mood line a status, and each docked card a group named by its question.",
        "Reduced motion stops the spinner, the bobbing sticker and the caret; nothing depends on movement to make sense.",
      ],
    },
  ],
}

export const THREADS: Detail<ThreadsStart> = {
  title: "Threads, in full",
  intro:
    "Threads is one bot’s list: its side chats, the rooms it sits in and its open coding sessions, exactly what the profile’s Threads tab holds today. Today opens on your day with that bot: what needs you, what’s running, what its routines will do later, and what finished. All is the full list by date, with today’s filters, pins, archive and search. Every frame is the live prototype, started at a different moment, and the tag on each says whether it works today, is new in the app, needs plugin work, or is a future idea.",
  rows: [
    {
      title: "Today and All",
      frames: [
        {
          start: "today",
          label: "Today",
          note: "Grouped by what it needs from you, under the date and one summary line, with the routines still to run. The rows and their waits are today’s; this view is new.",
          fact: "app",
        },
        {
          start: "all",
          label: "All",
          note: "Today’s groups by date, Today to the month’s name, and today’s pills. New: the Code pill, and pins drawn as their own band.",
          fact: "app",
        },
        {
          start: "archived",
          label: "Archived",
          note: "The Archived pill, as on today’s chat list. Archiving a chat clears its pin, as it does today.",
          fact: "today",
        },
        {
          start: "search",
          label: "Search",
          note: "Matches a thread’s title and last line, like today’s chat search. Search inside one bot’s list is the only new part.",
          fact: "app",
        },
      ],
    },
    {
      title: "Tidying up",
      frames: [
        {
          start: "select",
          label: "Hold to select",
          note: "Today’s selection mode: Archive, Resolve and Delete, Resolve greyed unless every pick is a session. New: it reaches this list.",
          fact: "app",
        },
        {
          start: "menu",
          label: "One thread’s options",
          note: "Pin, Rename, Mute notifications, Archive, Delete: today’s row actions. A room offers Disband, where its host allows it.",
          fact: "today",
        },
        {
          start: "pinfull",
          label: "Five pins at most",
          note: "The sixth pin is refused with the app’s own sentence. The limit counts pins across the whole app.",
          fact: "today",
        },
        {
          start: "empty",
          label: "No threads yet",
          note: "Today’s empty text, “No threads with Hermes yet.” New: the box under it starts the first one, in place of a button.",
          fact: "app",
        },
      ],
    },
    {
      title: "Opening one, and starting one",
      frames: [
        {
          start: "waiting",
          label: "Waiting on you",
          note: "A session with “2 questions to answer”, the app’s own wait text. The question docks where the box was, as in Detail 2.",
          fact: "today",
        },
        {
          start: "resolved",
          label: "Resolved",
          note: "“This session is resolved.” with Reopen, today’s card. Reopening brings it back into the list.",
          fact: "today",
        },
        {
          start: "readonly",
          label: "Read-only",
          note: "“This session is read-only.” with its reason, today’s card. Nothing can be sent, so there’s no box.",
          fact: "today",
        },
        {
          start: "sending",
          label: "Start one from the list",
          note: "Write and send: today’s app-made chat runs, then Hermes’s own auto-title names it. Starting from the list is new layout.",
          fact: "app",
        },
      ],
    },
  ],
  specs: [
    {
      title: "Sizes",
      lines: [
        "List: 16 px sides, 76 px from the top under the floating header, rows at least 64 px with 18 px corners and 44 px pictures.",
        "Today and All: one 44 px switch with a sliding white pill, never more than two choices.",
        "Today opens on the date and one line that counts what needs you, what is working and what runs later. No timeline.",
        "Group headings: 13 px, with a count, and the blue “Needs you” heading as the only colour.",
        "New thread box: 52 px, 8 px above the places row, hidden while you select.",
      ],
    },
    {
      title: "What Today shows",
      lines: [
        "Needs you: every thread with a live wait, worded by the app’s wait text (“Approve rm -rf node_modules”, “2 questions to answer”).",
        "Working now: running threads with today’s spinner and status line, like “Running bash” or “2 helpers at work”.",
        "Later today: the bot’s routines whose next run (the host’s next_run_at) falls before midnight. Tap one to open it in the profile’s Upcoming tab.",
        "Done today: the rest of today’s threads, unread first in weight, newest on top.",
        "The Threads label in the places row counts waits with a blue badge. All of this is new layout over data the host already gives.",
      ],
    },
    {
      title: "What All shows",
      lines: [
        "The same rows the profile’s Threads tab lists today: side chats (Main is left out), rooms and open coding sessions.",
        "Dates follow the app’s own groups: Today, Yesterday, This Week, This Month, then the month and the year.",
        "Pills: All, Unread, Archived, Chats and Rooms as on today’s chat list, plus Code for sessions (new).",
        "Pins stay pinned across the app and at most five; here they sit in a band above the dates (new).",
        "Resolved and archived sessions leave this list, as they do today.",
      ],
    },
    {
      title: "A row",
      lines: [
        "Picture: a chat bubble, a code mark for a session, or both members’ faces for a room.",
        "Spinner ring while it works, a blue alert while it waits on you, a green tick when a session is ready.",
        "Title, then the last line or the wait. A session adds its project and its pull request’s state.",
        "Unread dot from the read point, a bell when muted, a pin when pinned, as rows have today.",
        "A screen reader hears the kind, the title, the line and “Hold to select” in one label.",
      ],
    },
    {
      title: "Tidying up",
      lines: [
        "Hold a row 450 ms, or right-click, to start selecting. Tap more rows to add them.",
        "Archive, Resolve and Delete work on many at once through the plugin’s existing batch route.",
        "Delete asks once and says it can’t be undone. A room says “Disband this room?” instead.",
        "Archiving a chat moves it under the Archived pill and clears its pin. Unarchive brings it back.",
        "A sixth pin is never refused silently: the app’s own sentence explains the limit.",
      ],
    },
    {
      title: "What this needs, honestly",
      lines: [
        "Works today: every row, wait text, pill, date group, row action, session card and the pin limit.",
        "New in the app: the Today view, routines among threads, the Code pill, the pin band, selection in this list, the box at the bottom.",
        "Needs plugin work: a hand-off by agent_ask leaves no thread in the other bot’s list today. Showing it there would need the host to record it.",
        "Future: a super agent’s combined Threads. Today’s flat Chat list already mixes every bot’s threads, so that is the place to start.",
        "No new plugin route is needed for anything tagged Works today or New in the app.",
      ],
    },
  ],
}

export const PROFILE: Detail<ProfileStart> = {
  title: "The bot profile, in full",
  intro:
    "The profile is where one bot is set up: its face and name, its three files, the models it thinks and hears with, what it can use, how it reaches you, and everything else the app already offers for it. It keeps three labelled tabs, Profile, Upcoming and Browser. Today’s Threads and Approvals tabs move to the Threads place, where Today’s “Needs you” group holds every approval. Every frame is the live prototype, started at a different moment, and the tag on each says whether it works today, is new in the app, needs plugin work, or is a future idea.",
  rows: [
    {
      title: "Who the bot is",
      frames: [
        {
          start: "top",
          label: "The top",
          note: "Today’s face, name, host and presence line. New: labelled tabs in place of five icons, and three “Right now” tiles that open Threads.",
          fact: "app",
        },
        {
          start: "picture",
          label: "Its picture",
          note: "Today the pencil picks from a fixed set of pictures. New: make its Coin, a colour and one of 24 signs, or shuffle.",
          fact: "app",
        },
        {
          start: "rename",
          label: "Rename",
          note: "Inline, with Cancel and Save and a “Renamed” toast, as today. The pencil shows only where the host offers renaming.",
          fact: "today",
        },
        {
          start: "outdated",
          label: "When something’s off",
          note: "Today’s own banners under the top bar: an old plugin, and a bot that is polling instead of streaming.",
          fact: "today",
        },
      ],
    },
    {
      title: "What it runs on",
      frames: [
        {
          start: "middle",
          label: "Skills, voice and keys",
          note: "What it can use, AI Dictation and Providers: today’s rows, titles and wording. A row the host hasn’t got stays hidden.",
          fact: "today",
        },
        {
          start: "bottom",
          label: "Notifications and the rest",
          note: "New: Mute sits in the list, not only behind ⋯, and the Show in Gots switch moves here from Settings › Hosts.",
          fact: "app",
        },
        {
          start: "advanced",
          label: "Advanced settings",
          note: "Every Gots and Hermes page the app has today, with its own subtitle. Coding shows only with the Developer switch on.",
          fact: "today",
        },
        {
          start: "delete",
          label: "Delete, asked once",
          note: "Today’s confirm, “Delete Hermes?”, with today’s sentence for a profile on a Hermes host.",
          fact: "today",
        },
      ],
    },
    {
      title: "Its other tabs",
      frames: [
        {
          start: "upcoming",
          label: "Upcoming",
          note: "Its enabled routines in today’s Daily, Weekly and Monthly groups. New: the count on the tab.",
          fact: "app",
        },
        {
          start: "browser",
          label: "Browser",
          note: "One row per time it opened the browser, newest first, as today. New: the button that opens its browser.",
          fact: "app",
        },
        {
          start: "nobrowser",
          label: "No browser on this host",
          note: "Today’s sentence when the host can’t show a browser. The host’s other answers have their own sentences too.",
          fact: "today",
        },
        {
          start: "file",
          label: "One of its files",
          note: "Soul, User and Memory open as today. Leaving an edit unsaved asks “Discard changes?” first.",
          fact: "today",
        },
      ],
    },
  ],
  specs: [
    {
      title: "Sizes",
      lines: [
        "Face: 120 px circle on the bot’s pale colour, the Coin 104 px inside, a 32 px pencil badge.",
        "Name 26 px semibold, host line 14 px with an 8 px presence dot.",
        "Tabs: one 48 px pill with three labelled 15 px choices and a sliding white thumb.",
        "Rows at least 60 px in 20 px cards, 36 px icon tiles, 16 px titles and 13 px purposes.",
        "Scrolled down, the top bar shows the bot’s 32 px face and name between Back and ⋯.",
      ],
    },
    {
      title: "What moved where",
      lines: [
        "Threads tab: now the Threads place, one tap from anywhere in the bot.",
        "Approvals tab: now Threads Today’s “Needs you” group, with the same wait text. The “Right now” tile counts them here.",
        "Mute notifications: still in ⋯, and now also a switch in Notifications.",
        "Show in Gots: the same switch as Settings › Hosts, now also on the profile. Off reads “Hidden in Gots”.",
        "Picture: the fixed set of pictures becomes the Coin maker.",
      ],
    },
    {
      title: "The Profile tab, top to bottom",
      lines: [
        "Right now: needs you, working now and routines later today, each opening Threads (new).",
        "Who it is: Soul, User and Memory, each with “Not written yet” or the date it changed.",
        "Models: Model and Fallback model, through today’s model picker.",
        "What it can use, AI Dictation and Providers, in today’s wording.",
        "Notifications, then Everything else: Advanced settings, Show in Gots and Delete.",
      ],
    },
    {
      title: "The Coin maker",
      lines: [
        "The same Coin as every other board: a lobed disc in the bot’s colour with a white sign.",
        "12 colours and 24 signs, each a 44 px or larger target with a radio role and a name.",
        "Shuffle also changes the coin’s edge, so two bots with one colour still look different.",
        "The choice is saved where the app keeps the picture today, on the bot’s profile in the app.",
        "The old pictures can stay as a choice for anyone who likes theirs.",
      ],
    },
    {
      title: "Asking first",
      lines: [
        "Delete asks once. A profile says it deletes its data on the Hermes host and can’t be undone.",
        "A linked host says it unlinks with the bots it linked. A local bot says its chats go, its sessions stay.",
        "Hiding a bot asks nothing, since it is one tap back. The toast says its host keeps running it.",
        "Leaving an unsaved file asks “Discard changes?” with Discard and Keep editing.",
        "Renaming with the same name changes nothing and says so.",
      ],
    },
    {
      title: "What this needs, honestly",
      lines: [
        "Works today: every row, page, banner, empty sentence and confirm shown here, and the wording on them.",
        "New in the app: the labelled tabs, the Right now tiles, the Coin maker, Mute and Show in Gots in the list, the browser button and the Upcoming count.",
        "Needs plugin work: nothing in this detail.",
        "Future: a super agent’s profile, with one list of what each member bot can use. It would need the host to say which bots it joins.",
        "No new plugin route is needed for anything shown here.",
      ],
    },
  ],
}

export const MENU: Detail<MenuStart> = {
  title: "The menu and the sidebar, in full",
  intro:
    "Built on the Deck sidebar from the first round. On a tablet or desktop it opens on the bot card, search, the five places with what each is doing, then Today or All threads, Behind the scenes and you. On a phone the drawer is the same sidebar minus the five places, which stay in the row under the box. Every frame says what the app does today and what is new.",
  rows: [
    {
      title: "On a phone",
      frames: [
        {
          start: "closed",
          label: "The menu button",
          note: "Today’s drawer button, in the floating header from Detail 1. The five places stay in the row under the box.",
          fact: "today",
          device: "phone",
        },
        {
          start: "open",
          label: "The menu",
          note: "The sidebar minus the places: the bot card, search in this bot’s hub, Pinned and recent, Behind the scenes, then you.",
          fact: "app",
          device: "phone",
        },
        {
          start: "settings",
          label: "Settings",
          note: "The gear opens Settings as it is today: account, hosts with their bots, Appearance, AI Dictation, Notifications.",
          fact: "today",
          device: "phone",
        },
      ],
    },
    {
      title: "On a desktop",
      frames: [
        {
          start: "full",
          label: "The sidebar",
          note: "Docked at 320 px, as today. The five places show what each is doing, and Today lists this bot’s threads by what you do next.",
          fact: "app",
          device: "desktop",
        },
        {
          start: "all",
          label: "All threads",
          note: "The switch under the places flips to every thread, by week. Today’s app lists sessions in the Chat row instead.",
          fact: "app",
          device: "desktop",
        },
      ],
    },
    {
      title: "Lower down, and when the bot is away",
      frames: [
        {
          start: "backstage",
          label: "Behind the scenes, open",
          note: "Projects, Code, Routines and Rooms fold into one row. The red dot for a failing routine is today’s.",
          fact: "app",
          device: "desktop",
        },
        {
          start: "offline",
          label: "The bot is offline",
          note: "The card goes grey with today’s Offline line. Work that was moving shows as paused until it’s back.",
          fact: "app",
          device: "desktop",
        },
      ],
    },
    {
      title: "Switching bots",
      frames: [
        {
          start: "others",
          label: "Other bots need you",
          note: "A blue count on the card says how many other bots wait on you. Today’s Waiting for input section already gathers them.",
          fact: "app",
          device: "desktop",
        },
        {
          start: "roster",
          label: "Roster from the card",
          note: "Clicking the card opens Roster: this bot’s profile first, then who needs you, then recent bots with today’s Alt+1 to Alt+3.",
          fact: "app",
          device: "desktop",
        },
      ],
    },
    {
      title: "On a tablet",
      frames: [
        {
          start: "rail",
          label: "The rail",
          note: "Today’s 80 px rail, with the places named under their icons. New: a tablet starts here; today one setting starts open everywhere.",
          fact: "app",
          device: "tablet",
        },
        {
          start: "peek",
          label: "Hover a place",
          note: "Today’s peek: after 350 ms a card shows what the place holds. Click the panel button to open the sidebar again.",
          fact: "today",
          device: "tablet",
        },
      ],
    },
    {
      title: "Later",
      frames: [
        {
          start: "desktop-super",
          label: "A super agent",
          note: "Everyone on the card, and each thread wears the face of the bot doing it. The host can’t combine bots’ hubs yet.",
          fact: "future",
          device: "desktop",
        },
        {
          start: "phone-super",
          label: "The same, on a phone",
          note: "Pinned and recent work from every bot, each row with its bot’s face.",
          fact: "future",
          device: "phone",
        },
      ],
    },
  ],
  specs: [
    {
      title: "Sizes",
      lines: [
        "Drawer: 320 px, never more than 85% of the screen, sliding over a dimmed chat, as today.",
        "Docked sidebar: 320 px. Rail: 80 px. Both are today’s sizes.",
        "Bot card: 56 px with a 44 px Coin. Places: 44 px rows. Threads: 48 px rows.",
        "Tablets start on the rail and desktops open. Today one collapse setting starts open everywhere.",
        "Rail peeks: in after 350 ms on hover or focus, 75 ms to appear, as today.",
      ],
    },
    {
      title: "Top to bottom",
      lines: [
        "The bot card. Click or tap it for Roster, whose first row is the bot’s profile.",
        "Search or go anywhere, Ctrl K. On a phone it searches this bot’s hub.",
        "The five places, each with one live line: “1 needs you”, a count, Reading, Record.",
        "Today or All threads, grouped by what you do next. On a phone these live in Threads.",
        "Behind the scenes, folded to one row, then you and the collapse button.",
      ],
    },
    {
      title: "What’s already in the app",
      lines: [
        "The drawer, the docked sidebar, the 80 px rail, its 350 ms peek and the collapse setting.",
        "Waiting for input across every bot, Offline on a bot, the red dot on a failing routine.",
        "Chat, Canvas, Research and Meetings screens, rooms, projects, code sessions and routines.",
        "Alt+1 to Alt+9 for bots, and Settings exactly as it is.",
        "Research reports its stage (scope, brief, reading), which the ring and the Reading line show.",
      ],
    },
    {
      title: "What changes",
      lines: [
        "Nine feature rows become five places and one Behind the scenes row.",
        "The bot card replaces the Gots wordmark and the Bots section; Roster takes the bot list.",
        "Today’s Waiting for input becomes the blue count and the Needs you group.",
        "Search or go anywhere is new: the app has no Ctrl K search today.",
        "Rooms get a row; today they only show in the Home tree.",
      ],
    },
    {
      title: "Many bots",
      lines: [
        "The sidebar never lists bots, so 3 or 30 bots keep it the same length.",
        "Roster opens from the card: profile, Need you, three recent bots with Alt keys, then All bots with search.",
        "The blue count on the card is the only place other bots show, so it stays calm.",
        "A bot switched off in Settings › Hosts is in no list, as today.",
        "Today’s Edit sidebar (move, hide, Reset, synced) can keep working on the five places.",
      ],
    },
    {
      title: "What this needs, honestly",
      lines: [
        "Works today: the drawer, sizes, rail, peek, Settings, waits, offline and the routine dot.",
        "New in the app: the bot card and its Roster, the five places with live lines, Today and All here, Behind the scenes, search, the tablet starting on the rail.",
        "Needs plugin work: nothing in this detail.",
        "Future: a super agent that joins bots’ hubs. The host can’t do that yet.",
        "No new plugin route is needed for anything shown here.",
      ],
    },
  ],
}

/** One frame of a detail, by the moment it starts at. */
export function frameOf<S extends string>(detail: Detail<S>, start: NoInfer<S>): FrameSpec<S> {
  for (const row of detail.rows) {
    const found = row.frames.find((f) => f.start === start)
    if (found) return found
  }
  throw new Error(`${detail.title} has no frame that starts at ${start}`)
}
