---
status: accepted
---

# A room's row glances at the rooms that moved

A room's row named its members and nothing else. The Host's list (`groups.list`) carries a room's
name, roster, clock and newest log sequence, but not its last message or who is at work, so a row
could not say either without reading the room (ADR 0120 explains why the projection didn't).

**The projection glances at a room only when it moved.** `chat_records` remembers, per room, the log
sequence its last glance read to. A room whose `latest_seq` moved since then, or that was at work at
its last glance, gets one `groups.state` (who is at work) and, where the log moved, one `groups.log`
read of its newest 16 rows (its last message). A room at rest costs nothing. A projection reads at most
six rooms and only from what is left of the merge's budget, so a burst of moved rooms is caught up
over the next projections rather than holding up the chat list. A glance that can't be read leaves the
row with the one it had.

**The glance rides the record as `value.glance`:** `{ working, activity, last? }`, where `last` is
`{ seq, text?, files?, memberId? }`, with no `memberId` for the user's own message. The Host's clock does
not move when a member starts or stops, so a glance that changed moves the record's `at` to when it was
seen. Without that, a device whose copy already has the room's clock would never merge the change.
`updatedAt` stays the Host's own, and that is what the list sorts by.

**The row reads it in one line:** "Ada is answering…" while a member works, else the last message
("Ada: …", "You: …", or the files it carried), else the members' names as before. An older plugin
sends no glance, so its rows keep the names.

**What follows, and is accepted.** The row is as fresh as the chat list's last read: the projection
keeps one answer for two seconds, and the app reads the list on its own schedule. A room that was at
work is glanced at on every projection until it stops, which costs one `groups.state` per working
room. That is bounded by the six reads a projection makes.
