# The unread dot takes the row's end, in the time's place

Supersedes one clause of [ADR 0046](./0046-the-code-list-is-arranged-by-status-and-a-dot-marks-what-this-device-hasnt-read.md)
and of [ADR 0056](./0056-a-code-rows-dot-needs-a-read-mark-before-it-can-show.md): the dot's place. Both
put it "at the icon's top-right". What the dot means, what it reads and when it is written stand
unchanged — the read point of [ADR 0188](./0188-the-read-status-travels-with-the-account.md) and the
mark of 0056 are untouched.

A list row's end held the time, and the dot sat on the disc's corner. On the corner it competed with
what the disc already says: a run's spinner, a wait's alert, a removed repo's lock, a pull request's
arrow. Two claims on one 40px disc, and the smaller one — a 8px dot — read as a speck beside the
glyph rather than as the row's news. The time had the place a reader scans for "how old is this".

Now the row's end says one thing: while there is news, the app's dot (`UnreadDot`, the mark ADR 0188
gave every surface that reports it) stands there and the time is not drawn; once the item is read the
dot goes and the time comes back. The rule is WhatsApp's, and a reader already knows it: the time is
the row's quiet state, the marker its loud one.

The swap lives in `ItemRow`, which every list draws its rows with — Projects, Code, Meetings,
Research, a bot's chats, a project's sessions and its pull requests — so one slot serves them all, and
`RowMark` stops carrying news at all. The `sr-only` words travel with the dot, so a row with news is
still spoken as "New activity" and a row with a time is spoken as it was.

## Considered options

- The dot beside the time, both drawn: rejected — the time stays and the dot becomes an ornament next
  to it rather than the row's one statement, in a slot that then grows wider than the row can spare at
  a phone's width.
- Keep the corner dot and drop the time while unread: rejected — the reader loses the time either way,
  and on a row of many bots the corner already carries the bot's face, so the dot would stand on a
  face's corner.
- Colour the time in the info blue instead of drawing a dot: rejected — the app's marker is a dot
  (`UnreadDot`), and a blue timestamp reads as emphasis on the time rather than as news the reader has
  not seen.
- Dot at the end, time kept in the status line under it: rejected — that line already carries the
  session's project, branch, draft or wait's reason, and the time is not what it is for.

## Consequences

- `ItemRow`'s `unread` draws the trailing slot; `when` draws nothing while it is set. `RowMark` loses
  its `unread` prop, so no caller can put the dot back on a disc.
- The dot at the end is `UnreadDot` with its glow, the same mark the sidebar's rows wear; the flat span
  `RowMark` drew (with its `ring-2`) is gone. The words and the dot are one shape (`UnreadNews`), drawn
  by a list row's end and by the sidebar's alike.
- Research's and Meetings' rows never carried the dot: their screens read their lists from a host, and
  nothing handed a row the news. They now hand `ItemRow` the read point they hold, so a mission or a
  meeting past it wears the dot its sidebar row already reported — the four lists that show a time now
  say the same thing in the same place.
- A row whose mark is the thing the reader looks at no longer says "unread" on the disc: the end of the
  row says it, which is the whole of this record.
- The sidebar's rows are outside this: its four feature rows wear the dot at the row's end already, and
  a bot's row keeps its dot on the picture's corner with the age at the row's end.
- The Code flow's dot case (`scripts/e2e/code-list.mjs`) measures the row's end rather than the icon's
  corner, and asks that the time be absent while the dot stands.
