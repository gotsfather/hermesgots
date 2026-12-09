# The user can take their Chrome over from a WebBridge bot

ADR 0231 left Take over to the built-in browser, on the grounds that the user is sitting at their own
Chrome. That only holds when they are. A bot working in the user's Chrome reaches a sign-in, a second
factor or a check it can't pass, and the user, who may be away from that computer or simply wants the
bot out of a page they are typing a password into, has no way to tell it to stand aside: the bot can
go on clicking in the page under their hands.

**The decision: a bot's WebBridge browser has a holder, `bot` or `human`, as the built-in browser
does, and while the user holds it every `webbridge_*` tool is refused as `webbridge_held`.**

- `GET` and `POST webbridge/control` read and move the holder (`webbridge.py`), feature
  `webbridge_control`. The read asks no daemon, so the Browser tab reads it with its list and never
  wakes a sleeping computer for it.
- The hold is enforced where the mode is (`webbridge_tools.before_tool`, and the tool's own handler),
  and a tool the mode switched off still answers `webbridge_off` first: being off is the truer reason.
- It is kept in memory per bot, like the built-in hold: a restarted host gives the browser back to the
  bot, the state every turn starts from.
- The app takes it over where it takes the built-in browser over: the holder on the browser screen,
  which ADR 0241 opens on the user's Chrome. No row of its own in the Browser tab.

## Considered options

- **One hold for both browsers.** Rejected: they are different browsers, and a user signing in at
  their Chrome has no reason to stop the bot's headless browsing for another task.
- **A hold per tab group.** Rejected for now: the user takes over a browser, not a task, and one
  group's page can be the next group's sign-in.

## Consequences

- The phone does not yet draw the user's Chrome or send it taps; the user finishes at their computer.
  Drawing it is the next step: polled `Page.captureScreenshot` and `Input.*` through the daemon's
  `cdp` action, since its request-and-answer API has no screencast.
- Giving it back starts no turn: the bot was told to stop and wait, and the user's next message is
  what sends it on, as with the built-in hold.
