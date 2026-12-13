# A Main's turn is published onto the run the app follows

**Amends [ADR 0160](0160-a-bot-s-main-is-its-host-s-bot-chat.md)**, whose rule stands: a bot's Main
is its host's Bot Chat, and the Desktop, the TUI and Gots read one conversation as the bot's own.

A Bot Chat is a **local** session the gateway's session authority owns. From Hermes 1.0, a
`POST /v1/runs` bound to one is *delivered* to that session's FIFO rather than run on the request
(`gateway/platforms/api_server_bot_chat.py`): the run keeps its id, its stop route and its receipt,
and the API server drives it from that receipt alone
(`api_server_runs._execute_run_via_live_owner`). Nothing else reaches the run — no text deltas, no
tool frames, and no `approval.request` or `clarify.request` — because the turn is not the request's.
So an app that follows runs, which is every screen Gots has, saw a Main's reply arrive only on the
transcript catch-up, and could never see or answer what its turn was waiting on. Side chats and Code
sessions are ordinary API sessions, which is why they were unaffected.

**The decision: the plugin publishes a delivered turn onto the run, from where the turn runs.**

- **Its writing and its calls** come off the live session's event stream, which the plugin observes
  in process (`bot_chat.py`), and are published as the run events the app already reads:
  `message.delta`, `message.interim`, `tool.started`, `tool.completed`. The generation is learned
  from the session's own `message.start` at the claim, so a turn the session ran before this one
  reaches no run.
- **Its prompts** come off the session's pending controls. An approval is published as
  `approval.request` and a question as the one-question set the app draws (`clarify.request`), and
  the run's status reads `waiting_for_approval` while either waits, so a list shows the chat waiting
  without the chat open.
- **An approval is answered through Hermes's own route.** `POST /v1/runs/{id}/approval` resolves the
  key `_run_approval_sessions` holds for the run; a delivered turn's queue is registered under the
  Bot Chat's own session key, so the plugin points the run at it when it publishes the prompt. The
  app's answer therefore lands on the queue the owner is blocked in, and Hermes's route marks the
  run answered as it does for any run.
- **A question is answered in process**, because Hermes's clarify route is the *admission's*, and a
  delivered turn has none. The plugin's clarify route settles the prompt through the session
  authority, with the actor a client's own answer uses: it subscribes, responds in the prompt's
  generation, and detaches. The clarify hold reads the plugin's projection of a delivered run
  (`bot_chat.projection_of`), so the answers a reader gave ahead still go in one at a time.

## What this costs, said plainly

- The plugin now reads five Hermes internals by name — `_run_statuses`, `_run_streams`,
  `_run_approval_sessions`, the session authority's `controls` and `event_stream.observers` — and
  `.github/scripts/check-hermes-internals.py` pins each of them, so a host that moves one says so on
  a pull request rather than on a Main that has gone quiet.
- A frame of a delivered turn reaches the app a beat after the session published it, on the loop
  rather than the agent's thread. That is the same beat any run's events take.
- A turn that a Desktop started before this run, on the same chat, is not relayed into it: the
  projection binds to the first claim the session displays after the run was delivered.

## Alternatives considered

- **Run the turn on the request** (bind the Bot Chat as an API conversation). Hermes refuses it as a
  second writer beside the FIFO's owner (`permission_denied`), and ADR 0160 put the chat in the
  authority's hands precisely so the two surfaces answer with one conversation.
- **Give Main its own API session and leave the Bot Chat to the Desktop.** Every screen would work
  at once, and the bot's Main would stop being the conversation the Desktop and the TUI show it as.
  That is ADR 0160's decision, and this change does not reopen it.
- **Publish the prompts only.** It fixes the card the reader could not answer, and leaves a Main's
  turn with no live text and no tool cards while every other chat has both.
