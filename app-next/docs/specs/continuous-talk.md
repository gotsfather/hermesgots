# Continuous Talk

A persistent conversation with a selected bot, independent from its other sessions. This is a
**live feature** behind the host capability `continuous_talk`. Storybook moments remain fixtures
showing the same call surface, with no microphone, audio or host writes. The app opens the call from
the selected bot’s Main chat with the waveform launcher beside the dictation mic; Lineup opens the chosen bot first.

- **Screen:** `ContinuousTalkPreview` in `src/components/continuous-talk-preview.tsx`
- **Stories:** `Redesign/Screens/Continuous Talk`
- Shared design: [DESIGN.md](../../DESIGN.md).

## Moments

- **Listening** · `listening` · New in the app · phone
  Fullscreen call, selected bot, connection state, quiet signal, one background-work summary and
  four reachable controls. On tablet widths and desktop the medium experience floats over the current Place.
- **Speaking with captions** · `speaking` · New in the app · desktop
  More active waveform and optional current spoken sentence, not a permanent chat log.
- **Compact call** · `compact` · New in the app · phone
  Compact floating pill above the dock, with bot, state, timer, expansion, mute and end. Wide
  displays place it at the lower right. The underlying place remains usable.
- **Transcript** · `transcript` · New in the app · phone
  The recent dialogue on demand. Closing it returns to the listening or speaking surface.
- **Background work** · `activity` · New in the app · desktop
  Three real-shaped session rows with type, status and destination. Tapping one minimizes the call
  and opens the corresponding sample session; that navigation is demonstrative, not a host write.
- **Needs you** · `needs` · New in the app · phone
  A question or approval raised by a background session has a prominent row and opens the existing
  Code approval board after minimizing. Never treat a generic spoken yes as permission.
- **Microphone muted** · `muted` · New in the app · phone
  Unambiguous muted signal and action to unmute; the call and unrelated work continue.
- **Reconnecting** · `reconnecting` · New in the app · tablet
  Show a truthful connection state rather than a live listening cue; end remains available.
- **Call ended** · `ended` · New in the app · desktop
  End call leaves work running. Call again or return to the app.

- **Onboarding welcome** · `onboarding-welcome` · New in the app · phone
  The first launch for the synced app opens a short introduction, even if the selected bot already
  has a live or chained voice configured. It shows the ready mode and explains the two kinds of voice.
- **Practice conversation** · `onboarding-practice` · New in the app · phone
  A clearly marked practice call uses sample requests rather than a microphone or host. The reader
  tries a sample turn and sees the call state change.
- **Practice call controls** · `onboarding-controls` · New in the app · tablet
  Use the actual mute, captions and transcript controls on a sample conversation.
- **Practice background work** · `onboarding-work` · New in the app · desktop
  Try a simulated request for parallel Code, Research and Chat sessions; their ordinary call rows
  show how to open work separately. No session or approval is actually created.
- **Practice compact call** · `onboarding-compact` · New in the app · phone
  The same minimized call lets the reader return to the app and restore its appropriate size.
- **Tour complete** · `onboarding-complete` · New in the app · desktop
  Ending practice explains that delegated work would keep running; Start call is an explicit real
  launch, Done returns to the app. A Settings replay has no live launch action.

## Rules

- The tour's completion (or deliberate Skip tour) is one app-wide record in the sync group's
  `settings` document, not a bot field. Not now, closing or exiting practice do not complete it; replay in
  Settings › Learn Gots › Continuous Talk never erases completion or requires another bot's setup.
  The practice is local, ephemeral, and never starts a microphone, provider or real work. A live
  request needs a separate explicit Start call action after the tour, or a later ordinary launch.

- Use existing bot coin and theme colours; do not make a second bot avatar or a decorative
  assistant persona. State text accompanies the wave; respect reduced motion. All call controls
  have explicit accessible labels and at least 44 px hit targets.
- Exactly two presentations at each width: below 768 px, fullscreen or compact; at tablet width
  (768 px) and above, a 352 px medium floating card or compact. The underlying Gots navigation
  still uses its existing breakpoints; a compact pill clears the dock on upright tablets.
  The medium panel is nonmodal. Expand restores the width-appropriate presentation without
  restarting the conversation. No intermediate floating phone card or fullscreen tablet mode.
- Four controls: mute/unmute, captions, transcript, end. Captions are off initially except the
  speaking example. The conversation remains primary; work details and transcript are on demand.
  Do not interrupt speech for routine work updates. Keep the one attention row visible when needed.
- End call ends only the call, never a Code session, chat, or research mission. The selected profile
  is pinned for the lifetime of the call; start and work status come from the host, Code uses its
  normal Accept edits mode, and research opens at its ordinary brief. Open a waiting session for
  its ordinary approval card. The host keeps the dedicated chat and the admitted background work.
  The current call transcript is in memory, separate from the durable delegated turns in the normal chat.
- Configured upstream live voice is GPT-Live (WebRTC), Grok Voice, Gemini Live or ElevenLabs Realtime
  (ephemeral WebSocket credentials). Hosts without that upstream helper use continuous local turn
  detection with the selected Hermes speech-to-text and speech output. Mute releases input, end releases
  media, and a denied mic or failed voice connection stops the call without stopping the work. A transient GPT-Live disconnect shows Reconnecting and allows ten seconds for recovery; foreground voice turns continue recovering while the app is hidden. Fast-arriving socket audio stays queued in order until playback or interruption. Real vendor
  credentials and physical-device audio focus are not part of fixture validation. Calls end after two hours or an explicit disconnect; the host and client enforce the same limit. Mute stops the mic track and unmute obtains a new one. Background work polling runs only while visible and work is active or needs a refresh.
