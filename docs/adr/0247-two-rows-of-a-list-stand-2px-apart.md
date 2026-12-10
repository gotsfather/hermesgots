# Two rows of a list stand 2px apart

Home's tree stopped two shaded rows from running into one (ADR 0236): each row keeps 2px of its
height outside its press and the list gives that 2px back as a gap. The other lists did not. Code's,
Chat's and a project's Sessions tab drew their rows edge to edge, so the open row's shade and a
hovered row's, or two picks of a selection, met and read as one tall block. A pop-up's pick rows did
the same with the checked row and the one under the pointer.

## Decision

**Every list of rows stands its rows 2px apart, and a row is drawn 2px shorter to pay for it.**

- `ItemRow`'s box (`ROW_BOX`) is 62px rather than 64px, and every list of them takes `ROW_LIST`, a
  column with a 2px gap: `ItemGroup`'s list does, and so does every screen's own `<ul>` of rows. A
  row stands as far from the next as it always did; only its press and its shade are 2px shorter.
  The `short` form Home's tree wore is gone, since every row is now that row.
- `PickGroup` stands its rows 2px apart too. A pick row is the 44px a finger needs and cannot give
  the 2px back, so a pop-up's list grows 2px a row.
- The sidebar's rows and Home's agent and folder rows already stood 2px apart and keep it.
- A settings card is not such a list: its rows are divided by its hairlines (`Group`).
- Every row a list draws carries `data-list-row`, and the e2e helper `rowsStandApart` measures
  every list on a screen for the gap and the 44px. The screens, home, home-select, code-list and
  bot-list flows run it.

## Consequences

A new list of rows that writes `flex flex-col` by hand draws its rows edge to edge again, and the
flows that pass through it fail. A new kind of row gets `data-list-row` so the check can see it.
