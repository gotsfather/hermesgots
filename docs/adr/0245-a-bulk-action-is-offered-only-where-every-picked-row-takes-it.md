# A bulk action is offered only where every picked row takes it

A list's rows each carry their own `…`, and what that menu offers is the row's own business: a chat is
archived and deleted, a code session is resolved and its work closed, a room is disbanded through its
host. A reader who wants to put away several at once has no such menu — a menu belongs to one row —
so the selection itself has to say what it can do, and it has to say something true about a pick that
holds rows of different kinds.

**The decision: a selection offers one fixed ladder of verbs — Archive, Resolve, Delete — and each is
drawn live iff every picked row takes it. A verb the whole pick does not share is greyed out, never
hidden, so the bar stands the same shape whatever is picked.**

- **The rule is one function over the picked rows** (`lib/selection.ts`): Archive is any row not
  already archived, Resolve is a code session that is neither resolved nor archived, and Delete is
  every row. A selection mixing a chat with a code session therefore greys Resolve out and keeps
  Archive and Delete — which is the whole reason the rule exists.
- **Greyed, not hidden.** A bar that changed its rows with the pick would move its controls under the
  thumb that is using them, and a reader could not learn it. The three stand always, and what is
  refused is refused visibly.
- **Each row goes through the write its own `…` already makes.** Archive is Hermes's own flag written
  row by row, after the close a code session's own Archive makes on its host (ADR 0235); Resolve is
  the row's `resolvedAt`; and Delete closes a session's work on its host, disbands a room through the
  bot that answers for it, and drops the row. No bulk route is added to the plugin: a batch is a
  reader asking for each row, not for a new act.
- **Delete asks once, for the whole pick**, through the app's one destructive confirmation, and the
  batch is best-effort: a row a host refuses does not stop the rest, and the count that failed is told
  once at the end.
- **A batch runs in the background.** The press puts the selection away at once and the rows are
  written behind it, a few side by side (`startBatch`, `lib/bulk-marks.ts`), so no host's answer holds
  the bar, the confirmation or the rows that do not wait on it, and the reader can keep working or
  leave the screen while the slow rows land. Each row moves as its own write lands; the refused count
  is the batch's only sentence.
- **A selection is a mode, not a mark.** It opens on a held finger or on Select in the screen's `…`,
  stays open while rows are toggled — including when the last pick is dropped — and closes on Cancel,
  on a verb's press, or on the app's back press, which leaves the selection before it leaves the
  screen. Each list keeps its own; walking to another screen puts it away.
- **One bar draws it** (`components/selection-bar.tsx`) for the three lists that select — Home's tree,
  the Code list and a project's Sessions tab — so a reader who learns it on one reads the next without
  looking, and no list invents its own actions.
- **It stands where the screen's own bar stands.** A selection takes the bar: the way out where the
  back control or the drawer's door was, the count in the title's place, and the verbs where the `…`
  was (ADR 0196). The list's foot stays exactly where it was, since the count and the verbs are what
  the reader is now looking for, and they are at the top of the screen they always look at.

## Considered options

- **Hiding the verbs that do not apply.** Rejected: the bar would resize with every pick, moving the
  control under the finger that just made it, and a hidden refusal teaches nothing.
- **Each screen deciding applicability for itself.** Rejected: the same rule would need three tests to
  be pinned once, and the three would drift — the app's own reason for one `BarMenu` order and one
  destructive confirmation.
- **A bulk route on the plugin.** Rejected for now: it would be a second writer of marks that already
  sync per row, and it could not be best-effort without a second refusal channel.

## Consequences

- A pick that holds only put-away rows — the project's **Closed** section draws them — offers Delete
  alone, since an archived row has no archive left to make and this app offers no Unarchive from a
  selection. Selecting one to bring it back is a later decision, not this one.
- Selecting a room and deleting it disbands it through its host, so a room whose bot is away is
  reported and left standing, exactly as its single-row Disband is.
- The row a finger is held on is never opened by that hold: the press is swallowed by
  `lib/press-hold.ts`, which the icon rail's peek already reads.
- Nor does the hold select the row's text, which is the phone's own meaning for a held finger: a row
  that can be held stays unselectable while the list is selecting too, since the hold redraws it as a
  pick under a finger still down, and `lib/use-hold.ts` refuses any text selection on the page while a
  touch press is under way.
