/**
 * The detail boards, as the canvas wrote them: each frame with the moment it starts in, what it
 * shows and how true it is today, then the board's spec cards. The stories read their notes and tags
 * from here, so a story cannot drift from what the board says about it.
 *
 * A board drew some moments once on each of several devices. Storybook draws a moment once, at
 * whatever width its Viewport toolbar sets (`responsive.tsx`), so `momentsOf` gathers a board's
 * frames into one moment per start, keeping each device's own note.
 */
import type { ChatStart } from "./chat-seed"
import type { CodeStart } from "./code-screen"
import type { Fact } from "./facts"
import type { HeaderStart } from "./header-roster-screen"
import type { MeetingsStart } from "./meetings-screen"
import type { MenuStart } from "./menu-screen"
import type { ProfileStart } from "./profile-screen"
import type { ProjectsStart } from "./projects-screen"
import type { ResearchStart } from "./research-screen"
import type { Device } from "./responsive"
import type { RoutinesStart } from "./routines-screen"
import type { ThreadsStart } from "./threads-screen"

export interface FrameSpec<S extends string = string> {
  /** The moment the frame starts in: a story's name and the screen's `start`, typed by its screen. */
  start: S
  label: string
  note: string
  fact: Fact
  /** The device the board drew this frame on, for the boards that draw more than the phone. */
  device?: Device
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
          note: "Search on top, then Recent, then every bot that needs you, then each host A to Z, as the app’s bot lists head them today. Offline bots stay, greyed.",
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
        "The face is the current bot’s sticker, moving with its mood: ripple when working, wave and blue dot when it waits on you, red dot when its last run failed, grey when its host is offline, still when ready. All of it comes from the host’s live runs and presence, which the app reads today.",
        "The blue number counts the other bots that wait on you or need help. It disappears at zero.",
        "In Roster those bots get their own group, Needs you, right after Recent.",
        "Rows say the state first and the host second at 7 bots or fewer; above that the host is the group.",
      ],
    },
    {
      title: "Keyboard and screen readers",
      lines: [
        "The face is one button, read as “Hermes. 1 other bot needs you. Tap for its profile. Hold, or press the menu key, to switch bots.”",
        "Enter or Space: profile. Down arrow, Shift+F10 or the menu key: Roster, with focus on the first row.",
        "In Roster: arrows move, Enter switches, Escape closes and puts focus back on the face. Typing goes straight to search.",
        "VoiceOver and TalkBack get “Switch bots” as a custom action, so nobody has to time a hold.",
        "Desktop keeps Alt+1 to 9 for the first nine bots and Ctrl+K to find any bot.",
      ],
    },
    {
      title: "Motion and touch",
      lines: [
        "Ring: 450 ms, linear. Roster grows from the face in 200 ms; rows follow 24 ms apart.",
        "The row under a sliding finger scales to 102% in 140 ms.",
        "A light tick when Roster opens and a firmer one on the switch. This needs @capacitor/haptics, which the app doesn’t have yet.",
        "After a switch the screen cross-fades and a short note says “Switched to Scout”.",
        "Reduced motion: no ring sweep or grow, Roster just appears, faces stay still.",
      ],
    },
    {
      title: "Edge cases",
      lines: [
        "One bot: the hold still opens, says it’s the only bot and offers New bot, so the gesture is learnt before it matters.",
        "Long names end in an ellipsis; two bots with one name are told apart by their host.",
        "A host goes offline: its bots stay, greyed, with when they were last seen. You can still switch and read.",
        "The current bot is removed on another device: Gots moves to the bot you used before and says so.",
        "Tablet and desktop: the same Roster opens from the face at the top of the sidebar, as a popover beside it.",
      ],
    },
  ],
}

