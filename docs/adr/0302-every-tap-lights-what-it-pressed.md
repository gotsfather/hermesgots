---
status: accepted
---

# Every tap lights what it pressed

The new app drew nothing when a finger came down. `-webkit-tap-highlight-color` is transparent,
Tailwind's `hover:` only applies where the device can hover, and only one control had an `active:`
style, so on Android a tap showed nothing until the next page moved. A page change also holds its
old page still while the next one draws (`holdPage`, `HOLD_MS` 300ms, #444) inside a view
transition, which freezes the screen on the old page's snapshot. Measured on the entry-motion
fixture at 390px with 4x CPU, a finger lifting off a thread row saw a still, unlit screen for
230 to 700ms before the slide began.

`watchPresses` (`app-next/src/lib/press.ts`) is one capture listener on the document that lights the
closest button, link, tab, option, menu item, switch, checkbox label or `[data-press]` element under
the finger with Material 3's pressed state layer: the control's own ink (`currentColor`) at 10%
(`md.sys.state.pressed.state-layer-opacity`), drawn as a background image on the control itself
(`[data-pressed]` in `index.css`). A mouse lights at once; a touch lights after Android's 100ms tap
timeout or as it lifts, whichever comes first, so a scroll that begins on a row doesn't flash it,
and a drift past `HOLD_SLOP_PX` lets go. A press stays lit for at least 225ms and fades over 375ms,
Material Web's ripple timings. Fields, disabled controls and anything under `[data-press="off"]`
never light. Because the layer is on the control, the old page's snapshot carries it, so the row
the reader pressed stays lit for the whole hold instead of a still page.

## Considered options

- **An `active:` class on every control.** Rejected: 343 hand-written buttons would each have to
  remember it, Chrome delays `:active` inside scrollers, and `:active` is already gone when the
  click handler takes the snapshot, so the frozen frame would show nothing.
- **A ripple that grows from the finger.** Rejected for now: the snapshot freezes it at its first,
  smallest frame during the hold, which reads worse than a flat layer.
- **An overlay element drawn over the control.** Rejected: it sits outside the page's
  view-transition group, so it would stay in place while the page slides, and it ignores the
  control's clip.
- **Shortening `HOLD_MS`.** Left alone: it is what keeps a chat from sliding in blank (#444), and the press
  layer now fills the hold.
