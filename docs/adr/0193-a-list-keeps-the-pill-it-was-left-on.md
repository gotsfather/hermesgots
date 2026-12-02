# A list keeps the pill it was left on

**Amends [ADR 0145](0145-a-bots-list-searches-in-its-bar.md),
whose "the one pressed is remembered on this device" was one list's rule, and the record that drew
Code's pills.**

The Chat list remembered the pill a reader pressed; Code's list reset to All on every open. A device
that keeps a pill for one list and forgets it for its neighbour is a difference nobody chose, and with
Projects gaining its own two pills it would have been three lists with two habits.

**So every list that draws pills keeps the one it was left on, in this device's `chatFilters` map
under the list's own address — `/chat`, `/code`, `/projects` — and a device that never pressed one
opens on the list's first pill.**

The kept value is read against the pills the screen actually holds: one this list does not offer
reads as its first pill, so a value kept by another list, or by an older build, can never land a
reader on a pill their screen cannot draw. A control that narrows to *something* rather than by a
fixed word — Code's project chips — is not a pill for this rule: it narrows what is drawn and writes
nothing, so the list opens on the last named pill.

## Considered options

- **A validator per list** (`isChatFilter`, and an `isCodeFilter` beside it). Two functions to keep in
  step with two pill sets, where the pills the screen already holds answer the same question.
- **Remembering Code's project chip.** The project can be archived or deleted, and a list reopening
  narrowed to a project nobody remembers choosing reads as an empty list for no visible reason.
- **Leaving Code out.** Then two of three lists remember a pill and the third does not, which is the
  drift this record exists to close.

## Consequences

- `useChatFilter`'s guard stops being a chat-list validator and becomes "is this one of the pills I
  draw"; `isChatFilter` retires with its one caller.
- `Settings.chatFilters` holds the pills of every list that keeps one, so its value widens from
  `ChatFilter` to the named pills the app's lists draw. The map stays this device's: it is not in
  `APPEARANCE_FIELDS` and never travels to another device.
- Pills kept under a bot's id by an older build stay unread, and are never migrated: a list is keyed
  by its address now, and a stale key can only cost one unused string.