export const CHAT: Detail<ChatStart> = {
  title: "Chat, in full",
  intro:
    "Everything today’s chat does stays: work rows, approvals, questions, queueing and steering, retries, the queue after a restart. What changes is how it reads: one line says what the bot is doing, plain steps sit one tap under it, the technical bits one tap under those. Anything that needs you docks under your thumb. Each frame is the live prototype at a different moment; the one beside this board starts empty, so you can type and watch a whole reply.",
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
          note: "The message stays marked “Not sent”, with Try again under it, as today.",
          fact: "today",
        },
        {
          start: "offline",
          label: "Bot offline",
          note: "Grey face and “Hermes is offline”, or “You’re offline” for your phone. The app keeps no queue for an offline host, so a send fails with Try again.",
          fact: "today",
        },
        {
          start: "actions",
          label: "Hold a message",
          note: "Copy and Read it aloud work today. Make it a thread is new: it opens a new thread with that message quoted.",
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
        "Docked cards: 12 px from the sides, 24 px corners, 48 px buttons, with the main choice twice as wide as Don’t allow.",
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
        "Approvals keep today’s four answers: Allow once, Allow in this chat, Always allow, and Don’t allow. The plain sentence comes first; the command is one tap away.",
        "Questions page through “1 of 2”, tick for several, and always offer “Answer in my own words”.",
        "Once answered, one quiet line records what you said. One that timed out says “No longer waiting”.",
      ],
    },
    {
      title: "When things go wrong",
      lines: [
        "A message that didn’t send stays put, marked “Not sent”, with Try again. A failed run shows the host’s own reason.",
        "Offline host: grey face and “Hermes is offline”, or “You’re offline” for your phone. Sends fail rather than wait, because nothing holds them.",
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
    "Threads is one bot’s list: its side chats, the rooms it sits in and its open coding sessions, exactly what the profile’s Threads tab holds today. Today opens on your day with that bot: what needs you, what’s running, what its routines will do later, and what finished. All is the full list by date, with today’s filters, pins, archive and search. Each frame is the live prototype at a different moment; its tag says whether it works today, is new in the app, needs plugin work, or is a future idea.",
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
          note: "Today’s empty text, “No threads with Hermes yet”. New: the box under it starts the first one, in place of a button.",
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
        "Dates follow the app’s own groups: Today, Yesterday, This week, This month, then the month and the year.",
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
    "Where one bot is set up: its face and name, its three files, the models it thinks and hears with, what it can use, how it reaches you, and everything else the app offers for it. Three labelled tabs: Profile, Upcoming and Browser. Today’s Threads and Approvals tabs move to the Threads place, where Today’s “Needs you” group holds every approval. Each frame is the live prototype at a different moment; its tag says whether it works today, is new in the app, needs plugin work, or is a future idea.",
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
          note: "What it can use, Dictation and Providers: today’s rows, in plainer words. A row the host hasn’t got stays hidden.",
          fact: "today",
        },
        {
          start: "bottom",
          label: "Notifications and the rest",
          note: "New: Mute sits in the list, not only behind ⋯, and the Show in Gots switch from Settings › Hosts is here too.",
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
          note: "Today’s confirm, “Delete Hermes?”, with the sentence for a bot on a Hermes host.",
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
        "What it can use, Dictation and Providers, with today’s rows.",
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
        "Delete asks once. A bot on a Hermes host says its data there is deleted too, and it can’t be undone.",
        "A linked host says it unlinks with the bots it linked. A local bot says its chats go, its sessions stay.",
        "Hiding a bot asks nothing, since it is one tap back. The toast says its host keeps running it.",
        "Leaving an unsaved file asks “Discard changes?” with Discard and Keep editing.",
        "Renaming with the same name changes nothing and says so.",
      ],
    },
    {
      title: "What this needs, honestly",
      lines: [
        "Works today: every row, page, banner, empty sentence and confirm shown here.",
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
    "Built on the Deck sidebar from the first round. On a tablet or desktop it opens on the bot card, search, the five places with what each is doing, then Today or All threads. Workshop (projects, code, routines, rooms) is pinned at the bottom, above you. On a phone the drawer is the same sidebar minus the five places, which stay in the row under the box. Every frame says what the app does today and what is new.",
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
          note: "The sidebar minus the places: the bot card, search for this bot, Pinned and recent, then Workshop pinned at the bottom, above you.",
          fact: "app",
          device: "phone",
        },
        {
          start: "settings",
          label: "Settings",
          note: "The gear opens Settings as it is today: account, hosts with their bots, Appearance, Dictation, Notifications.",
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
      title: "Workshop, and when the bot is offline",
      frames: [
        {
          start: "workshop",
          label: "Workshop on the rail",
          note: "The square at the bottom opens Projects, Code, Routines and Rooms. The red dot for a failing routine is today’s.",
          fact: "app",
          device: "tablet",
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
        "Search or go anywhere, Ctrl K. On a phone it searches only this bot.",
        "The five places, each with one live line: “1 needs you”, a count, Reading, Record.",
        "Today or All threads, grouped by what you do next. On a phone these live in Threads.",
        "Workshop, pinned at the bottom: Projects, Code, Routines, Rooms. Then you and the collapse button.",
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
        "Nine feature rows become five places and a pinned Workshop.",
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
        "Roster opens from the card: profile, Needs you, three recent bots with Alt keys, then All bots with search.",
        "The blue count on the card is the only place other bots show, so it stays calm.",
        "A bot switched off in Settings › Hosts is in no list, as today.",
        "Today’s Edit sidebar (move, hide, Reset, synced) can keep working on the five places.",
      ],
    },
    {
      title: "What this needs, honestly",
      lines: [
        "Works today: the drawer, sizes, rail, peek, Settings, waits, offline and the routine dot.",
        "New in the app: the bot card and its Roster, the five places with live lines, Today and All here, the pinned Workshop, search, the tablet starting on the rail.",
        "Needs plugin work: nothing in this detail.",
        "Future: a super agent that joins bots’ hubs. The host can’t do that yet.",
        "No new plugin route is needed for anything shown here.",
      ],
    },
  ],
}

/*
 * Workshop: the three boards that rethink Projects, Code and Routines. Each frame names its
 * device, since a board draws the same moment on a phone and on a desktop.
 */
