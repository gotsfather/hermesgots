# AI Dictation setup

Device-wide coaching in Settings › Dictation, using Android’s Bubble and the Mac’s Hold to dictate card. This is separate from Host STT and never needs a bot, host, cloud account or provider.

- **Screens:** real native settings cards, real LocalModelSheet, and a disposable practice recording.
- **Stories:** Redesign/Screens/AI Dictation setup.

## Moments

- **Offer help at the switch** · `intro` · New in the app
  Help is opt-in. The native switch stays off.
- **Find the Model row** · `model` · New in the app
  Highlight the real row while AI Dictation stays off.
- **Real model picker** · `picker` · New in the app
  The existing picker presents available models and their downloads, not a second list.
- **Downloading model** · `downloading` · New in the app
  Existing Model row shows progress. Return when ready.
- **Turn on AI Dictation** · `downloaded` · New in the app
  The user turns on the actual switch after the selected model is ready.
- **Offer local practice** · `try` · New in the app
  Optional test using the real local recording components.
- **Local practice** · `practice` · New in the app
  Record a sample in device settings.
- **Local transcript** · `heard` · New in the app
  Review the returned words and try again, skip or continue.
- **Practice complete** · `done` · New in the app
  The enabled state and number of successful takes.
- **Download failed** · `failed` · New in the app
  The real model picker allows retry or another choice.

## Rules

- AI Dictation is a device setting, separate from bot/host configuration. The coach is nonmodal, highlights the actual control and does not block navigation. Every tip can be dismissed. First enable offers help; declining uses ordinary controls, and a subsequent enable without a ready model opens the actual model picker without enabling.
- The permission/capability rules of Bubble and Hold remain in force. The model row is revealed while preparing AI, without changing its effective device preference. On Mac, the implicit off state is pinned off only before opening the real model picker, so selecting a first model is not mistaken for enabling.
- Choosing/downloading models, pending progress, stop/retry, and optional developer-enabled Smart cleanup use existing native settings and the native download service. Downloads may continue while guidance is closed.
- The real switch verifies a ready selected model before enabling and verifies the native state. The device-local onboarding-seen record does not sync. Returning devices keep ordinary controls.
- Practice is explicitly opted into after enabling. Two optional recordings use the real local PCM/Dune recording and native transcriber, bypassing host metadata and cloud STT. The disposable practice transcript is never sent or saved. Skip or exit does not undo the configured device setting. Native mic permission is still requested by the existing recorder.
