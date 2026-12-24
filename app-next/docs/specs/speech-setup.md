# Host STT setup

A nonmodal, opt-in walkthrough of a bot’s actual Profile, Providers, Speech to text model picker and Host STT switch. No parallel wizard edits settings. The existing per-bot controls remain usable.

- **Screen:** ProfilePlace, ProvidersPage, ModelChooser, HostSttGuide and GuideTip.
- **Stories:** Redesign/Screens/Host STT setup.

## Moments

- **Offer help** · `intro` · New in the app
  First enable offers optional help.
- **Host or cloud** · `route` · New in the app
  Branch between faster-whisper on Hermes or a cloud provider.
- **Find Add new provider** · `add-provider` · New in the app
  Highlight the profile’s actual provider row.
- **Select a speech provider** · `providers` · New in the app
  Select any listed speech provider in the actual Providers screen.
- **Keep a saved key** · `existing-key` · New in the app
  Reuse the key already held, without writing it again.
- **Configure a new provider** · `new-key` · New in the app
  Enter and save a key in the actual key editor.
- **Go back to profile** · `return` · New in the app
  A tip points to Back after successful configuration.
- **Find Speech to text** · `model` · New in the app
  Point to the real model picker row.
- **Choose a model** · `picker` · New in the app
  Pick a model in the host’s existing chooser.
- **Enable Host STT** · `enable` · New in the app
  Point to the actual switch after a model is chosen.
- **Try in a new thread** · `practice` · New in the app
  Optional continuation into the actual new thread’s composer, only after acceptance.

## Rules

- First activation on capable hosts offers a guide. Declining help keeps the existing settings;
  future changes use the ordinary switch. The device-local setup marker belongs to that bot and
  is removed with it. Existing older hosts cannot be offered controls they do not have.
- Only the local-versus-cloud branch is asked in a tip; individual services and models are selected
  on real app pages. Existing credentials can be kept and no masked value is sent back as a key.
  The selected model is explicitly set on its host, even while STT is off.
- Enable is a separate, explicit action on the real switch. Before entering practice, the host’s
  readiness and provider are confirmed. If it is not ready, the app does not open practice.
- Tips are nonmodal; close or navigate freely. Highlighted app controls remain interactive, and
  tips in existing modal sheets remain inside those sheets.
- Host STT and device-wide AI Dictation are separate. No device model or setting is changed here.
  See [Host STT practice](host-stt-practice.md) for the actual composer test, and
  [AI Dictation setup](ai-dictation-setup.md) for native device settings.