export const PROJECTS: Detail<ProjectsStart> = {
  title: "Projects, rethought as one board",
  intro:
    "A project is where your bot builds things for you. Home is a gallery that shows which projects need you. Each project opens as one board, from what needs you to what’s done, with to-dos from meetings and GitHub waiting in To do. You ask for more in the box at the bottom. Every frame says whether it works today, is new in the app, needs plugin work, or is for later.",
  rows: [
    {
      title: "On a phone",
      frames: [
        {
          start: "home",
          label: "Projects",
          note: "One card per project, with what needs you, what’s running and what’s left. Cards that need you get a blue edge. Pinned comes first, as today.",
          fact: "app",
          device: "phone",
        },
        {
          start: "project",
          label: "One project",
          note: "Name, goal and repositories on top, then what it made lately, then the four lanes stacked. Tap the name to edit it.",
          fact: "app",
          device: "phone",
        },
        {
          start: "todo",
          label: "Just the To do lane",
          note: "The chips under the hero show one lane at a time. To do holds meeting action items and GitHub issues marked ready for the bot.",
          fact: "app",
          device: "phone",
        },
        {
          start: "new",
          label: "New project",
          note: "Today’s fields: name, goal and repositories from your GitHub. The line under the name says which server keeps it and who else sees it.",
          fact: "today",
          device: "phone",
        },
      ],
    },
    {
      title: "On a desktop",
      frames: [
        {
          start: "home",
          label: "Projects",
          note: "Three columns. The first line counts what needs you across every project, and the dashed card makes a new one.",
          fact: "app",
          device: "desktop",
        },
        {
          start: "project",
          label: "The board",
          note: "Four lanes side by side: Needs you, Working, To do and Done. Each scrolls on its own. Today these are a Sessions, Library and Pull requests tab.",
          fact: "app",
          device: "desktop",
        },
      ],
    },
    {
      title: "Moving work along",
      frames: [
        {
          start: "merged",
          label: "Merge from the board",
          note: "After Merge on a card in Needs you: the card moves to Done as “Merged #212 just now”, and its session closes by itself. The app and plugin can’t merge yet. Closing the session after a merge works today.",
          fact: "plugin",
          device: "desktop",
        },
        {
          start: "started",
          label: "Start from To do",
          note: "Start, or a message in the box, opens a session in this project and the card moves to Working. In Meetings today, an item’s Start a session opens a draft session in its project.",
          fact: "app",
          device: "desktop",
        },
      ],
    },
    {
      title: "On a tablet",
      frames: [
        {
          start: "project",
          label: "The board on the rail",
          note: "The same four lanes next to the 80 px rail.",
          fact: "app",
          device: "tablet",
        },
        {
          start: "files",
          label: "All files",
          note: "Today’s Library as a sheet: what the bot filed, by piece of work, opened in the previewer. Code changes stay in their pull requests.",
          fact: "today",
          device: "tablet",
        },
      ],
    },
    {
      title: "Making a project",
      frames: [
        {
          start: "new",
          label: "New project",
          note: "Same fields as today’s New project, in a sheet over the gallery.",
          fact: "today",
          device: "desktop",
        },
        {
          start: "cloning",
          label: "While it clones",
          note: "Today’s “Cloning 1 of 2” and Cancel, on the card itself. It opens once its repositories are in.",
          fact: "today",
          device: "desktop",
        },
      ],
    },
    {
      title: "Settings and cost",
      frames: [
        {
          start: "menu",
          label: "The … menu",
          note: "Today’s Usage, Edit, Pin, Archive and Delete. Delete still asks first.",
          fact: "today",
          device: "desktop",
        },
        {
          start: "usage",
          label: "Usage",
          note: "Today’s totals, the input, output and cache split, and cost per session.",
          fact: "today",
          device: "desktop",
        },
      ],
    },
    {
      title: "Empty, and later",
      frames: [
        {
          start: "empty",
          label: "No projects yet",
          note: "One plain sentence on what a project is, and one button.",
          fact: "app",
          device: "desktop",
        },
        {
          start: "super",
          label: "A super agent",
          note: "Every server’s projects, grouped by server, each card wearing the face of the bot that worked on it last. The host can’t join bots’ chats yet.",
          fact: "future",
          device: "desktop",
        },
      ],
    },
  ],
  specs: [
    {
      title: "Sizes",
      lines: [
        "Gallery: 1 column on a phone, 2 on a tablet, 3 on a desktop, 12 px apart.",
        "Project card: 24 px corners, a 52 px letter Coin and up to three status pills.",
        "Board: four 20 px-cornered lanes on a tablet or desktop. On a phone they stack, with lane chips.",
        "Cards in a lane: 18 px corners. Buttons are 34 px pills. Ticks are 32 px.",
        "The box at the bottom: 56 px high, at most 720 px wide.",
      ],
    },
    {
      title: "The board, top to bottom",
      lines: [
        "The project: name, goal and repositories. Tap it to edit.",
        "Made lately: the last three files the bot filed, then All files.",
        "Needs you: a plan to read, failed checks, a pull request ready to merge.",
        "Working: what’s running and with how many helpers. Resting sessions fade.",
        "To do, then Done for this week. The box starts a new session here.",
      ],
    },
    {
      title: "What’s already in the app or plugin",
      lines: [
        "Projects on a host, shared by the bots on that server. Pin, Archive, Delete and the All and Archived filters.",
        "Cloning status with Cancel and Try again. Sessions sorted by Waiting for input, Running and Idle.",
        "Pull requests with checks running, failing, draft, merged and closed. A session closes by itself when its pull request merges.",
        "Library, Usage, and meeting action items with owner, time and Start a session.",
        "GitHub issues marked ready-for-agent, picked up by themselves, behind the Developer switch.",
      ],
    },
    {
      title: "What changes",
      lines: [
        "The list becomes a gallery, and each card says what needs you.",
        "Sessions, Library and Pull requests tabs become one board. All files keeps the Library.",
        "Meeting action items and ready GitHub issues show in the project, not only in Meetings and AFK.",
        "Picking up issues by itself moves out from the Developer switch to a switch on To do.",
        "Today’s list mixes every server’s projects. Here the home shows one server, and says so.",
      ],
    },
    {
      title: "Where tasks fit",
      lines: [
        "The To do lane is your tasks idea, for one project: meeting action items and GitHub issues.",
        "Ticking an item off works on this device only. Keeping it needs a done flag in the plugin.",
        "A bot’s own to-do list in a chat is already in the plugin, from its todo_list tool.",
        "A tasks place across every project and chat stays for later, as you said.",
      ],
    },
    {
      title: "What this needs, honestly",
      lines: [
        "Works today: projects, cloning, Library, Usage, pull request states, the … menu, action items, auto-closing on merge.",
        "New in the app: the gallery, the board, Made lately, To do in the project, the box that starts a session.",
        "Needs plugin work: Merge, a done flag for action items, and the live words (“Running the tests”) on board cards.",
        "Future: a super agent that shows every server’s projects.",
      ],
    },
  ],
}

