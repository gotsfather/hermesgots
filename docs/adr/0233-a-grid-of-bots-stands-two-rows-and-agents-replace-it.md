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
and four again once the split view takes the lane — and the list's `…` offers *Agents List*, which draws one
row a bot placed by the tail of its Main, in that grid's place.**

**A page is two rows, and a swipe moves one whole page.** The strip's rule that a page never rests with a
tile cut by the edge (ADR 0205) is kept by making the page a grid of exactly two rows rather than a line
that happens to fit: four tiles across and two down on a phone is eight to a page, six across and two
down is twelve from the tablet step. The page is the list's column exactly, so nothing of the next one
peeks in at an edge, and a device holding fewer bots than a page fills its one page with as many as it
has. The rows are still sorted A–Z, and read left to right within a row.

**Six a row at the tablet step, and four once the list stands in a lane.** The tablet's 768px column
holds six faces of the size the phone's four take, and so does a 1024px one: that screen is still the
whole width, and the docked sidebar alone does not narrow the list enough to cost a column. It is the
split view that takes the lane — 1280px with the sidebar open, 1024px with it collapsed (`useSplit`) —
and a 412px lane holds four, so the row is four there rather than six squeezed.

**An agent is a bot, placed by the tail of its own Main.** The **Main** is the chat a bot's own address
opens — its one permanent conversation with its host, and the one it answers as itself — so the section
is a map of the bots rather than of their threads, and a side chat that moved a minute ago cannot carry
a quiet bot to the top. The Chat list already walks every enabled bot's chats and reads the tail of each
(`useBotRows`); the Mains' tails ride that same walk, handed out beside the rows as `mainRows`, on the
read the strip has always asked for. The Main is the one chat whose tail the list now reads for a bot
rather than for a row — one tail a bot — because before this it was dropped with the rest of the Main's
row (ADR 0182).

**An agent's row is the app's list row**: the bot's face where a chat's disc stands, its name, what that
Main last said and when, wearing the tile's dot; and it leads where its tile led — the Main's own address
where this device holds one, the bot's doorway where it does not (ADR 0222). A Main that has said
nothing — a fresh bot, or a device that has not read it yet — draws the app's own sentence, *No messages
yet*, rather than an empty line, and a bot this device holds no Main for stands last, saying the same. A
**room** places no bot: its record is the Host's, and no bot has said anything in it.

**The section stands where the grid stood, and the drawing is this device's record.** The `…`'s
second row names the drawing a press gives rather than the one it takes away — *Agents List* while the
grid stands, *Agents Grid* while the agents do — and it stands under a rule, below *Link a bot*, which is
the menu's one action. The choice is kept in `localStorage`
(`lib/chats-agents.ts`) rather than in the account's appearance document: it is a drawing of this
screen, as the routines screen's list-and-agenda is, and a phone and a laptop may want different ones.
Off is the grid, which is what the list has always drawn, so a device that has never touched the toggle
opens exactly as it did before.

## What this costs, said plainly

- A device with more bots than a page still pages sideways, and a reader who never swipes sees one page:
  the bargain the strip has always made.
- The section says only what this device holds. A bot whose Main has not synced says *No messages yet*
  and stands last, which is the truth of this device rather than of the bot.
- A Main's clock is its row's own — the newest message the bot sent, else the record's — so a Main the
  reader wrote in and the bot has not answered moves by the reader's words, as every row of this list
  already does. It is the Main's own tail either way, which is what the section is a map of.
