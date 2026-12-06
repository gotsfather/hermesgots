# A bot's door starts a fresh chat

ADR 0205 stood a strip of every enabled bot over the Chat list, each tile a link to `/b/<bot>` where
that bot's **Main** opens, wearing no ring, and it said a tile's dot is its Main's news. Living with it
answered three things it could not:

- The door opened the same conversation every time. A reader pressing a face over a list of chats is
  asking to say something to that bot, and landed instead on the host's own thread with it — a
  conversation they had not asked to re-enter, with no way to start a second one from there.
- The pills narrowed the rows and left the doors. Pressing Unread drew two unread chats under a strip
  of every bot there is, so the strip said "here is everyone" while the list said "here is what wants
  you" — two answers to one press, on two bands of one screen.
- A card under every tile put a band of nine cards over the list. A face and a name are the whole of
  what a door is; the card was an outline claiming a surface that held nothing.

**The decision: a tile is a press that mints a chat, a pill narrows the doors with the rows, and a
tile is plain at rest.**

**A press mints.** Pressing a tile makes a conversation of that bot's — the same `beginChat` every
other New chat goes through — and lands on it, in the chat screen the app already has. A tile is
therefore a button and not a link: the address it lands on does not exist until the press makes it,
and a middle-click cannot mint. `/b/<bot>` is untouched, because it is every other way into a bot — a
sidebar row, a notification, the front door of Bot Chat v1 — and those still open the **Main**. A write
that refuses says why through `useSaidRefusal` — the app's one sink for a surface with no notice in the
tree to draw one, so no call site decides separately whose words a failure's are: a host's own sentence
where it sent one, and *Couldn't start the chat.* where it did not. That is the `what` the write is
given, since `attempt` words the fallback. A press that cannot start a chat leaves the reader on the
list, since a press that went nowhere silently reads as a broken screen.

**A pill narrows the doors with the rows.** The strip is a map of the doors under the rows, so the pill
that narrows one narrows the other: a bot stands while the pill keeps something of its own — one of its
rows, or its **Main**, which is no row of this list (ADR 0182) but is the very news its tile's dot
wears, so a pill that hid a bot whose own tile wears the dot would draw a lie. The rows it reads are
the ones the list is drawing, so the bar's **Routine runs** switch narrows the doors too: a bot whose
only run is hidden stands over nothing, and stands nowhere. All is the pill that keeps every bot: a
reader pressing it is asking who there is, and a bot with nothing to show yet is still a door. A pill that keeps nothing stands no bot at all, and the strip goes with the rows, leaving
the list's own sentence to say why it is empty. The rule is `keptBots` beside `filterChatRows`, asked by
the screen rather than the strip, so the two bands cannot be read by two rules.

**A tile is plain at rest.** It draws no card: the muted background arrives on hover, under a mouse, and
on focus, from a keyboard, so the tile a press lands on is the one the eye can see. The unread dot's
halo becomes the list's own surface rather than the card the tile no longer has. New project's picker
keeps its card: there the background is what marks a choice, and this record is about a door.

## What this costs, said plainly

- A middle-click on a desktop no longer opens anything, and a tile cannot be opened in a new tab: the
  chat does not exist until a press makes it.
- A device whose every bot's news sits outside the pressed pill draws a bare list under the pills,
  with the sidebar's bot rows the way back to a bot.
- A press writes a chat record before the reader has said a word. It is no row of any list until a
  word or a draft lands in it (ADR 0158), so the only trace of a press the reader thought better of is
  a record nothing lists.

## Alternatives considered

- **A tile that opens the Main when the bot has one, and mints when it does not.** Rejected: the door
  would do two different things depending on a record the reader cannot see, and the reader asking to
  start a chat would still land on the host's thread.
- **`/new-chat` with the bot pre-picked, so the chat is minted on the first send.** Rejected: it is a
  screen rather than a chat, and the user asked for a chat every time the tile is pressed.
- **A count of a bot's unread chats, or a dot for every chat.** Rejected with ADR 0205: the rows under
  the tile wear their own dots, and the strip would say the same news twice.
- **Filtering the strip inside `BotStrip`, by handing it the rows.** Rejected: a presentation
  component would own a pill's rule, and the unit tier would lose the check.
