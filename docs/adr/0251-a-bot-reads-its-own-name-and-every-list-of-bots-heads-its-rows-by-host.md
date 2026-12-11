# A bot reads its own name, and every list of bots heads its rows by host

**Amends [ADR 0149](0149-a-bot-is-named-in-a-list-by-its-own-name.md), whose host suffix on a name
is gone, and [ADR 0249](0249-home-heads-its-agents-by-host-once-two-hosts-serve-them.md), whose
heading Home kept to itself.** What both built stands: the host ladder (`hostAgainst`), one peer set,
one comparator (`byBotLabel`), and a heading that names a host once for the rows under it.

ADR 0149 named a bot by its own name and added the host only where another bot of that name answered
elsewhere — `Hermes (domain)`, `Hermes (example)`. That rule was read against the namesakes in the
list, so one bot was named two ways on one device, and a row carried an address in a bracket on the
very screens where the name is all the reader wants. ADR 0249 answered the cost on Home by heading
its agents per host and drawing bare rows, and left every other surface with the suffix.

**The decision: a bot's label is its own name, with no host on it, anywhere; and every list of bots
— a picker's rows, a screen's rows, Settings' lists — stands under one heading per host once two or
more hosts serve the device.**

- **The heading says what the suffix said.** It is ADR 0148's ladder, measured against every other
  host (`hostAgainst`), so it always names its host; and where the ladder still leaves two hosts
  wearing one word — `alpha.one.com` and `one.alpha.com` both answer `one` beside a third — each of
  them falls back to its whole address, so no two headings read alike. A bot with no address stands
  under a trailing "Agents". Hosts run by name, and the bots keep the order their list had.
- **One host is not a group.** With one host the list draws as it always did: Home's single "Agents"
  heading, and a picker's one unnamed list of bots. A heading that never changes says nothing.
- **One rule, in `bot-groups.ts`.** `hostGroups` groups any items by their bot's host and `botGroups`
  is the list of bots itself; Home's `homeHosts` is that rule with its own words for the rows, so no
  screen keeps a second copy of the ladder.
- **A form's control is one look.** `FORM_FIELD` (`components/ui/field.tsx`) holds the height,
  radius, fill, padding and focus ring an input wears, and a select or a button that opens a pick
  takes it whole — `SelectTrigger size="field"`, `BotPicker field` — so a Bot field, a project pick
  and the input above it line up on one sheet. A pick in a form is a field, never a pill in a row.
- **A pick is the pill and its surface, everywhere.** New project's strip of faces and Meetings' row of
  chips are gone; both draw `BotPicker`, as New session does — a pill over the composer's row, the
  app's one pick surface under it, a sheet on a phone and a menu from 1024px (ADR 0237).
- **A menu says nothing over its rows.** A pick opens as a sheet or a drawer on a phone and a tablet
  and as a menu beside its button from 1024px; only the sheet and the drawer head themselves, since
  a menu stands beside the control that already names what it picks. A menu's body brings the room its
  missing title would have taken, so the first heading never sits on the surface's own edge. A pick
  standing in a form takes its field's width (`matchAnchor`), as a select's list is its trigger's.
- **A pick's rows come from `botSections`.** The Bubble's bot, the Charm's bot and every other pick of
  a bot read the same sections, so no picker can group one way and its neighbour another.
- **Settings' lists group too.** Speech-to-text's Bots tab and the ntfy rows stand under the same
  headings, so a reader who met the grouping in a picker meets it in the list they configure from.

## Considered options

- **Keeping the suffix and adding a heading.** Rejected: the heading then says what every row already
  says, and a row still truncates at a phone's width.
- **A heading per host on every list, one host included.** Rejected by the user (Q3): a heading that
  never changes is a line of chrome on every picker a device with one host opens.
- **Leaving Settings' lists flat, names alone.** Rejected by the user (Q2) after seeing both: two bots
  of one name on two hosts read alike in a list that says nothing about hosts.
- **A host filter strip, or a fold row per host.** ADR 0249's rejected options, still rejected.

## Consequences

- Two bots of one name on two hosts read identically wherever a surface holds one label and no
  heading: a chat's header, a push notification, the sentence a delete asks with. The host is no
  longer recoverable there.
- The Chat list's strip of bot doors is navigation rather than a pick, so it stays, and its tiles read
  bare names with no heading over them (Q1). Two same-named bots there read alike.
- `bareLabels` is deleted and `botLabel` takes no peers: every list reads `botLabels`, so a label is
  one rule and a bot cannot be named two ways on one device.
- `bot-cards.tsx` and its story are deleted; New project's Bot field is a `BotPicker`.
- A picker's rows are the same list whether the device holds one host or four; only the headings
  change, which is what the flows capture at 390 and 1280px (`bots-grouped`).
