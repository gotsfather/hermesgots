---
status: accepted
---

# Local transcription hears the take on the phone

Settings › Dictation gains a **Local Transcription** switch. When it is on, the Bubble's takes are
decoded on the phone with FluidSpeech Pro through LiteRT instead of being uploaded to the bot's
host, and only the words go to the bot, which cleans them up through
`POST /api/plugins/gots/dictation/cleanup`. The Bot row says "Cleans up your recording." and has
no coin of its own; the coin is in the Bubble card's header.

- **Lite is the CPU set.** The model publisher ships two sets of the same 0.63 B TDT model: the
  `f16` encoders for the GPU/NPU (3.7 GB with the mel files, decoder and tokenizer) and the `i8`
  encoders for the CPU (1.9 GB). The Full set is recommended from 8 GB of RAM; under that the Lite
  set is. The reader can still choose the other model on the model card.
- **The weights are downloaded, never packaged.** The model card shows the recommended model, its
  downloaded state, a Download or Delete action and a sheet to choose the other model. Files are
  fetched from `litert-community/fluid-speech-pro` into app storage and checked by byte count and
  SHA-256 before a `.verified` marker lets them load.
- **LiteRT through its Kotlin SDK, with fallback.** The mel front end, encoder and decoder run as
  LiteRT `CompiledModel` graphs; the Full set tries the Qualcomm NPU, then the GPU, then the CPU,
  and the Lite set runs on the CPU. The decoder is always CPU. The Kotlin plugin needed Kotlin
  2.4.0 to read the LiteRT API's metadata.
- **One engine API owns the pipeline.** `LocalSttEngine` takes 16 kHz mono 16-bit PCM (or a WAV),
  cuts 30 s windows, uses the smallest 10/20/30 s bucket that holds each, runs the greedy TDT
  decode and decodes token ids with the model's `tokenizer.json`. Loading, inference and cleanup
  are synchronized and `close()` releases every native handle.
