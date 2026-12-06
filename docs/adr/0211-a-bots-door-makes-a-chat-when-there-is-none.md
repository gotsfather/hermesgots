# A bot's door answers the pills, stands plain, and makes a chat when there is none

ADR 0205 stood a strip of every enabled bot over the Chat list, each tile a link to `/b/<bot>` where
that bot's **Main** opens, wearing no ring, and it said a tile's dot is its Main's news. Living with it
answered two things it could not, and showed a third it left unsaid:

- The pills narrowed the rows and left the doors. Pressing Unread drew two unread chats under a strip
  of every bot there is, so the strip said "here is everyone" while the list said "here is what wants
  you" — two answers to one press, on two bands of one screen.
- A card under every tile put a band of nine cards over the list. A face and a name are the whole of
  what a door is; the card was an outline claiming a surface that held nothing.
- A door that could open no chat landed the list in silence. A reader pressed a face, watched the
  screen change under them, and was told nothing about the chat they asked for — and on a bot whose host
  names no Main there was no chat to reach at all.

**The decision: a pill narrows the doors with the rows, a tile is plain at rest, and a door that finds no
chat makes one.**

**A pill narrows the doors with the rows.** The strip is a map of the doors under the rows, so the pill
that narrows one narrows the other: a bot stands while the pill keeps something of its own — one of its
rows, or its **Main**, which is no row of this list (ADR 0182) but is the very news its tile's dot
wears, so a pill that hid a bot whose own tile wears the dot would draw a lie. The rows it reads are
the ones the list is drawing, so the bar's **Routine runs** switch narrows the doors too: a bot whose
only run is hidden stands over nothing, and stands nowhere. All is the pill that keeps every bot: a
reader pressing it is asking who there is, and a bot with nothing to show yet is still a door. A pill
that keeps nothing stands no bot at all, and the strip goes with the rows, leaving the list's own
sentence to say why it is empty. The rule is `keptBots` beside `filterChatRows`, asked by the screen
rather than the strip, so the two bands cannot be read by two rules.

**A tile is plain at rest.** It draws no card: the muted background arrives on hover, under a mouse, and
on focus, from a keyboard, so the tile a press lands on is the one the eye can see. The unread dot's
halo becomes the list's own surface rather than the card the tile no longer has. New project's picker
keeps its card: there the background is what marks a choice, and this record is about a door.

**A door that finds no chat makes one.** The tile is unchanged as a door: a link to `/b/<bot>`, which
opens the bot's **Main** where this device holds one and, where it holds none, asks that bot's host once
— the read that makes the plugin mint a Main (ADR 0205). Two things can follow, and neither is the list
such a bot used to land on:

- **The host answered, and named no Main.** There is no chat to open, so the door makes the app's own
  chat of that bot — the same `beginChat` every New chat goes through — and lands it. A reader presses a
  face to say something; a chat is what that press asked for, and a list with no door out of it answers
  nothing. The chat it makes is an ordinary chat and never a **Main**, which is the plugin's to write
  (ADR 0205, and AGENTS.md's plugin-first rule), so the door opens the Main again the day the host
  publishes one.
- **The bot cannot be reached at all** — the last pass found it away, or the ask could not reach its
  host — *This bot can't be reached.*, and then the list. A chat nothing can be sent into is worse than
  the list, and the sentence is the app's own, since it is nobody's failure but the network's.

A press over a chat that exists mints nothing, and a chat the door makes that cannot be written says the
failure's own words before the list lands: it is said in passing through `useSaidRefusal`, the app's one
sink for a surface with no notice in the tree, so no failure's wording is quoted by hand.

## What this costs, said plainly

- A bot whose host never publishes a Main now leaves a new chat behind on every press: the reader gets
  the chat they asked for, and a second press makes a second chat, since the app cannot make a Main.
- The strip still costs the front screen no query of its own — the Mains ride the walk the rows make —
  but the rule now reads those rows once more to decide which bots stand.
- A device where every bot's news sits outside the pressed pill draws a bare list under the pills, with
  the sidebar's bot rows the way back to a bot.

## Alternatives considered

- **A tile that mints a chat on every press, Main or not.** Rejected: a reader presses a face to reach
  that bot's conversation, and a door that made a new chat each time would scatter the one place they
  talk to it. The chat is made only where there is nothing to open.
- **A local Main when the host names none.** Rejected: a Main is the plugin's to write, and a record the
  app flagged `main` would sit beside the one the host later publishes, with two Mains and one of them
  an empty thread. The chat the door makes is an ordinary one, and it is replaced by the Main when there
  is one.
- **A count of a bot's unread chats, or a dot for every chat.** Rejected with ADR 0205: the rows under
  the tile wear their own dots, and the strip would say the same news twice.
- **Filtering the strip inside `BotStrip`, by handing it the rows.** Rejected: a presentation component
  would own a pill's rule, and the unit tier would lose the check.
- **`/new-chat` with the bot pre-picked.** Rejected still: that screen is where a reader starts a chat
  of their own, and this door opens the one the bot already has.
