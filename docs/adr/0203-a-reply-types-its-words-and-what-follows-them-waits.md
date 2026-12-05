# A reply types its words, and what follows them waits for them

## Context

A reply's words are paced out word by word (`useReveal`, `src/lib/reveal.ts`): whatever a chat already
holds shows at once when it opens, and what arrives after that types. That reads as a model writing,
which is what it is.

Not everything in a reply is words. A call's row, a thought row, a gallery of images, a question card,
an interface block, and the approval, steer or compaction break between two stretches each stand at one
offset in the text — where the words had got when it arrived. The reply is drawn from the typing's own
front: the parts are built from the stretch of text the typing has reached.

Two things then competed. A card drawn while the words above it are still typing is pushed down a line
at a time as those words grow, and a card that is *not* drawn until the front arrives appears late,
under text that was moving a frame earlier. Either way a reader watching a reply with a call in the
middle of its paragraphs sees the card move or jump, which is what was reported as jitter.

## Decision

**A reply's words type out in full, and anything drawn after them waits until they are done, then
takes its place.**

The gate is the typing front, and it is the only one: a card is drawn once the text before its offset
has been typed. Nothing is ever drawn under moving text, so nothing moves once it is drawn. The words
after a card type under it, and the next card waits for them in turn.

Three things had to stop riding the front for that to hold, and they are the rule's own conditions:

- **A thought row waits with the call it followed.** It stands by that call's row, so drawing it before
  the call is drawn would leave it under the typing words and move it when the call arrived.
- **A reminder row filed past the typing waits.** It used to be drawn at the front, under the words it
  was filed after.
- **A break — an approval card, a steer, a compaction divider — waits for its own offset.** It used to
  be clamped to the front, which is the same fault in a different part.

A reply's typing is bounded so a card is never held long: the pace reveals a share of what's waiting
each frame, and never less than the whole text needs to finish in about a second and a half. A
paragraph long enough to matter types out at that cap.

Considered: holding the words whole up to the last card and typing only the tail (the rule this
record replaced before it merged). It made cards appear at once, and it cut the words short when a
call landed mid-paragraph — which reads worse than a card arriving a second late.

## Considered options

- **Words type, and what follows them waits.** This is the decision above.
- **Words up to the last card stand whole, and the tail types.** Cards appear the frame they arrive,
  and an answer written before a call is completed early. Tried first; the cut is the fault.
- **Anchor every card so the typing may pass over it.** Each card's place is pinned and the text flows
  under it, so cards neither move nor wait. It costs the reply its flow layout, and a card pinned over
  words that have not been typed yet reads as a hole.
- **Type each part separately, at its own pace.** Every part restarts its typing when the text around it
  changes, so the reply stutters at each seam.
- **Draw everything as it arrives, with no typing at all.** Simplest, and it gives up the sense of a
  model writing that the typing is for.

## Consequences

- A card can be up to about a second and a half late, the longest a reply's words take to type. In a
  tool-heavy turn that is the pace of the turn: each call appears once the words before it are done.
- The words of a reply are never cut short, so the typing a reader sees is the whole of what was
  written, once.
- The gate is read off the typing front, so the parts' building costs nothing more than it did: the
  same slice, with three extra comparisons for a run, a reminder and a break.
- A reply whose words arrive in one write and whose call follows types the words first and shows the
  call after them, even though both were known at once.
- `scripts/test-reply-typing.tsx` holds the rule: the words typing with the call held back, the call
  taking its place once they are done, a gallery and a thought row waiting the same way, a thought row
  whose call the reply never draws still taking its place, a reminder and a steer waiting for the words
  before them, a reply with no card typing all of it, and a long paragraph finishing inside the cap.