export const CODE: Detail<CodeStart> = {
  title: "Code, rethought as a workbench",
  intro:
    "Code is where your bot writes software for you. Home sorts every coding session by what it needs from you: answer it, watch it, merge it, or let it rest. Commands to allow and questions can be answered right from the list. Inside a session, the chat sits next to the work: its steps, changed files, helpers and pull request. Every frame says whether it works today, is new in the app, needs plugin work, or is for later.",
  rows: [
    {
      title: "On a phone",
      frames: [
        {
          start: "home",
          label: "Code",
          note: "Four bands: Needs you, Working, Ready to merge and Resting. A command to allow or a question gets its answer buttons right on the card.",
          fact: "app",
          device: "phone",
        },
        {
          start: "approval",
          label: "A command to allow",
          note: "Today’s Once, This session, Always and Deny, in the box’s place. The command shows in full, in the code font.",
          fact: "today",
          device: "phone",
        },
        {
          start: "work",
          label: "The work sheet",
          note: "The strip above the box opens the work: steps from the bot’s own to-do list, files changed, helpers and what it made.",
          fact: "app",
          device: "phone",
        },
        {
          start: "plan",
          label: "A plan to read",
          note: "Today’s plan card: Start on Auto, Start with Accept edits, or Keep planning.",
          fact: "today",
          device: "phone",
        },
      ],
    },
    {
      title: "On a desktop",
      frames: [
        {
          start: "home",
          label: "Code",
          note: "Bands across the page. Working tiles show a ring for steps done, the step it’s on now, helpers, and lines added and removed so far.",
          fact: "app",
          device: "desktop",
        },
        {
          start: "session",
          label: "A session at work",
          note: "The chat on the left and the work on the right. Tap a file to see what changed in it. The ring and the steps come from the to-do list the plugin already keeps.",
          fact: "app",
          device: "desktop",
        },
      ],
    },
    {
      title: "When a session waits on you",
      frames: [
        {
          start: "question",
          label: "A question",
          note: "Today’s question card, with its choices as buttons. You can also type an answer of your own.",
          fact: "today",
          device: "desktop",
        },
        {
          start: "approval",
          label: "A command, after a failed check",
          note: "Hermes asks to run the tests again. The pull request pill is red because a check failed, and opens it on GitHub, as today. The work panel says which check.",
          fact: "today",
          device: "desktop",
        },
      ],
    },
    {
      title: "On a tablet",
      frames: [
        {
          start: "session",
          label: "The work beside the chat",
          note: "The same work panel, 300 px wide, next to the 80 px rail.",
          fact: "app",
          device: "tablet",
        },
        {
          start: "ready",
          label: "Ready to merge",
          note: "A session whose pull request passed its checks offers Merge. The app and plugin can’t merge yet. Closing the session after a merge works today.",
          fact: "plugin",
          device: "tablet",
        },
      ],
    },
    {
      title: "Starting and finishing",
      frames: [
        {
          start: "started",
          label: "Start from the home",
          note: "Pick a project on the pill, say what to build, and a new tile rises into Working. Today the same start lives on its own New session screen.",
          fact: "app",
          device: "desktop",
        },
        {
          start: "finish",
          label: "Finish",
          note: "Resolve keeps the branch and pull request. Discard closes the pull request, deletes the branch and removes the copies, and keeps a copy with unpushed work. Both work today.",
          fact: "today",
          device: "desktop",
        },
      ],
    },
    {
      title: "Empty, and later",
      frames: [
        {
          start: "empty",
          label: "No sessions yet",
          note: "One plain sentence on what a session is, and the box to start one.",
          fact: "app",
          device: "desktop",
        },
        {
          start: "super",
          label: "A super agent",
          note: "Every bot’s coding sessions in one place, each tile wearing the face of the bot doing it. The host can’t join bots’ chats yet.",
          fact: "future",
          device: "desktop",
        },
      ],
    },
  ],
  specs: [
    {
      title: "Sizes",
      lines: [
        "Bands: 1 column on a phone, 2 on a tablet, 3 on a desktop, 12 px apart.",
        "Needs you cards: 24 px corners and a blue edge. Answer buttons are 36 px pills.",
        "Working tiles: a 52 px ring for the steps, the step it’s on, then small pills.",
        "Work panel: 340 px on a desktop, 300 px on a tablet, a sheet on a phone.",
        "Code text, commands, branches and line counts use JetBrains Mono.",
      ],
    },
    {
      title: "A session, top to bottom",
      lines: [
        "Header: back to Code, the bot’s face, the title, project and branch, then Finish.",
        "The chat: what you asked, what the bot says, and each tool call with its lines added and removed.",
        "The box: mode, the pull request pill, and Send, which turns into Stop while it works.",
        "In the box’s place, when it waits: the plan, the command to allow, or the question.",
        "Beside it: Steps, Changes, Helpers, Pull request and Made.",
      ],
    },
    {
      title: "What’s already in the app or plugin",
      lines: [
        "Sessions across projects with Waiting, Running, Idle, Pinned and Resolved. Archive, Resolve and Delete.",
        "Plan, Accept edits and Auto. The plan card, the approval card and the question card.",
        "The bot’s to-do list with its progress, helpers that can be stopped, and Stop for the whole turn.",
        "Lines added and removed per tool call. The pull request pill with its checks. Outputs it made.",
        "Discard closes the pull request, deletes the branch and keeps unpushed work. A session closes when its pull request merges.",
      ],
    },
    {
      title: "What changes",
      lines: [
        "The Code list is hidden by default behind a Developer switch. Here it’s a place of its own.",
        "Sections become four bands, and the list answers commands and questions in place.",
        "Working tiles show the step it’s on, read from the to-do list, not only a spinner.",
        "The to-do list, helpers, changes and pull request move out of popups into one work panel.",
        "The New session screen folds into the box at the bottom of the home.",
      ],
    },
    {
      title: "Where tasks fit",
      lines: [
        "Steps is your idea of seeing the bot’s current to-do in a chat. The plugin already keeps that list.",
        "It shows on the tile as a ring and the step it’s on, and in full in the work panel.",
        "Tasks from meeting recordings live in each project’s To do lane, as in the Projects design.",
        "A tasks place across every project and chat stays for later, as you said.",
      ],
    },
    {
      title: "What this needs, honestly",
      lines: [
        "Works today: modes, the plan, approval and question cards, stop, helpers, the pull request pill, Resolve and Discard.",
        "New in the app: the bands, answering from the list, the step on each tile, the work panel, starting from the home.",
        "Needs plugin work: Merge, and the whole diff of a branch against main.",
        "Future: a super agent that shows every bot’s sessions together.",
      ],
    },
  ],
}

