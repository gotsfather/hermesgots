# A bot's profile lists the providers it has been given, both kinds, and its last row adds one

The LLM Providers page holds every provider a bot can be given a key for, and it is a page under
*Advanced*: a reader who has just linked a bot and wants it working has to know that a settings page
three steps away is where `OPENAI_API_KEY` lives, and the speech providers were not there at all —
their keys were written by a route the app had no screen for, and their addresses were hidden from
every screen on purpose (ADR 0063). The profile is where a reader looks for what a bot *is*, and the
model it thinks with was already there, one card below where a provider should stand.

**The decision: the last tab of a bot's profile lists the providers the bot has been given — the model
providers and the speech providers, each row opening the screen that holds that provider's key and,
where Hermes reads one, the address it dials — and its last row, *Add Provider*, opens the pick list
every provider the host knows.**

- **Two captions, not one.** *LLM Providers* over the model providers' card and *Speech-to-text* over
  the voices'. A single caption naming one kind over the other's rows misnames them, and the two kinds
  do not answer the same settings: a voice's address is a `stt.<name>.base_url` path, a provider's is
  the variable its catalog names. A half with nothing configured draws no caption at all, because a
  heading over no rows is a control that can't be pressed; *Add Provider* stands in a card of its own at
  the foot, since it adds either kind and belongs to neither list.
- **A provider is listed once it holds something.** A key the host masked, or an address of its own — a
  self-hosted gateway may need no key at all. The host's catalog lists every provider it knows, so
  "configured" is the row's own value rather than a second flag beside it: a provider with nothing set
  is *Not set*, and the section does not draw it.
- **The screen is the profile's, not the page's.** It is one screen for both kinds — a key field whose
  placeholder is the host's mask, and an address field filled with what the bot holds — and it stands
  where `Vocabulary` does, at `bot/provider/<target>`, so a phone pushes it and a drawer opens it in
  place. A target spells its kind and its id (`llm:openai`, `stt:groq`), which is what lets one address
  name a provider of either kind, and `lib/providers.ts` is the one rule that reads one.
- **A voice's address is offered only where its runtime reads one.** openai, elevenlabs, xai and
  deepinfra read `stt.<name>.base_url`; groq's address is a module constant read from `GROQ_BASE_URL`
  and mistral's is its SDK's, so a field for either would write a key nothing reads. The plugin's
  `BASE_URL_PROVIDERS` is that list, and a provider outside it is refused in a sentence rather than
  written. The field is drawn from the host's own answer: a provider entry that carries no `base_url`
  at all — one of those two, or a host from before this read — draws no field, which is the same
  absence a plugin too old for the route produces.
- **The sheet is the model pick's shape.** `PickSurface` and `PickRow`, as the model picker draws
  them — the surface a phone gets as a sheet and a wide screen as a card, the search a list this long
  needs, the provider's own mark on every row — with each row a way into that provider's screen rather
  than a choice that closes. A provider the bot already holds says the key it holds on its row, so a
  reader can see what is there before opening it.
- **The write is the same write.** A key goes through the credential lifecycle on both routes, an
  address through the host's own env writer or its round-trip config writer, and every write answers the
  block it made — so the screen draws the mask and the address the host now holds rather than the app's
  guess, and the section reads again when it mounts, which is what puts a provider on the profile on
  the way back from giving it one.

## What this costs, said plainly

- **The profile tab asks for its speech block twice.** The *AI Dictation* group reads `GET speech` and
  so does the provider section; one host route, two readers, each owning its own answer. Sharing one
  read would mean one component handing another its state, which is the coupling the app's hooks exist
  to avoid — but it is a second request on a screen a reader opens on purpose, not on a chat's path.
- **Custom endpoints are not rows here.** An endpoint's whole form — name, model, transport, the
  affinity header — is the LLM Providers page's, and a second form for one entry is the drift that
  page's rows exist to prevent. The section lists providers the host's catalog knows; an endpoint is
  added and edited where its form already lives.
- **The plugin's list of providers that take an address mirrors the host's runtime.** A host that
  starts reading another provider's `stt.<name>.base_url` needs one name added to
  `BASE_URL_PROVIDERS`; until then that provider draws the key alone, which writes what the runtime
  reads and no more.
- **A key is still never in the app.** What a row draws and what a field hints at is `mask_secret`'s
  output, and a mask is refused if it is ever sent back — the rule ADR 0253 set for the page, kept here
  by the same helpers.
