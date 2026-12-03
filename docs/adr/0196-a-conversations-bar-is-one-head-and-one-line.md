# A conversation's bar is one head and one line, and the line is decided once

**Amends [ADR 0070](0070-the-status-line-is-muted-and-the-count-is-the-only-blue.md) and
[ADR 0076](0076-the-thread-decides-its-one-live-row-and-the-reply-draws-it.md)**: the reply's one live
row keeps its place, its renderer and its rule, and the bar over the thread now says the same words by
the answer that row already decided. It amends
[ADR 0165](0165-code-is-drawn-as-a-bots-chats-are.md) where a session's bar keeps the `centred`
arrangement, which no longer exists.

**A conversation's bar did not read as the rest of the app did.** Three things about it had drifted.
The title's block could be drawn `centred` — a grid, a spacer standing in for the leading control, and
the muted mark moved out into the actions — so the one arrangement a reader met on a code session was
the one no other screen had. The picture at the row's start arrived as three props (`botId`, `botMood`,
`showBot`), with `showBot` defaulting to true and `botId` falling back inside `Bot`, so a bar could not
say plainly that it draws no head. And the line under the title was a bare string each screen composed
for itself: a chat drew nothing at all at rest, a session drew its bot and repositories, and while a
reply streamed each screen worded the activity its own way while the reply's foot rotated another word
for the same moment.

**The bar reads from the left, on every screen.** `centred` is gone from `ChatHeader`, from the bar's
own hook and from the title press that used it; the new-room screen, its only other caller, reads left
with everything else. One row: the leading control (or the drawer's own button), the head, the title
over its line, the actions last, the muted mark beside the title.

**The head is one 40px picture, and only where no list stands beside the screen.** The head is a slot a
caller fills or leaves empty, sized by the bar (`size-10`, about 90% of the 44px the row used to wear).
A chat and a code session pass it only in single-pane view, because a list beside the pane already
draws the bot's face. 40px is below the 44px floor on purpose: that floor is a target's, and this is an
image — the row still stands at 44px because the leading control does.

**The line is one rule.** `barLine` (`src/lib/bar-line.ts`) answers, in this order, and the first that
answers is the whole line:

1. **The host being away** — `Host unreachable` where the device has a network, `You're offline` where
   it has none, and nothing else on the line (ADR 0071, ADR 0082).
2. **The words the thread's own live row is showing** — the `FootLine` the thread already decided
   (`threadLineOf`, ADR 0076), never a second reading of the reply. A line that carries only the count
   of subagents has no words, so it falls through: a bare number under a title reads as a count of the
   title.
3. **What the screen says when nothing is live** — a chat's bot's presence, worded by `presence.ts`'s
   own rule (`Online`, `Last seen 2 hr. ago`), and nothing where this device cannot answer for the bot
   at all.

A chat's line is therefore never empty while the device can say anything, which is the point: the bar
answers which chat this is and whether it is alive, and a hole where the line goes says neither.

**One word, drawn twice.** The kind a line is dressed in comes from `busy-words.ts`'s one rule
(`kindOf`), which the reply's foot and the bar both read, and the thread hands the bar the seed its own
row rotates from — the reply's row id where the reply draws the line, else the chat's. The bar buys no
own rotation: it is `useBusyWord(kind, seed)`, the same call the foot makes, so the title and the foot
cannot word one state differently. Only the reply's and the bar's 4s ticks can meet a few milliseconds
apart, which is a lag of one word and never a different state. The rotating word is not announced; the
plain state (`Thinking`, `Writing`) is, in `sr-only`, exactly as `StatusLine` already does (ADR 0087).

**Both lines stand.** ADR 0076's fear was two *producers* of one row — two rules that could word or
colour it differently. There is still one: the thread decides, and the bar repeats the decision it was
handed, for a different question than the row answers. The row is where a reader looks while reading
the reply, on the reply's edge, with the count of subagents riding it; the bar is where a reader looks
to know which chat this is. Neither gives way.

**What it does not decide.** A code session's line keeps its own words — its repositories — and takes
no live word from the thread: its bar names what the session works in (G4), and the repositories become
its only rule when they get one of their own. The current screen, which draws no away words of its own,
reads the thread's words and presence by this same rule and passes no away state it does not have.
Project Details keeps its subtitle, and a mission's and a meeting's line carry no live state.

## Considered options

- **Let the bar derive the words itself, from the reply's facts.** Rejected: that is the second
  producer ADR 0076 exists to prevent, and two readings of one reply can straddle a tick or a resolve
  and disagree.
- **Push the resolved word up from the thread instead of the seed.** Rejected: the word would be frozen
  between the thread's renders — the bar would say whatever the thread last drew, a token behind — while
  the seed is all the bar needs to draw the same word at the same moment.
- **Let the reply's foot give way, so the words stand in the bar alone.** Rejected: the foot is on the
  reply's edge, where a reader watching a reply looks; the bar answers a different question, so the two
  are not two answers to one (Q1).
- **A count in the bar when the line has no words.** Rejected: a number beside a title reads as a
  property of the title, and the count already has a home on the row that opens its sheet.
- **Leave a quiet chat's line empty.** Rejected (Q4): the line is a slot every screen fills, and an
  empty one under a title reads as a missing piece.

## Consequences

- **The bar is no longer empty at rest.** A chat whose bot this device has heard from says `Online`;
  the `away` sweep asserted the header carried no line of its own and now asserts the same words the
  rule answers.
- **The same words stand twice on one screen** — under the title and under the reply. That is the
  decision; a reader of a short thread may read it as a stutter.
- **A session's bar stops saying what it is running.** Anyone who watched that bar for progress reads
  the reply's foot instead.
- **A 40px picture is below the 44px target floor**, because an image is not a target; the row's 44px
  comes from its leading control.
- **The thread tells its screen the line only when its words change**, so a streamed token rebuilds the
  reply and not the route's bar.
