# A bot's door answers the pills, stands plain, and says why it opens no chat

ADR 0205 stood a strip of every enabled bot over the Chat list, each tile a link to `/b/<bot>` where
that bot's **Main** opens, wearing no ring, and it said a tile's dot is its Main's news. Living with it
answered two things it could not, and showed a third it left unsaid:

- The pills narrowed the rows and left the doors. Pressing Unread drew two unread chats under a strip
  of every bot there is, so the strip said "here is everyone" while the list said "here is what wants
  you" — two answers to one press, on two bands of one screen.
- A card under every tile put a band of nine cards over the list. A face and a name are the whole of
  what a door is; the card was an outline claiming a surface that held nothing.
- A door that could open no chat landed the list in silence. A reader pressed a face, watched the
  screen change under them, and was told nothing about the chat they asked for.

**The decision: a pill narrows the doors with the rows, a tile is plain at rest, and a door that opens
no chat says why.**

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

**A door that opens no chat says why.** The tile is unchanged as a door: a link to `/b/<bot>`, which
opens the bot's **Main** where this device holds one and, where it holds none, asks that bot's host once
— the read that makes the plugin mint a Main (ADR 0205). Where that cannot happen the door says which
of the three it was, in one error toast, and then lands the list such a bot always landed on:

- the bot is away, as this device's last chat-list pass already found it — *This bot can't be reached.*;
- the ask could not reach the host either — the same sentence, since it is the same fact learned the
  other way round;
- the host answered a list with no Main in it — *This bot has no chat to open.*

The app mints nothing here, and a press over a chat that exists creates nothing. A bot's Main is the
plugin's to write (ADR 0205, and AGENTS.md's plugin-first rule): a record this app made would be a chat
of the bot's, never the bot's own conversation — and a door that minted one would mint another on the
next press, since a Main the app makes is no Main at all.

## What this costs, said plainly

- A bot whose host never publishes a Main now says so on every press: one toast a visit, for a bot the
  reader may already know has no chat.
- The strip still costs the front screen no query of its own — the Mains ride the walk the rows make —
  but the rule now reads those rows once more to decide which bots stand.
- A device where every bot's news sits outside the pressed pill draws a bare list under the pills, with
  the sidebar's bot rows the way back to a bot.

## Alternatives considered

- **A tile that mints a chat on every press.** Rejected: a reader presses a face to reach that bot's
  conversation, and a door that made a new chat each time would scatter the one place they talk to it.
- **A local mint when the host names no Main.** Rejected: the record would carry no `main` flag — the
  plugin is Main's only writer — so the next press would mint again, and the reader's list would grow a
  tail of empty threads that are not the bot's chat.
- **A count of a bot's unread chats, or a dot for every chat.** Rejected with ADR 0205: the rows under
  the tile wear their own dots, and the strip would say the same news twice.
- **Filtering the strip inside `BotStrip`, by handing it the rows.** Rejected: a presentation component
  would own a pill's rule, and the unit tier would lose the check.
- **`/new-chat` with the bot pre-picked.** Rejected still: that screen is where a reader starts a chat
  of their own, and this door opens the one the bot already has.