export const ROUTINES: Detail<RoutinesStart> = {
  title: "Routines, rethought as a day planner",
  intro:
    "Routines are what your bot does on its own, on a schedule. The home answers two questions first: is anything broken, and what runs next. A failing routine shows the host’s own error, with a way to ask the bot to fix it. The next one is shown big, with what it said last time. Everything else follows by when it runs. Ask for a new routine in plain words, or fill the form yourself. Every frame says whether it works today, is new in the app, needs plugin work, or is for later.",
  rows: [
    {
      title: "On a phone",
      frames: [
        {
          start: "home",
          label: "Routines",
          note: "Needs you first, then the next routine, big, with what it said last time. Then Running now, Later today, Coming up and Paused.",
          fact: "app",
          device: "phone",
        },
        {
          start: "failing",
          label: "A failing routine",
          note: "The host’s own error in the code font, Ask Hermes to fix it, and Run again. Today shows the same error and failure count.",
          fact: "app",
          device: "phone",
        },
        {
          start: "run",
          label: "One run",
          note: "The run read back as it happened: what it was asked, what it did, what it said. Read only, as today.",
          fact: "today",
          device: "phone",
        },
        {
          start: "new",
          label: "Set it up yourself",
          note: "Today’s form with its five fields: name, what it does, when, where the answer lands, and skills. The schedule choices are today’s.",
          fact: "today",
          device: "phone",
        },
      ],
    },
    {
      title: "On a desktop",
      frames: [
        {
          start: "home",
          label: "Routines",
          note: "Fail cards in two columns, and the next routine as a wide card. Each row has its time on the left and its last 8 runs on the right.",
          fact: "app",
          device: "desktop",
        },
        {
          start: "routine",
          label: "One routine",
          note: "What it said last time comes first. Then its runs, the next run, and what it does. Skip the next run needs the plugin.",
          fact: "app",
          device: "desktop",
        },
      ],
    },
    {
      title: "While it runs, and when it breaks",
      frames: [
        {
          start: "running",
          label: "Running now",
          note: "Run now and the running state work today. The answer lands in Hermes’s chats, as it does now.",
          fact: "today",
          device: "desktop",
        },
        {
          start: "failing",
          label: "Failed 3 times in a row",
          note: "Today’s failure words and error. Ask Hermes to fix it opens a chat with the error already in your message.",
          fact: "app",
          device: "desktop",
        },
      ],
    },
    {
      title: "On a tablet",
      frames: [
        {
          start: "routine",
          label: "One routine",
          note: "Two columns next to the 80 px rail: what it said and its runs, then the next run and what it does.",
          fact: "app",
          device: "tablet",
        },
        {
          start: "edit",
          label: "Edit",
          note: "The same form, filled in. Saving uses the plugin’s edit route, as today.",
          fact: "today",
          device: "tablet",
        },
      ],
    },
    {
      title: "Asking for one, and taking one away",
      frames: [
        {
          start: "started",
          label: "Ask in plain words",
          note: "Type what and when, and Hermes sets it up with the routine tool it already uses in chat. The row shows Setting up until it appears.",
          fact: "app",
          device: "desktop",
        },
        {
          start: "delete",
          label: "Delete",
          note: "Today’s question: its run history goes with it.",
          fact: "today",
          device: "desktop",
        },
      ],
    },
    {
      title: "Empty, and later",
      frames: [
        {
          start: "empty",
          label: "No routines yet",
          note: "One plain sentence on what a routine is, and the box to ask for one.",
          fact: "app",
          device: "desktop",
        },
        {
          start: "super",
          label: "Everyone’s routines",
          note: "Every bot’s routines in one list, each row named with its bot. Today’s list already merges every enabled bot. One box that picks the bot is for later.",
          fact: "today",
          device: "desktop",
        },
      ],
    },
  ],
  specs: [
    {
      title: "Sizes",
      lines: [
        "Next up card: the time in 64 px type on a desktop and 56 px on a phone.",
        "Fail cards: 24 px corners with a red edge. Buttons are 38 px pills.",
        "Rows: a 76 px time column, then the title, schedule and the last 8 runs.",
        "Run strip: the last 24 runs, green for done and red for failed. Tap one to open it.",
        "Errors, skills and cron expressions use JetBrains Mono.",
      ],
    },
    {
      title: "One routine, top to bottom",
      lines: [
        "Header: back to Routines, the bot’s face, the name and schedule, Run now, and More.",
        "If it’s failing: the error, Ask Hermes to fix it, and Run again.",
        "Last time: what it said, and Open this run.",
        "Runs: the 24 run strip, then the last six runs by day.",
        "Beside it: Next run with Skip, then what it does, when, where it lands and skills.",
      ],
    },
    {
      title: "What’s already in the app or plugin",
      lines: [
        "Every enabled bot’s routines in one list, sorted as failing, up next and paused.",
        "Run now, Pause, Resume, Edit and Delete. The five field form with today’s schedule choices.",
        "The failure words, the host’s error, a 24 run history and each run’s transcript.",
        "A push when a routine fails or runs, and a dot in the sidebar while one is failing.",
        "Hermes can make and change routines in a chat with its routine tool.",
      ],
    },
    {
      title: "What changes",
      lines: [
        "Health groups and filters become a day plan: needs you, next up, later today, coming up, paused.",
        "The next routine is shown big, with what it said last time, read from its last run.",
        "Filters by health become chips by how often it runs, like the bot profile’s groups.",
        "Ask Hermes to fix it hands the error to a chat, so you don’t copy it yourself.",
        "A box on the home asks Hermes for a new routine in plain words. The form stays one tap away.",
      ],
    },
    {
      title: "Where tasks fit",
      lines: [
        "A routine is a task that repeats, so tasks from meetings could become routines later.",
        "A failing routine could show up in a tasks place across chats, as something that needs you.",
        "For now, Needs you is the routines part of that idea.",
      ],
    },
    {
      title: "What this needs, honestly",
      lines: [
        "Works today: the merged list, run now, pause, edit, delete, the form, runs and their transcripts, pushes.",
        "New in the app: the day plan, the next up card with its last answer, Ask to fix it, asking for one from the box.",
        "Needs plugin work: skip the next run. The plugin can pause and resume, but not skip one run.",
        "Future: one box that picks the right bot for a new routine.",
      ],
    },
  ],
}

