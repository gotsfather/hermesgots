# A screen a reader starts something on stands its title at the list's step

[ADR 0187](0187-a-feature-s-list-draws-one-bar-at-code-s-step.md) settled that the Bar owns the title's
step, and that its `heading` is the list's step: `text-xl` under `heading`, `text-base` under the
pinned bar that asks for nothing, `text-sm` in the floating form. It also said which screens stand a
step down, and there the record was one sentence too quick: "a screen that is a child one rung down —
a meeting's own page, a topic page, a canvas's page — keeps the smaller step, because its bar is not a
list's."

The three screens a reader starts something on are no child of a list's page. New chat, New room and
New session are their list's **item**: at the split width the list keeps its lane and the new screen
stands in the item lane beside it, and on a phone the list's own foot opens them. So a reader stands on
Code, presses New session, and the title under their thumb shrinks a step — the bar says the screen is
one rung down from where it is, and it is not. The code had drifted from ADR 0187's own words in the
same place: the class was `pinned && heading`, so `heading` alone bought the `<h1>` and no step.

**The decision: `heading` is the list's step wherever it stands, and the three start screens pass it.**

**The Bar keeps its two props.** The step is the Bar's to decide and a caller only asks for it; the
alternative — a third prop, or a step each screen passes — is what ADR 0187 closed when the six lists
had drifted apart. A screen that is one rung down, a session's page and a conversation above all, keeps
the floating step it has, since none of them passes `heading`.

**What this does not change.** The pinned bar without `heading` stays `text-base`, so a bot's Main is
drawn where it was. The floating step stays `text-sm`, so every conversation and every child page is
untouched. The tag follows the step: a start screen's title becomes its `<h1>` as well as the list's
size, which is what its screen already was — the one thing on the page.

## Considered options

- **A `startScreen` prop, or a `step` the caller passes.** Rejected under KISS and YAGNI: the step would
  go back into each screen's hands, which is the drift ADR 0187 exists to prevent, and no current
  caller wants a step other than the two the Bar already draws.
- **Pass `heading` on the two screens the request named, and leave New room small.** Rejected: New room
  is the third of the family, it stands in the Chat list's lane one press from New chat, and a family
  drawn at two steps is the same drift the other way.
- **Draw a start screen's bar pinned, as a list's is.** Rejected: `pinned` is for a screen whose content
  is a list that scrolls its own rows under a sticky bar, and a start screen has no such flow.

## Consequences

- `scripts/e2e/chat.mjs` measures `/new-chat` and `/code/new` against Code's bar in the same leg that
  holds the six feature lists to it, so a start screen that slides back to the smaller step fails the
  sweep (ADR 0019).
- `scripts/test-chats-pane.tsx` holds all three start screens — New room included, which no browser leg
  addresses — to the screen's own `<h1>`.
- The Bar's `heading` doc and its story now say the two things `heading` buys: the screen's tag and the
  list's step.
