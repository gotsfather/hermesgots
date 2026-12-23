# Continuous Talk

A persistent conversation with a selected bot, independent from its other sessions. This is a
**design proposal only**, not a microphone or host integration. Every moment is a fixture; no call
is established, no audio is generated or captured, no session is created, and no work is sent.
The existing Code/Threads/Research boards supply realistic background context.

- **Screen:** `ContinuousTalkPreview` in `src/components/continuous-talk-preview.tsx`
- **Stories:** `Redesign/Screens/Continuous Talk`
- Shared design: [DESIGN.md](../../DESIGN.md).

## Moments

- **Listening** · `listening` · Needs plugin work · phone
  Fullscreen call, selected bot, connection state, quiet signal, one background-work summary and
  four reachable controls. On rail and desktop the same experience floats over the current place.
- **Speaking with captions** · `speaking` · Needs plugin work · desktop
  More active waveform and optional current spoken sentence, not a permanent chat log.
- **Floating on a phone** · `floating` · Needs plugin work · phone
  An alternative floating call card with the same controls and status, keeping the underlying Place
  accessible; use the expand icon to switch to fullscreen and the chevron to minimize.
- **Minimized call** · `compact` · Needs plugin work · phone
  Compact floating pill above the dock, with bot, state, timer, expansion, mute and end. Wide
  displays place it at the lower right. The underlying place remains usable.
- **Transcript** · `transcript` · Needs plugin work · phone
  The recent dialogue on demand. Closing it returns to the listening or speaking surface.
- **Background work** · `activity` · Needs plugin work · desktop
  Three real-shaped session rows with type, status and destination. Tapping one minimizes the call
  and opens the corresponding sample session; that navigation is demonstrative, not a host write.
- **Needs you** · `needs` · Needs plugin work · phone
  A question or approval raised by a background session has a prominent row and opens the existing
  Code approval board after minimizing. Never treat a generic spoken yes as permission.
- **Microphone muted** · `muted` · Needs plugin work · phone
  Unambiguous muted signal and action to unmute; the call and unrelated work continue.
- **Reconnecting** · `reconnecting` · Needs plugin work · tablet
  Show a truthful connection state rather than a live listening cue; end remains available.
- **Call ended** · `ended` · Needs plugin work · desktop
  End call leaves work running. Call again or return to the app.

## Rules

- Use existing bot coin and theme colours; do not make a second bot avatar or a decorative
  assistant persona. State text accompanies the wave; respect reduced motion. All call controls
  have explicit accessible labels and at least 44 px hit targets.
- Default to fullscreen in Gots' phone layout (including upright tablets). On rail and desktop,
  use a 352 px floating panel over the current Place; no dimming or modal takeover of the workspace.
  The floating panel is a second mobile variant; the compact pill is the minimized state on all sizes. The user can
  return to the full call without starting another conversation.
- Four controls: mute/unmute, captions, transcript, end. Captions are off initially except the
  speaking example. The conversation remains primary; work details and transcript are on demand.
  Do not interrupt speech for routine work updates. Keep the one attention row visible when needed.
- The prototype's controls are in-memory and reversible. End call ends only the call, never a Code
  session, chat, or research mission. For actual integration later, the host must verify start and
  status, bind work to the selected bot/project, respect existing approvals, and keep sessions alive
  with the client closed. Capability/provider discovery, real audio transport, transcript persistence,
  native audio focus, device permissions and host-side session actions are explicitly out of scope.
