# Speech-to-text setup

The first-run sheet on a bot's profile, with a five-step journey from what dictation does to testing the chosen route. Returning bots keep the ordinary model picker and host switch.

- **Screen:** SpeechSetupFlow, mounted by SpeechSetupLive from the bot profile.
- **Stories:** Redesign/Screens/Speech-to-text setup.

## Moments

- **Welcome** · `intro` · New in the app
  What dictation does, a Get started action and Not now.
- **Options and existing setup** · `choose` · New in the app
  The available local device, host local and cloud options, with their actual credential status.
- **Configured provider** · `configure` · New in the app
  The host's existing model, masked key and optional endpoint; leave the key field empty to retain it.
- **Provider needs a key** · `new-key` · New in the app
  Inline key entry for the selected provider, and an unavailable Enable & test until it is supplied.
- **On-device model** · `device` · New in the app
  Device-wide scope and a model picker, with Continue held until the model is ready.
- **Practice with your bot** · `practice` · New in the app
  The first optional sample phrase and the same recorder the composer uses.
- **Practice transcript** · `heard` · New in the app
  The heard words and Next test; no message was sent.
- **Ready** · `done` · New in the app
  Enabled and the honest number of completed practice takes.
- **Checking options** · `loading` · New in the app
  A bounded catalogue read in progress; device setup stays independent.
- **Options unavailable** · `failed` · New in the app
  A retryable failed catalogue read, never a fabricated provider.

## Rules

- First enable on a bot with the host's speech catalogue and settings capabilities opens the wizard
  instead of immediately toggling it. A host whose enabled setting resolves to no provider also offers setup.
  Already enabled bots with a resolved provider retain normal settings; disabling an existing setting
  records a device-local setup marker, as does a successful guided host setup.
  The marker belongs to that bot; deleting the bot deletes the marker. Older hosts retain their switch.
  The Advanced › Speech-to-text enable write uses the same first-enable interception.
- Provider choices come from the host's existing speech read; no model, credential or endpoint is invented.
  A configured credential is masked; an empty key field does not replace it. Credential writes only
  happen on Enable & test and only when supported. A host model choice explicitly selects its provider.
  On-device native models use the same local model sheet and its download progress. This choice is
  device-wide and does not change the selected bot's host. Changing a host provider leaves an existing
  local override alone unless the user explicitly chooses to use the host on this device too.
- Enable & test writes only the selected setup, checks the host's actual enabled and resolved readiness
  or the native selected-model state, and then allows two user-triggered microphone practice takes.
  The real composer recorder chooses Dune for live cloud or native speech, compact recording for
  batch providers. Host practice is explicitly scoped to the selected host, independent of the existing
  device override. No chat is sent, and practice is not written to dictation history. Stop brings
  the resulting transcript into a disposable draft; retry records again. Skip test and closing are allowed.
- The sheet's standard phone/wide form follows the app breakpoint; header, progress and action bar
  stay outside the scrolling options. Failure is stated inline and retry stays possible.