/*
 * Two of the places, Meetings and Research, rethought in the same spirit as Workshop. Each
 * frame names its device, as theirs do.
 */
export const MEETINGS: Detail<MeetingsStart> = {
  title: "Meetings, rethought around what came out of them",
  intro:
    "Meetings is where your bot listens and writes things up. The page opens on one big Record button, then what’s being written up, then every to-do from every meeting in one list. A meeting opens on its summary and a strip of how it went, topic by topic, with each decision, to-do and open question pinned where it was said. Ask about it from the bottom, as in a chat. Recording is full screen, with the bot’s face breathing while it listens. Every frame says whether it works today, is new in the app, needs plugin work, or is for later.",
  rows: [
    {
      title: "On a phone",
      frames: [
        {
          start: "home",
          label: "Meetings",
          note: "One big Record button, then what’s being written up, then every to-do from every meeting, then the meetings by week. Today the list is one list with a New meeting popup.",
          fact: "app",
          device: "phone",
        },
        {
          start: "meeting",
          label: "One meeting",
          note: "The summary first, then how it went, then Decided, To do and Left open, each with the time it was said. Today’s recap has the same parts.",
          fact: "app",
          device: "phone",
        },
        {
          start: "recording",
          label: "Recording",
          note: "Full screen, the bot’s face breathing while it listens, a big clock, Pause and End meeting. Today records full screen the same way, up to 3 hours.",
          fact: "today",
          device: "phone",
        },
        {
          start: "ask",
          label: "Ask about it",
          note: "The three suggestions are today’s. Answers come from the transcript, with the times they rest on, and stay with the meeting.",
          fact: "today",
          device: "phone",
        },
      ],
    },
    {
      title: "On a desktop",
      frames: [
        {
          start: "home",
          label: "Meetings",
          note: "Record across the top, in-progress cards side by side, one to-do list across meetings, and meeting cards with their topic strip and tally.",
          fact: "app",
          device: "desktop",
        },
        {
          start: "meeting",
          label: "One meeting",
          note: "Moments sit on the strip where they were said. Topics and the transcript sit beside it. Start on a to-do opens a Code session in the meeting’s project, as today.",
          fact: "app",
          device: "desktop",
        },
      ],
    },
    {
      title: "Being written up, and when it stops",
      frames: [
        {
          start: "working",
          label: "Transcribing",
          note: "Today’s steps and its “3 of 9” count, drawn as a stepper. It carries on with the app closed, and a push says when the notes are ready.",
          fact: "today",
          device: "desktop",
        },
        {
          start: "failed",
          label: "It stopped",
          note: "The host’s own words and Try again, which keeps the parts already transcribed. Both work today.",
          fact: "today",
          device: "desktop",
        },
      ],
    },
    {
      title: "On a tablet",
      frames: [
        {
          start: "topic",
          label: "One topic",
          note: "Its summary, its quote, its moments and the part of the transcript it covers, with the line you tapped lit up. Today has a topic page with the same parts.",
          fact: "today",
          device: "tablet",
        },
        {
          start: "transcript",
          label: "The transcript",
          note: "Every line with its time. It never says who spoke, because the plugin doesn’t guess speakers. Naming them needs plugin work.",
          fact: "today",
          device: "tablet",
        },
      ],
    },
    {
      title: "Adding one, and ending one",
      frames: [
        {
          start: "upload",
          label: "Upload",
          note: "A recording, or a transcript that skips transcribing. The file types and the 2 MB transcript limit are today’s.",
          fact: "today",
          device: "desktop",
        },
        {
          start: "ending",
          label: "Stop recording?",
          note: "Today’s question and words. Ending it sends the recording to the bot’s host to be written up.",
          fact: "today",
          device: "desktop",
        },
      ],
    },
    {
      title: "Empty, and later",
      frames: [
        {
          start: "empty",
          label: "No meetings yet",
          note: "Record and Upload stay on top, with one plain sentence on what you get back.",
          fact: "app",
          device: "desktop",
        },
        {
          start: "super",
          label: "Everyone’s meetings",
          note: "Every bot’s meetings in one list, each named with its bot. Today’s list already merges every enabled bot. A bot that can’t transcribe audio can still take transcripts.",
          fact: "today",
          device: "desktop",
        },
      ],
    },
  ],
  specs: [
    {
      title: "Sizes",
      lines: [
        "Record card: a dark 28 px card with a 56 px record button on a desktop, 64 px on a tablet and 72 px on a phone.",
        "To-do rows: a 44 px tick target, the to-do, its owner and a chip with the meeting and the time.",
        "Meeting cards: 24 px corners, a 6 px topic strip and tally chips for decisions, to-dos and left open.",
        "How it went: 40 px topic blocks with 26 px moment pins above them, placed by the time they were said.",
        "Times use JetBrains Mono. The recording clock is 84 px on a desktop and 64 px on a phone.",
      ],
    },
    {
      title: "One meeting, top to bottom",
      lines: [
        "Header: back to Meetings, the bot’s face, the title, when and how long, Copy notes and More.",
        "Summary: what the bot wrote, and the tally.",
        "How it went: topics as blocks, with each decision, to-do and open question pinned where it was said.",
        "Decided, To do and Left open, each with its time. A to-do has its owner, or Owner not stated, and Start.",
        "Beside it: topics, then the transcript. Ask about this meeting sits at the bottom.",
      ],
    },
    {
      title: "What’s already in the app or plugin",
      lines: [
        "Record in the app, or upload audio, MP4, WebM or a transcript. An unfinished recording can be sent or discarded.",
        "Upload, transcribe in five minute parts, write it up. It runs with the app closed, with pushes for ready and failed.",
        "Summary, decisions, to-dos with owners, open questions and topics, each with its time.",
        "Ask about a meeting, Start a Code session from a to-do, Copy notes, Delete, search and project filters.",
        "Every enabled bot’s meetings in one list. Meetings is a Labs switch, off until you turn it on.",
      ],
    },
    {
      title: "What changes",
      lines: [
        "The New meeting popup becomes a Record card on the page itself, with the project beside it.",
        "In-progress meetings become cards with a stepper, not rows with a status word.",
        "Every open to-do from every meeting shows in one list at the top.",
        "Meeting cards show the topic strip and the tally, so you see what came out without opening them.",
        "Moments sit on the meeting’s strip where they were said, and Ask sits at the bottom like a chat.",
      ],
    },
    {
      title: "Where tasks fit",
      lines: [
        "To do from your meetings is the first piece of the tasks idea: to-dos made from recordings.",
        "Ticking one off needs plugin work: the host keeps no done mark on a to-do yet.",
        "Later, the same list could live in a tasks place, next to the bot’s own to-do list from a chat.",
      ],
    },
    {
      title: "What this needs, honestly",
      lines: [
        "Works today: recording, upload, the steps and parts, Try again, notes, topics, moments, ask, Start, copy, delete.",
        "New in the app: the Record card, stepper cards, one to-do list across meetings, topic strips on cards and pins on the page.",
        "Needs plugin work: ticking a to-do off, naming who spoke, and playing the audio back. The host deletes the audio once it’s transcribed.",
        "Future: asking across all meetings at once, and to-dos in a tasks place.",
      ],
    },
  ],
}

