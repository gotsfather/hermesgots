# What the reader sends stands in the thread from the press until the host holds it

Haseeb reported a message sent while a turn ran a long tool call: it reached Hermes, and the thread showed
nothing of it until the turn came back, so it looked as if it had not been sent. Reproduced against the
mock, three ways in had a gap between the press and the host's own record of the message:

- **A steer.** Hermes writes a steer's row only once the agent reads it, after the tool call that is
  running. Until then chat-next drew it only on the live turn, and that turn is rebuilt from nothing when
  the run is joined again (a phone coming back, a stream that reconnects) or is not there yet (a run the
  page had not joined). Then [ADR 0203](0203-a-reply-types-its-words-and-what-follows-them-waits.md) held
  it behind the reply's typing, and a rejoined reply types out again from its start.
- **A share into a running chat.** The share sheet posted the turn itself, into a chat chat-next draws from
  the host. Hermes admits a turn posted while another runs to the session's own line (`queued`, no row,
  upstream `api_server_runs.py`, read 2026-12-09), so the thread drew nothing until the running turn ended:
  23s on the mock.
- **A queued message.** Its row went when the plugin answered, a beat before the plugin's item reached
  the thread's state.

**The decision: whatever the reader sends is drawn at the press and stays drawn until the host's own
record of it is on screen in its place.**

- **A steer is kept beside the live turn** (`ThreadState.steering`, kept on the device) and stands at the
  foot of the last turn wherever that turn holds no part for it. It goes when the transcript's row lands,
  when the run ends (one Hermes hands back unread is the plugin's queued message, which the queue draws),
  when a new turn is sent, or when the host says nothing runs.
- **A steer does not wait for the typing.** This narrows ADR 0203's third condition: an approval card and a
  compaction divider still wait for their offset, and a steer past the typing stands under the words typed
  so far, taking its place once the typing reaches it. The reader's own words moving down a line as the
  reply above them types is a smaller fault than their words leaving the thread.
- **A share into a chat-next chat is handed to the chat** (`Handover.queue`), as a new chat's first message
  is (ADR 0111): the thread sends it, and queues it where the host lists a run for the session.
- **A queued message's echo stands until the plugin's item is drawn**, or five seconds pass.

## Considered

- **Post the share as a turn and draw it from the run.** The run Hermes queues writes no row and streams
  nothing until it starts, so there is nothing to draw it from.
- **Re-add a steer to the rebuilt live turn.** The replay would type the reply out below it, and the steer
  would stand above words it was sent after.
