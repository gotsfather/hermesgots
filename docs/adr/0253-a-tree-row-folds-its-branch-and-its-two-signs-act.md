# A tree row folds its branch, and the two signs at its end act

**Amends [ADR 0236](0236-home-is-one-tree-of-rooms-agents-projects-and-chats.md) where an agent's row
opens its Main and a project's row opens the project, and
[ADR 0239](0239-a-project-s-press-unfolds-it-where-the-tree-stands-beside-it.md) where the same press
also unfolds the folder and where the chevron is the fold at every width.**

Home's tree gave a bot's row and a project's row two presses: the row opened the thing, and a chevron
at the row's end folded the branch under it. Both are right, and together they were wrong. The row's
body — the widest target on the screen, the part a thumb lands on — opened a chat the reader did not
ask for when they meant to fold the branch out, and the only way to fold was a 44px chevron on the far
side of that body, which is the harder press of the two. The tree also had no press that starts work
in a row's own context: a reader who wants a new session in a folder had to open the project, find its
button, and pick the folder again in a sheet.

**The decision: the row is the fold, and a row ends in two signs — the thing itself and a `+`. A
bot's signs are its Chat and a new chat with it; a project's are the project's page and a new session
in it.**

- **The row's press toggles the branch**, both ways, on every row that folds one. It navigates
  nothing, so ADR 0239's "opens and never closes" no longer has a press to protect: the unfold that
  press was for now rides on the project's details sign.
- **The two signs stand where the chevron stood**, 44px each, in the same order for both rows: what
  the row is first, then the `+`. A bot's first sign opens its Main, or its doorway where this device
  holds no Main; a project's opens the project's page and still unfolds the folder where the tree
  stands beside it (ADR 0239). The `+` starts the app's one start screen (ADR 0237) with that context
  and the lock that hides the picks it decided: a bot and no project opens **New chat** on that bot
  with its picker gone, and a bot with a project opens **New session** with both pickers gone.
- **A project that cannot take a session has no `+`**, on the rule the project page's own New
  session button already follows: the project is ready and `startBlocked` does not refuse it. The tree
  offers no press that could only refuse. A project whose `+` is not drawn keeps its details sign, and
  the row reads as it did.
- **Each sign says what it does in its own words** — `Chat with <bot>`, `New chat with <bot>`, `Open
  <project>`, `New session in <project>` — and the row's own press keeps the fold's: `Expand <name>`
  and `Collapse <name>`, with `aria-expanded` and `aria-controls` on it, and a bot's counts read as
  its description (`aria-describedby`), since a button's label replaces the words inside it and the
  counts are what the press is about. The signs are links, since both navigate, and the one that opens
  the item the lane holds beside the tree carries the row's `aria-current`.

**Where it lives.** `components/home/rows.tsx` draws the row and its `Sign` pair, and owns the state a
`+` hands over (`startOn`). `components/new-start-screen.tsx` reads that lock per pick: a project
handed over hides both, and a bot handed over alone hides the bot's and leaves the Chat pill, so the
chat can still become a session in a project the reader picks there. A pick the screen could not
honour — the project the entry named does not open, the reader picks another, the bot this device no
longer holds, a bot with no key to answer with — leaves its pill on screen rather than hiding a choice
the screen never made. `lib/use-session-start.ts` honours a carried bot with no carried project, which
is what makes the `+` open on the bot whose row was pressed.

## Considered options

- **Keep the row's link and fold on a hold.** Rejected: a gesture with no mark on the screen is one
  nobody finds, and the tree's fold is a press readers make constantly.
- **A third sign for the fold.** Rejected: three 44px targets at the row's end leave the name too
  little at 390px, and the row's body is already the largest target the screen has.
- **Keep the chevron and add the signs beside it.** Rejected: the chevron and the row would then agree
  with each other and disagree with the reader — the row would still open a chat from the press that
  was meant to fold.
- **Draw the project's `+` always and refuse on the start screen.** Rejected: a press that can only
  end in a message is worse than one that is not there, and the project page settled this already.