export const RESEARCH: Detail<ResearchStart> = {
  title: "Research, rethought around the answer",
  intro:
    "Your bot reads widely and writes back with a source on every sentence. The page opens on a big ask box with the kinds of research beside it, then any brief or outline waiting for your yes (approve it right there), then what’s being read, then the library. A finished mission opens on the answer in the shape you asked for: a verdict, a scored pick, a guide, a funnel or a trip. Every sentence carries its claim, and each claim shows the words on the page it was checked against.",
  rows: [
    {
      title: "On a phone",
      frames: [
        {
          start: "home",
          label: "Research",
          note: "One big ask box with the kinds of research as chips, then what needs you, then what’s being read, then the library. Today’s list has the same groups; the ask box on top is new.",
          fact: "app",
          device: "phone",
        },
        {
          start: "brief",
          label: "The brief",
          note: "Title, goal, who it’s for, format and depth, then Confirm brief. Nothing is read until you confirm it. Today has the same brief and gate.",
          fact: "today",
          device: "phone",
        },
        {
          start: "guide",
          label: "A finished guide",
          note: "The answer first, then the sections. Each sentence carries the number of the claim it came from. The parts are today’s; the layout is new.",
          fact: "app",
          device: "phone",
        },
        {
          start: "claim",
          label: "One claim",
          note: "The claim, the source it came from and the words on that page it was checked against. Today every claim is checked on its page the same way.",
          fact: "today",
          device: "phone",
        },
      ],
    },
    {
      title: "On a desktop",
      frames: [
        {
          start: "home",
          label: "Research",
          note: "Approve a brief or an outline right on its card, without opening it. Approving from the list is new in the app; the approval itself works today.",
          fact: "app",
          device: "desktop",
        },
        {
          start: "guide",
          label: "A finished guide",
          note: "Guide, Quiz and Glossary as tabs, all made from the same reading. Sources, Missed something? and Versions sit beside it.",
          fact: "app",
          device: "desktop",
        },
      ],
    },
    {
      title: "Before it reads, and while it reads",
      frames: [
        {
          start: "scope",
          label: "The outline",
          note: "Edit, remove or add sections and pick where to look, then Start reading. Today has this gate and these source kinds.",
          fact: "today",
          device: "desktop",
        },
        {
          start: "reading",
          label: "Reading",
          note: "Today’s stages and its sources and claims count, drawn as a stepper. The live list of the latest claims is new. It keeps going with the app closed.",
          fact: "app",
          device: "desktop",
        },
      ],
    },
    {
      title: "The answer, in the shape you asked for",
      frames: [
        {
          start: "compare",
          label: "Compare and decide",
          note: "The pick, a close call when there is one, and every option scored against what matters. Today’s memo has the same scores, leader and close call.",
          fact: "app",
          device: "tablet",
        },
        {
          start: "verify",
          label: "Verify a claim",
          note: "The verdict in one word, then what speaks for it and against it. The verdict labels are today’s; the for and against layout is new.",
          fact: "app",
          device: "tablet",
        },
      ],
    },
    {
      title: "Two more kinds",
      frames: [
        {
          start: "visit",
          label: "Visit a place",
          note: "A short plan, then the centre, places, food and where to stay. Today’s visit guide has these sections and a map.",
          fact: "today",
          device: "desktop",
        },
        {
          start: "review",
          label: "Literature review",
          note: "Today’s funnel line on top: how many were screened, included and read.",
          fact: "today",
          device: "desktop",
        },
      ],
    },
    {
      title: "After it’s done",
      frames: [
        {
          start: "missed",
          label: "Missed something?",
          note: "Tick what it should have covered or say it in your words, and it reads more and writes a new version. Today has this, with a limit on how many at once.",
          fact: "today",
          device: "desktop",
        },
        {
          start: "share",
          label: "Share",
          note: "A read-only link that lasts 1, 7, 14 or 30 days, and the links you’ve shared. A verify mission can include its searches. All of this works today.",
          fact: "today",
          device: "desktop",
        },
      ],
    },
    {
      title: "Other formats, and when it stops",
      frames: [
        {
          start: "quiz",
          label: "Quiz",
          note: "Made from the same sources and claims, so nothing is read again. Today a guide can be turned into a quiz or a glossary.",
          fact: "today",
          device: "desktop",
        },
        {
          start: "failed",
          label: "It stopped",
          note: "The host’s own words and Try again, which keeps what was already read. Both work today.",
          fact: "today",
          device: "desktop",
        },
      ],
    },
    {
      title: "Empty, and later",
      frames: [
        {
          start: "empty",
          label: "Nothing yet",
          note: "The ask box stays on top, with one plain sentence on how it works.",
          fact: "app",
          device: "desktop",
        },
        {
          start: "super",
          label: "Everyone’s research",
          note: "Every bot’s missions in one list, each named with its bot. Merging the lists is new in the app.",
          fact: "app",
          device: "desktop",
        },
      ],
    },
  ],
  specs: [
    {
      title: "Sizes",
      lines: [
        "Ask card: a dark 28 px card with a 24 px question on a desktop and 20 px on a phone, and a 52 px start button.",
        "Kind chips: 36 px. The three coming soon are outlined and say Soon.",
        "Needs you cards: a blue ring, the brief or the outline inside, and 44 px buttons.",
        "Claim numbers: 22 px chips in JetBrains Mono, right after the sentence they back.",
        "Compare scores: five dots per option, the pick in purple.",
      ],
    },
    {
      title: "One mission, top to bottom",
      lines: [
        "Header: back to Research, the bot’s face, the title, when and how many sources, Share and More.",
        "The kind, the title and the question you asked.",
        "The answer in the kind’s own shape: verdict, pick, funnel, trip plan or summary.",
        "Then the sections, each sentence with its claim number. A guide has Guide, Quiz and Glossary tabs.",
        "Beside it: sources, Missed something? and the versions.",
      ],
    },
    {
      title: "What’s already in the app or plugin",
      lines: [
        "Five kinds ready: learn, compare, verify, literature review and visit. Three more are coming.",
        "Brief, then an outline gate with source kinds, then reading, writing and review, with the app closed.",
        "Pushes when a brief or outline needs you, when it’s ready and when it fails. Try again keeps what was read.",
        "Every sentence tied to a claim, and every claim checked on its page.",
        "Quiz and glossary from the same reading, Missed something?, rewrite with another model, reading stats, share links, copy and delete.",
      ],
    },
    {
      title: "What changes",
      lines: [
        "You start one from an ask box on the page itself, with the kinds as chips under it.",
        "A brief or an outline can be approved from its card in the list.",
        "Working missions get a stepper and a live count. Reading shows the latest claims as they come in.",
        "Library cards preview the answer: the verdict, the pick, the funnel or the sections.",
        "A finished mission opens on the answer in its kind’s own shape, before the sections.",
      ],
    },
    {
      title: "Where tasks fit",
      lines: [
        "A compare memo ends in a pick, and a pick usually means something to do.",
        "Later, the pick could become a task in a tasks place, next to to-dos from meetings.",
      ],
    },
    {
      title: "What this needs, honestly",
      lines: [
        "Works today: the kinds, brief, outline, reading, writing, review, claims, formats, missed something, rewrite, stats, share, try again.",
        "New in the app: the ask box, approving from the list, stepper cards, the claims feed, answer-first layouts and one list for every bot.",
        "Needs plugin work, maybe: the live claims feed, if the host only sends claims once reading ends. I couldn’t confirm that.",
        "Future: turning a pick into a task, and asking across all your missions at once.",
      ],
    },
  ],
}

