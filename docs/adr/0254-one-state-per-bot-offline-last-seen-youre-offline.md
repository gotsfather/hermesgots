# One state per bot: Offline, Last seen, You're offline

**Amends [ADR 0082](0082-a-host-the-header-is-calling-away-is-read-at-the-busy-pace.md)** on two
points — a chat names its host on the second missed read, not the first, and a read waits thirty
seconds rather than fifteen — and the sentence
[ADR 0071](0071-away-is-the-headers-word-and-a-refused-message-stays-in-the-thread.md) gave it.

A chat said `Host unreachable` after one read that got no answer. On a phone that is often the wrong
sentence: a fetch that fails in milliseconds is a radio handing over, not a host that is gone, and a
host busy enough to queue a read loses one without being gone — ADR 0082 records a code session's
open losing fifteen seconds as ordinary. The page then also cut every send made while it said so to
four seconds, so the wrong sentence cost a message.

The word itself was the second problem. `Host unreachable` was the app's fourth state for a bot,
after `Online`, `Last seen …` and `You're offline`, and it was the only one that said nothing a
reader could act on: a host this device has never reached is `Offline`, and each screen decided
which of the four it said, from a different fact.

**One account of a bot's host, set by whoever heard from it and read by every screen.** `host-state.ts`
holds, per connection, how many reads in a row got no answer and when the host last answered. A page's
timer, a screen's own read and the chat-list pass all write to it; a bot's row, its door, its chat's
bar and its profile all read it, and `presence.ts` composes the one sentence each of them draws. The
rule that turns misses into a state is `chatAway` in `away.ts`: two misses in a row, or one where this
device has no network — nothing can be read while it is off, so waiting for a second miss would only
silence the header where `You're offline` is the answer.

**Four words, and the fourth is gone.** `Online` while the host answers; `Last seen 2 hr. ago` while
it does not and this device heard it before; `Offline` while it does not and this device never has;
`You're offline` while this device has no network at all, which outranks the other three because no
host can be reached from it. `Host unreachable` is deleted rather than reworded: a host that was never
seen is not unreachable, it is offline.

**A read waits thirty seconds.** `READ_TIMEOUT_MS` is 30 000, not 15 000. A host that queues a read
behind its own work answers inside that, and a slow answer is worth more than a state that is wrong.

**A read the wire refused is tried again, at 2, 4 and 6 seconds.** `retry.ts` wraps every request that
goes out through `net-watch.ts`'s `ask`, so no client knows the rule. Three failures qualify: the
connection was refused, it dropped, or the radio was changing. A read that ran out its own thirty
seconds does not — the host accepted the connection and said nothing, and three more waits would keep
a page from drawing any state at all. A page that went does not either: its signal has aborted. A send
is never tried again, because a request that died on the wire may have reached the host, and sending a
message twice is worse than reporting it not sent.

**A page following a run keeps reading its transcript while a read has missed.** The timer used to
leave that read out until the page was away, which would have made the second miss unreachable and the
words impossible while a run was joined. It now leaves it out only while nothing has missed.

This amends ADR 0082's "What this deliberately does not decide", which rejected a retry before the
words go up and a longer read timeout. Both are taken here, on the report that the words were wrong
more often than they were late. Everything else in ADR 0082 stands: the ramp from the busy pace after
a miss and its cap, any answer taking the words back, and a device with no network keeping the app's
own rule.

## Considered options

- **Only a timeout naming the host at once, a fast failure needing two.** Rejected: a busy host loses
  a read to its own queue often enough that ADR 0082 was written about it, and the report this comes
  from is that case.
- **Raising the read timeout alone.** Rejected by the user's own report: one slow read would still be
  the whole state, and every read on every screen would still wait.
- **Retrying sends as well.** Rejected: a POST that failed on the wire may have been written by the
  host, and a retried message is a duplicate turn.
- **Keeping `Host unreachable` for a host never seen.** Rejected: four words where one of them tells
  the reader nothing, and the user asked for three.
- **A shared reachability probe every screen reads, so one read's miss names the host for all.**
  Left out: the store is the seam it would go in, and this change does not need it yet.

## Consequences

- A host that refuses at once is named after about 26 seconds (twelve seconds of retries, two
  seconds, twelve more); a host that accepts the connection and hangs, after about 62 (thirty, two,
  thirty). Both are slower than the fifteen seconds ADR 0082 promised, deliberately.
- Every read on every screen may now wait thirty seconds before it is treated as lost, and the Code
  screen's four-second read budget for a cold start is unaffected only where it names its own.
- The chat-list pass has one miss to give, so a bot whose pass fails still reads `Last seen …` on its
  row on the next pass's word, while its open chat counts its own reads.
- The gates: `test-away.mjs` pins the four sentences and the rule, `test-presence.mjs` the sentence
  per state, `test-host-state.mjs` the one store, `test-retry.mjs` the retries and what is not
  retried, and one component case in `test-chat-next-mount.tsx` pins that a single missed read names
  nothing, watched failing with the rule set back to one miss.
- The component tier turns the waits off (`setWireRetryWaits([])` in `scripts/component-kit.tsx`):
  those cases count reads and pace, and a twelve-second retry would make each of them minutes long.
  What the waits are is pinned where they live, in `test-retry.mjs`, and the end-to-end `away` flow
  runs against the real waits.
