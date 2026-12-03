# A run's todo list is kept current by a refusal

**The question:** a coding run's plan is the one part of the work its reader can look at from the
phone while the run works, and models plan well and then stop reporting to it: the list is written at
the start, one item left in progress, and the run moves on without it. ADR 0068's progress note asks
for a list update with permission to leave the list alone when the plan hasn't moved, and ADR 0073
pinned that clause — both are words a model may pass over, and it does. The plan drifts exactly where
the user is looking.

**The decision: a run that has a list is refused its next tool call once twenty-five calls have gone
by without writing it** (`CALLS_BETWEEN_LIST` in `plugin/progress.py`, riding the hooks that already
count a silent stretch). The refusal's note names `todo_list`, asks for every item's current status,
and says the model must make this call again because this is not its last turn. It repeats on the
next call, up to three times (`MAX_LIST_REFUSALS`); after that the call runs and the stretch starts
over, so a model that will not write its list loses the ask and never the run. The list's own write is
never refused.

**Only a chat with a list is asked.** An unplanned run is not told to invent a plan, which keeps
ADR 0068's rule about a nudged plan being worth less than none where it still holds. Whether the chat
has one is read from its newest todo result in the profile's `state.db`, once per chat and process
(`todos.has_list`), because the hook runs inside Hermes's tool loop where the `SessionDB` the todos
route reads through is out of reach. That read walks the chat's compression lineage, since a plan
written before a compaction lives in the parent; a list cleared to nothing is no list; a write during
the run replaces the answer at once; and a store the plugin cannot read asks nothing, which is the
soft way to be wrong.

**The interval is the host's and does not follow the bot's level.** The four levels say how much the
bot talks, and the plan is read at every level, so a Quiet bot is asked at the same twenty-five calls
as a Chatty one, and Off — which turns the words' ask off — does not turn this one off. The number is
not a setting for the same reason ADR 0068 keeps its counts on the host: a count of tool calls is the
loop's business and is never shown to the reader.

**The note wears the progress reminder's opening.** The app draws nothing for the call a reminder
refuses by matching that one opening (`app/src/lib/progress-reminder.ts`), so a second note with an
opening of its own would reach the reader as an error card on work that never happened. The list's ask
is a progress reminder of another kind, and the developer view that shows reminders shows this one.

**The count is the run's, not the silence's.** It is per turn and starts at zero with each new turn,
like the words' stretch, and a call a policy refused is not counted as work. A write resets the calls
and the refusals it spent, and a write that clears the list ends the asks. The two counts can come due
on the same call: the words' ask goes first, because it is registered first, and the list's ask is the
next call — one refusal each, each asking for one thing.

**The cost, stated.** Twenty-five calls is a fixed idea of when a plan has gone stale, so a list that
genuinely has not moved is asked anyway and a model may write it unchanged to get through — the reason
ADR 0068 asked and did not enforce. The user chose the enforcement knowing that. A batch of parallel
calls can spend all three refusals inside one reply, so the cap is reached sooner than three model
turns would suggest; the run carries on either way. And the refusal costs a turn pair at twenty-five
calls — the note, then the write, then the call again.

**What holds it.** `plugin/tests/test_progress.py` (`TodoListTest`) pins the interval, the gate, the
cap, the per-turn reset, the cleared list, the lineage walk, the unreadable store, and the two counts
landing on one call; it also holds the note to the pinned opening, to `todo_list` and to the sentence
that says the reply is not the turn's last.