/** One moment of a board, as a story draws it: every frame the board drew of it, device by device. */
export interface Moment<S extends string = string> {
  start: S
  /** The first frame's name, which is the story's name in the sidebar. */
  label: string
  fact: Fact
  bots?: number
  /** Each frame of this moment: the device it was drawn on (none for a phone-only board) and its note. */
  drawn: { device?: FrameSpec["device"]; label: string; note: string }[]
}

/** Each board's moments, worked out once: every story of a board asks for them. */
const MOMENTS = new WeakMap<Detail, Moment[]>()

/**
 * A board's moments in the order the board first draws them. Frames of one moment must agree on its
 * tag and bots, since a story has one of each; a board that disagrees with itself throws here.
 */
export function momentsOf<S extends string>(detail: Detail<S>): Moment<S>[] {
  const cached = MOMENTS.get(detail)
  if (cached) return cached as Moment<S>[]
  const moments = new Map<S, Moment<S>>()
  for (const row of detail.rows)
    for (const f of row.frames) {
      const seen = moments.get(f.start)
      const drawn = { device: f.device, label: f.label, note: f.note }
      if (!seen) {
        moments.set(f.start, {
          start: f.start,
          label: f.label,
          fact: f.fact,
          bots: f.bots,
          drawn: [drawn],
        })
        continue
      }
      if (seen.fact !== f.fact || seen.bots !== f.bots)
        throw new Error(`${detail.title}: the frames of ${f.start} disagree on their tag or bots`)
      seen.drawn.push(drawn)
    }
  const list = [...moments.values()]
  MOMENTS.set(detail, list)
  return list
}

/** The device a frame was drawn on: a phone, unless the board says otherwise. */
export function deviceOf(frame: { device?: Device }): Device {
  return frame.device ?? "phone"
}

/** One moment of a board, by its start. */
export function momentOf<S extends string>(detail: Detail<S>, start: NoInfer<S>): Moment<S> {
  const found = momentsOf(detail).find((m) => m.start === start)
  if (!found) throw new Error(`${detail.title} has no moment that starts at ${start}`)
  return found
}
