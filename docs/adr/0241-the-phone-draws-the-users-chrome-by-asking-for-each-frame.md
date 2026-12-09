# The phone draws the user's Chrome by asking for each frame

ADR 0240 lets the user take their Chrome over from a WebBridge bot, but they still had to be at that
computer to do anything with it. The point of taking over is usually the opposite: the bot is stuck
on a sign-in or a check while the user is away, holding only their phone.

The built-in browser's screen is fed a screencast over a CDP socket the plugin holds (ADR 0223).
WebBridge has no socket to hold: its daemon answers one `POST /command` at a time, and its `cdp`
action runs one CDP method in a tab group's current tab and answers the result.

**The decision: the plugin asks the daemon for each frame, and the app draws it with the built-in
browser's own screen.**

- `GET webbridge/view` reads the tab's address and title (`Page.getNavigationHistory`) and its size
  (`Page.getLayoutMetrics`); `GET webbridge/frame` is a `Page.captureScreenshot` JPEG at quality 60,
  kept for 0.3 s so two readers cost one capture; `POST webbridge/input` sends the built-in pump's own
  `Input.*` events, at the tap's fraction of the measured size (`webbridge_view.py`).
- The tab is the task's group (`gots-<task>`): the Browser tab's row names it, and a screen that names
  none draws the newest WebBridge task.
- Input is refused (`not_held`) until the user holds the browser, so the user and the bot never drive
  one page at once.
- No script runs in the user's page while page scripts are off: Back is a history entry, not
  `history.back()`. The one script, which field a tap focused, is asked only when they are on, so with
  them off the screen shows a keyboard button beside the holder instead of opening on a tap.
- The app's screen is the built-in one (`routes/browser.tsx`) with its four calls swapped
  (`?chrome=<row>`), so zoom, the address, the typing dialog and the holder are one screen for both.

## Considered options

- **A CDP shim over the daemon that feeds the existing pump.** Rejected for the reason ADR 0231
  gives: the pump waits on events, and the daemon only answers requests.
- **A screen of its own for WebBridge.** Rejected: everything a reader does to the page is the same,
  and two screens would drift.
- **Always ask which field a tap focused.** Rejected: page scripts off means no script runs in the
  user's pages at all (ADR 0231), and that promise is worth one more tap.

## Consequences

- A frame is a round trip to the user's computer, often over a tunnel, so the screen asks every
  800 ms, not 400 ms: about one frame a second.
- Unverified on a real daemon: whether Chrome captures a tab that is in the background, in a
  minimised window or on a locked screen. A capture that hangs answers the daemon's timeout and the
  screen says it; a blank one draws blank.
- Text typed in the dialog goes from the phone to the plugin to the daemon as `Input.insertText`.
  It is never a message, so the model never sees it.
