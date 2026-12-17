---
status: accepted
---

# Local transcription hears the take on the phone

Settings › Dictation gains a **Local Transcription** switch. When it is on, the Bubble's takes are
decoded on the phone with Fluid Speech Pro through LiteRT instead of being uploaded to the bot's
host. The Bot row is removed from the Bubble card and a **Model** row replaces it above the footer:
the chosen model's name and a chevron open the Model sheet, where a missing model has an icon-only
Download button, a downloading one shows its percent, and a ready one has an icon-only delete
button. The Model sheet has no explanatory line and no Downloaded label: on newer phones Pro says
“Recommended” and Lite is the Lite model for older phones; on older phones Lite says “Recommended”
and Pro is the Pro model for newer phones.

- **Lite is the CPU set.** The model publisher ships two sets of the same 0.63 B TDT model: the
  `f16` encoders for the GPU/NPU (3.7 GB with the mel files, decoder and tokenizer) and the `i8`
  encoders for the CPU (1.9 GB). The Full set is recommended from 8 GB of RAM; under that the Lite
  set is. The reader can still choose the other model on the Model sheet, once that model is
  downloaded: no model is chosen automatically and the Model row reads “Not selected” until one is.
- **The weights are downloaded, never packaged.** Files are fetched from
  `litert-community/fluid-speech-pro` into app storage and checked by byte count and SHA-256 before
  a `.verified` marker lets them load. The download runs in a foreground service with an ongoing
  notification showing the percentage and a Cancel action. Each file is fetched into a `.part` file
  and resumed with an HTTP `Range` request after a dropped connection, with backoff retries while
  the service is alive; Cancel keeps the part so pressing Download again resumes it.
- **LiteRT through its Kotlin SDK, with fallback.** The mel front end, encoder and decoder run as
  LiteRT `CompiledModel` graphs; the Full set tries the Qualcomm NPU, then the GPU, then the CPU,
  and the Lite set runs on the CPU. The decoder is always CPU. The Kotlin plugin needed Kotlin
  2.4.0 to read the LiteRT API's metadata.
- **Clean mode lives on the phone, with no cleanup model.** A local take's words are never sent to
  a host model for tidying and the host has no cleanup route for them. Fluid Speech Pro's clean
  mode edits repeated words and filler words; the published LiteRT files omit the publisher's
  learned clean-mode adapter, so the engine applies the same text edits locally before the take is
  typed. When the phone has a bot, the completed take is still logged to its History like any
  Bubble take; a botless local take just types its words.
- **One engine API owns the pipeline.** `LocalSttEngine` takes 16 kHz mono 16-bit PCM (or a WAV),
  cuts 30 s windows, uses the smallest 10/20/30 s bucket that holds each, runs the greedy TDT
  decode, decodes token ids with the model's `tokenizer.json`, and cleans the joined text. Loading,
  inference and cleanup are synchronized and `close()` releases every native handle.
