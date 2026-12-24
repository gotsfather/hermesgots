# A provider speed test runs on the host

(2026-12-24)

Settings › Developer › **Speed test** gives the same coding job to one model on several providers
and compares how each did. It is built in the plugin (`plugin/speed_test.py`): the app starts a test,
reads it back and can stop it, and the test runs to the end with the app closed.

**The job is fixed and checked by the plugin, not by the bot.** Each session gets a fresh copy of
`plugin/speed_task/workspace` (four functions of a small ledger to write so that its unit tests pass)
in a folder of its own, posted as an ordinary `/v1/runs` run naming the contestant's `provider` and
`model`. After the run, the plugin runs `speed_task/check.py`, which the agent never sees, over the
folder: cases the visible tests don't hold. A session passes only when all of them pass, so a reply
that says it is done over a broken module fails.

**The figures come from Hermes's own per-call hook.** `post_api_request` gives each model call its
start, its first streamed chunk, its end, its tokens (cache reads and writes apart) and the
provider, model and response model that served it. Each session gives one value per figure; a
contestant shows the median of its sessions with the lowest and highest beside it:

- **Job time**: the run's own created-to-finished time, tools included, over passed sessions only.
- **First token**: a session's median time from a model request to its first streamed chunk.
- **Output speed**: output tokens over the time from first chunk to end, summed over the calls.
- **Cache reads**: cache-read tokens over prompt tokens, or no figure where the provider reports none.
- **Cost**: Hermes's own session cost, or none where Hermes has no price for the model.

**A fallback is left out, not averaged in.** A call served by another provider, model or endpoint
than the one asked for marks its session as fallen back, and that session counts in no figure.
Hermes names every `providers:` endpoint `custom` on the call, so `custom` matches any provider that
isn't a built-in by that name and the endpoint address decides. A response model unlike the one asked
for (a dated version, another build) is shown as *served as*.

**Order is the reader's choice, and one at a time is the default.** *One at a time* runs every
session in turn, round-robin over the contestants, so no two share the host or a rate limit and a
slow hour lands on everyone. *Side by side* gives each contestant a lane: its sessions in a row, the
lanes together, which is quicker and shares the host's CPU between the tools. One test runs per
profile at a time.

**A test cleans up after itself.** A session's folder is deleted once it is checked, and its Hermes
session through Hermes's own `DELETE /api/sessions/{id}`. What stays is the test's record, one JSON
file under `plugin-data/gots/speed-tests/`, the newest 20 kept. A test the host was restarted under
reads as interrupted.

## Considered and rejected

- **Timing from the app.** First token and speed measured on the phone include its network and stop
  when the app sleeps; the plugin's hook measures the provider alone and keeps going.
- **Calling providers directly from the plugin.** It would skip Hermes's own provider resolution,
  credentials and prompt caching, which are what a bot's real sessions run through.
- **The bot judging its own work.** A model that says DONE is not evidence; the hidden check is.
- **Averages.** Five sessions are few; a median with the range shows the spread one slow session
  would hide.

## Consequences

- Every session spends real tokens on the reader's accounts: 5 sessions on 3 providers is 15 runs.
- The job needs the local terminal backend, since the session's folder is on the host.
- The test runs the agent's own module on the host, as the agent itself already did.
