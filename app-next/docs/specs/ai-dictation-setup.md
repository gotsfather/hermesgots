# AI Dictation setup

Device-wide native onboarding in Settings › Dictation, from the AI Dictation switch in Android's Bubble and the Mac's Hold to dictate card. It is not Host STT, and never configures a bot or provider.

- **Screen:** AIDictationSetupFlow, mounted by AIDictationSetup from the native settings cards.
- **Stories:** Redesign/Screens/AI Dictation setup.

## Moments

- **Welcome** · `intro` · New in the app
  On-device audio processing, offline after download; device-wide scope.
- **Choose an on-device model** · `model` · New in the app
  Native model rows with sizes and download actions. Enable & test waits for a selected ready model.
- **Downloading model** · `downloading` · New in the app
  The selected model's progress and Stop in the real model picker rows.
- **Model ready** · `downloaded` · New in the app
  A ready chosen model, with the Enable & test action available.
- **Local practice** · `practice` · New in the app
  An optional sample, heard only through the local model.
- **Local transcript** · `heard` · New in the app
  The words the device returned in a disposable practice draft.
- **Ready** · `done` · New in the app
  AI Dictation enabled for this device and honest practice count.
- **Download failed** · `failed` · New in the app
  A failed download, with reason and the real retry/download action available.

## Rules

- AI Dictation replaces the surface label Local Transcription, not its stored setting. First enable
  opens this dedicated wizard on supported native devices; a device that has already configured it
  keeps its normal switch and model/cleanup picker. Existing enabled ready models do not require a
  wizard; turning their switch off remembers the setup. Bubble and Hold permission walks stay separate.
- Model choices, downloads, progress/cancellation, chosen model and optional developer-enabled Smart
  cleanup use the device's existing native model picker rows and one live model state hook. There
  is no host catalogue, API key, bot picker or provider in this flow. Model downloads may continue
  under the native download service after the wizard closes. On Mac, the effective off state is
  kept off while choosing a first model, rather than letting an implicit model choice turn it on.
- Enable & test verifies that the native model is ready, writes the existing local transcription
  switch on, and verifies the native state. The completion record is device-only; it is not synced.
- Two optional real recordings use the native bridge and the composer Dune recorder, never a Hermes
  connection. No chat or dictation-history write. Audio and practice text stay on the device.
- Host STT has a separate onboarding flow on the bot profile. Its practice always uses that bot's
  Hermes host, independent of AI Dictation. Ordinary composer behavior still prioritizes AI
  Dictation when enabled.
