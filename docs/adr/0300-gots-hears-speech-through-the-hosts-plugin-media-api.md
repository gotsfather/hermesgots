---
status: accepted
---

# Gots hears speech through the host's plugin media API where it is offered

Gots heard dictation, voice turns, charm takes and meetings by reaching into Hermes's own
transcription modules — `speech.transcription.transcriber`, `speech.transcription.local` and older
names — with `getattr` and a `hermes_modules` search. One rename or move in Hermes could turn
dictation off without a line of Gots changing. Hermes v1.0.8 adds `ctx.media` (`PluginMedia`), a
profile-owned door with effective speech settings and transcription; this record adopts that door
where a host offers it and keeps the old path for hosts that do not.

**The plugin feature-detects `ctx.media`, never a Hermes version.** `plugin/hermes_media.py` holds the
context from `register(ctx)` and answers `None` from every call when the attribute is absent, so a
host on the plugin's `>=0.22.5` floor keeps the internals path exactly as it was. Where the attribute
exists, `dictation.info`, `provider_name` and `heard_by_config` read enabled, resolved provider and
language from `ctx.media.settings()` and shape the route (`{ name, backend, cloud }`) the mic and
Speech-to-text page already read. `SpeechSettings` carries no local model name or initial prompt, so
those two still come from the profile's `stt` config; the model catalogue, settings writes, cleanup
bookkeeping and probe measurements stay Gots-side because the media API has no equivalent.

**The Hearing prompt rides Hermes's `pre_transcription` hook.** `PluginMedia.transcribe_local` takes
a path and model only, while a local take is always heard with its Hearing prompt (ADR 0255). A
local decode therefore goes through `ctx.media.transcribe` while a context variable holds the
prompt, language and model, and a `pre_transcription` hook registered only when `ctx.media` exists
returns them for `source="plugin"`. The decoder is handed exactly the prompt it was handed before,
and the option set is cleared when the call returns. If the host's live provider is not `local`,
the decode uses `transcribe_local` instead, which never uploads a recording. Cloud dictation
uploads, voice turns and charm takes dispatch through `ctx.media.transcribe` directly.

**Meetings keep their local-only promise and lose per-segment precision on a media host.** A meeting
window is decoded through the same local adapter (prompt and language through the hook where the
provider is `local`, the installed local recogniser otherwise, never an upload). `PluginMedia`
returns a plain `Transcript` with no segment list, so a window lands as one line at its own start —
the shape the internal path already falls back to when its model cannot be reached — rather than
one line per faster-whisper segment. Hosts without `ctx.media` keep the segment path unchanged.

**Refusals are Gots sentences.** `PermissionError("Transcription is disabled")` becomes the existing
disabled sentence with a 409; `Media belongs to another profile` becomes Gots' own profile sentence;
a hosted-scope refusal keeps the host's sentence; a vendor failure keeps its redacted reason with a
502; anything unexpected becomes `Transcription failed.` A settings refusal makes `info` answer
`ready: false` with the reason rather than raising.

`warm` loads an installed model with a short `transcribe_local` decode of the committed probe
fixture and keeps Hermes's warm helper for the lazy-install path, since `ctx.media` has no warm call.

## Considered options

- **Moving only the dispatcher routes and leaving local decodes on the internals path.** Rejected:
  the local decode is the one that broke on every module move, and the point of the adoption is that
  a media host never searches Hermes's speech modules for hearing.
- **Using `transcribe_local` for every decode and dropping the Hearing prompt.** Rejected: ADR 0255
  makes the prompt part of what a local take is, and the `pre_transcription` hook already exists to
  carry it through the dispatcher.
- **Routing meeting windows through `ctx.media.transcribe` with the host's provider.** Rejected:
  meetings stay on the host and never upload, so a cloud-configured host still uses the local
  recogniser.
- **Adopting `synthesize`, `stream_pcm`, `cache` and `native_image` in the same change.** Rejected
  for now: the spec makes them follow-ups, and no Gots screen uses a voice or provider media URL.

## Consequences

- On a host offering `ctx.media`, dictation, voice turns, charm takes and meetings no longer import
  or search Hermes's transcription modules; an older host behaves exactly as before.
- A meeting transcript on a media host has one line per five-minute window instead of per detected
  segment, so its `[mm:ss]` stamps are coarser; the words, prompt and local-only route are kept.
- `warm` on a ready local media host decodes the short probe fixture once to load the model; a host
  without an installed recogniser still installs through Hermes's warm helper.
- Tests hold both paths: the existing suites exercise the no-media fallback, and
  `plugin/tests/test_hermes_media.py` plus media cases in `test_dictation.py`, `test_talk.py`,
  `test_takes.py` and `test_meetings.py` exercise the `ctx.media` path and its refusals.
