# A reply's text blocks copy and play

## Goals

- **G1** Every block of text in a reply ends with a copy symbol that copies that block's words, and
  says it copied them.
- **G2** The same block ends with a play symbol that speaks it in the bot's host's own configured
  voice — Hermes's text-to-speech, the one every other surface of a Hermes speaks with — and a
  second press stops it. One block speaks at a time.
- **G3** A host with no voice set up says so in a toast, and a host that fails says so in its own
  words, rather than a press that does nothing.

## Non-goals

- The user's own messages: their words are already theirs to copy by selecting them.
- A code block's copy: it copies its own source and already stands in the reply.
- Text inside a card, a tool row or a sheet: the symbols sit after the reply's prose only.
- Any screen but a chat's thread.
- Caching audio on the device or the host.
- A per-message actions menu, or a setting that hides the symbols.

## Change map

| Layer | Status | Goals | Tested at |
|---|---|---|---|
| Plugin's HTTP API (`plugin/__init__.py`, `plugin/talk.py`) | new | G2, G3 | `plugin/tests/test_speak_route.py`: a text spoken and answered as audio, a host with no voice refused by name, a body that is no text refused |
| The app's host client (`app/src/lib/hermes.ts`, `app/src/lib/speak.ts`) | new | G2, G3 | `app/scripts/test-speak.mjs`: what a refusal reads, what is sent |
| The reply's drawing (`app/src/components/chat/block-actions.tsx`, appended to `message-item.tsx`) | new | G1, G2, G3 | `app/scripts/test-block-actions.tsx`: a copied block, a playing block, a block whose host has no voice |
| The player (`app/src/lib/speak.ts`) | new | G2 | `app/scripts/test-block-actions.tsx`: one at a time, a second press stops |

## Flows

### F1: A reader plays a block (new). Test: "a block whose words the host speaks plays them"

```mermaid
sequenceDiagram
  actor Reader
  participant Thread as The reply's drawing
  participant Client as The app's host client
  participant API as Plugin's HTTP API
  participant Host as Hermes's voice
  Reader->>Thread: press Play under a block
  rect rgb(255, 245, 200)
  Thread->>Client: speak this block's words
  Client->>API: POST speak with the words
  API->>Host: text_to_speech_tool
  Host-->>API: the file it wrote
  end
  API-->>Client: audio, in the file's own type
  Client-->>Thread: the sound
  Thread-->>Reader: the block plays, and the symbol stops it
```

### F2: A host with no voice (new). Test: "a host with no voice says so and nothing plays"

The same as F1 to `API`, which answers its own refusal. `Client` answers a sentence, `Thread` says
it in a toast, and nothing plays.

## Steps

1. **The host speaks any text the app asks it to.** Goals: G2, G3. After: none. Layers: the plugin's
   HTTP API. Check: `python3 -m unittest plugin.tests.test_speak_route -v` — the new cases red then
   green (a text answered as audio with the file's own type, an empty body refused, a host with no
   voice refused with `no_voice`), and `plugin.tests.test_talk_route` green, since the voice it
   reuses is that route's.
2. **The app can ask for a block's words and be told why not.** Goals: G2, G3. After: 1. Layers: the
   app's host client. Check: `node --test scripts/test-speak.mjs` — red then green: the words sent,
   and the sentence a `no_voice` refusal reads.
3. **A block ends on its copy and play symbols.** Goals: G1, G2, G3. After: 2. Layers: the reply's
   drawing, the player. Check:
   `node --import ./scripts/component-hooks.mjs --test scripts/test-block-actions.tsx` — red then
   green: Copy copies the block's words, Play asks the host and plays, a second press stops, a
   refused play says so, and a reply still streaming draws none.
4. **The thread is looked at, and the whole suite runs.** Goals: G1–G3. After: 3. Layers: the reply's
   drawing. Check: `pnpm e2e chat` (or the visual capture, where this sandbox can drive a browser),
   then `pnpm lint`, `pnpm typecheck`, `pnpm test`, `pnpm build`.

## Decisions

- **The boundary could have gone in the part builder** (`toParts`), stamping each text part with a
  flag that says it takes the symbols. It goes in the one place a text part is drawn (`AssistantRow`)
  instead: the builder is a pure rule the unit tier runs, and the symbols need a host, a toast and a
  player that a pure rule has no business holding. Made by the agent.
- **The symbols sit under the block, always shown rather than on hover.** Made by the agent: the app
  is read on a phone, where nothing hovers.
- **Copy takes the block's words as the reply holds them**, markdown included, so a copied block
  still carries its lists, its links and its emphasis. Made by the agent.
- **Play speaks the block on the host, in Hermes's own voice, and nothing is cached.** Made by the
  agent: a block is spoken once when asked, and a cache is a second copy of the host's audio to keep
  and grow.
- **The audio comes back as the file the host's provider wrote** — an MP3, a WAV or an Opus file —
  rather than re-encoded by the plugin, so a host without a codec can still speak and every browser
  can play what comes back. Made by the agent.
- **A reply still streaming draws no symbols**, since a block still being written is not a block to
  copy or speak yet. Made by the agent.
- **One voice at a time, app-wide**: a second press stops the first, and so does leaving the chat.
  Made by the agent.

## Risks

- Each press costs the host one text-to-speech call, in the model or the service the host configured.
  Nothing is cached, so pressing Play twice spends it twice.
- A browser may refuse to start audio that follows an async request. The element is made in the
  press itself and given its source when the answer lands, and a refusal is said in a toast.
- A very long block is a long synthesis. The route refuses words past a cap with its own sentence.

## Not now

- A voice picker, a speed control, or the settings page's read-aloud options.
- Reading the whole reply, or a queue of blocks, in one press.
- The user's own messages, cards and tool rows (see Non-goals).
