# A grid of bots stands two rows deep, and the Chat list's options swap it for agents

The strip over the Chat list has been one sideways row of faces (ADR 0205): three tiles a page on a
phone, four from the tablet step, each a door into its bot's chat, sorted A–Z by the name this device
says for it. It answers "who is there" and nothing else. Two gaps came of living with it at a phone's
width:

- **It spent the screen's width on three faces and gave the height away.** The row is 72px of tile and
  a name, with the rest of the column empty beside it, so a device holding six bots paged twice over
  space it already had.
- **It could not say who had spoken lately.** The order is a map, fixed on purpose (ADR 0149), so a bot
  that answered a minute ago stands wherever its name puts it. The reader who opens the list to see what
  has come in has to read the Threads under it to find out — which is a list of chats, not of the bots
  that answered them.

**The decision: the grid stands two rows a page — four tiles a row on a phone, six from the tablet step,
and four again from 1024px — and the list's `…` offers *Show agents*, which draws one row a bot placed by
the newest answer it said, in that grid's place.**

**A page is two rows, and a swipe moves one whole page.** The strip's rule that a page never rests with a
tile cut by the edge (ADR 0205) is kept by making the page a grid of exactly two rows rather than a line
that happens to fit: four tiles across and two down on a phone is eight to a page, six across and two
down is twelve from the tablet step. The page is the list's column exactly, so nothing of the next one
peeks in at an edge, and a device holding fewer bots than a page fills its one page with as many as it
has. The rows are still sorted A–Z, and read left to right within a row.

**Six a row at the tablet step and four from 1024px.** The tablet's 768px column holds six faces of the
size the phone's four take; from 1024px the docked sidebar takes back the width two more columns would
have needed, so the row is four again rather than six squeezed.

**An agent is a bot, placed by the newest answer it said, and it costs no read.** The Chat list already
walks every enabled bot's chats and reads the tail of each (`useBotRows`); the section is that walk, one
entry a bot, sorted by the newest moment one of its chats holds a **reply** (`ChatListRow.answeredAt`: the
reply's own clock where the device keeps messages, and the host's stamp on the row where it keeps
session rows). An agent is not placed by `at`, which falls back to the record's clock — a clock the
reader's own send moves — nor by `latest`, which is the chat's own; so a chat the reader has just
written in, and the bot has not answered, places nothing. A row is the app's own list row — the bot's
face where a chat's disc stands, its name, the words of that answer and when — and it leads where its
tile led: the bot's **Main** where this device holds one and the bot's doorway where it does not (ADR
0222). A bot that has answered nothing in a chat this device read stands last, with no line: its **Main**
is no row of this list and its tail is never read (ADR 0182), so there is nothing to say about it yet.

**The section stands where the grid stood, and the drawing is this device's record.** The `…`'s row is
one toggle, *Show agents* and *Hide agents*, and the choice is kept in `localStorage`
(`lib/chats-agents.ts`) rather than in the account's appearance document: it is a drawing of this
screen, as the routines screen's list-and-agenda is, and a phone and a laptop may want different ones.
Off is the grid, which is what the list has always drawn, so a device that has never touched the toggle
opens exactly as it did before.

## What this costs, said plainly

- A device with more bots than a page still pages sideways, and a reader who never swipes sees one page:
  the bargain the strip has always made.
- The section says only what this device holds. A bot whose chats have not synced answers nothing, and
  stands without a line until they do.
- A row's line is the row's own — the last thing that chat told the reader — so a chat the reader wrote
  in and the bot has not answered says the reader's words. The agent is still placed by the bot's answer,
  since `at` is the bot's clock and not the chat's last move.
