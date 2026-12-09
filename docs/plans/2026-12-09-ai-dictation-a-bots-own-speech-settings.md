# AI Dictation: the bot's own speech settings, as a page of their own

**Status: not started. This is a follow-up to PR #130 (`hermes/spry-biscuit-cb21`), written for the
session that picks it up.**

## Why

PR #130 made a bot's Hermes pages its host's config tabs. Speech-to-text became the host's `stt` tab
— 31 `stt.*` keys, drawn from the schema like every other tab — and the page that used to draw
itself was deleted with it (`app/src/components/bot-dictation-tab.tsx`, and most of
`app/src/lib/stt-settings.ts`).

That page held three settings that are **not `config.yaml` keys**, so the schema page cannot draw
them and nothing draws them today:

| Setting | Where it lives | Route that still serves it |
| ------- | -------------- | -------------------------- |
| **Vocabulary** — the bot's own words, one per line, cased-unique, fifty at most | the bot's record (`Profile.vocabulary`, synced) | none: the record write the page made |
| **Cleanup model** — which model tidies a finished take, or the bot's own | the plugin's host settings, per bot (`speech_cleanup_model`) | `POST speech {cleanup_model}`, read from `GET speech`'s `cleanup` |
| **Cleanup level** — None / Light / Medium / High, each a card with its purpose and a sample sentence | the plugin's host settings, per bot (`cleanup_level`) | `POST speech {cleanup_level}`, read from `GET speech`'s `cleanup.level` |

The owner asked for them on a new **AI Dictation** page in the bot's own Settings list, last row.
The Hearing prompt (developer-only, `POST speech {hearing_prompt}`) is the same verb and should be
decided in the same step — recommendation: yes, one switch under the level.

## Goal

A bot's Settings list ends with a row titled **AI Dictation**, and its page holds three cards —
_Vocabulary_, _Cleanup model_, _Cleanup level_ — that read and write exactly what the old page did.
Everything else about Speech-to-text stays where PR #130 put it: the `stt` tab's keys, and the
plain `stt.local.model` pick.

What this page is **not** for: the measured model picker with its probe, the provider API keys and
the _Heard by_ line. Those are still unplaced (see _Not now_).

## Steps

1. **The row and the page.** `BOT_PAGES` (`app/src/lib/bot-tabs.ts`) gains a last entry
   `{ segment: "dictation-settings", title: "AI Dictation", subtitle: "Vocabulary, cleanup model and
   the level a take is tidied at" }`; `PAGE_META` gates it on the `dictation` feature; `PAGE_BODIES`
   (`bot-settings.tsx`) maps it to the new page. The segment is **not** `dictation`: `OLD_TABS` in
   `bot-tabs.ts` already turns that name into `speech-to-text` for links from before the tab list,
   and Settings > AI Dictation (`/settings/dictation`) is the app-wide section, not this one.
   *Check:* the list test asserts the row last, after LLM Providers; a bot whose host withholds
   `dictation` draws no row and its address lands on the bot's page.

2. **Recover the rows, not the page.** `git show bc1834d5:app/src/components/bot-dictation-tab.tsx`
   holds `VocabularyRow`, `VocabularyPage`, `AddWordSheet`, `CleanupRow`, `LevelPick` and
   `CleanupSection`. Take those six and leave `SpeechModelRow`, `ProbeNote`, `ProviderPage`,
   `KeyForm`, `HostRow`/`SettingRows` and `SpeechGroups` behind. The level cards' own copy is still in
   `speech.ts` (`CLEANUP_LEVELS`, `CLEANUP_LEVEL_ROWS`, `levelName`), so the recovered `LevelPick`
   draws them unchanged. The cleanup rows read the `speech`
   record's own `cleanup` block through `useSpeech` (`app/src/lib/speech.ts`,
   `app/src/lib/host-speech.ts`), which is untouched; the vocabulary row reads and writes the bot's
   record through `updateProfile(profile.id, { vocabulary })` and `vocabulary.ts`'s own rules
   (`readVocabulary`, `cleanWord`, `addWord`, `removeWord`, `MAX_WORD` — still in the tree, still
   pinned by `scripts/test-vocabulary.mjs`). `settings-values.ts` holds `rowValue` and `effective`,
   if a recovered row wants the "the host's default" wording for anything.
   *Check:* the component tests recovered from `git show bc1834d5:app/scripts/test-bot-dictation-tab.tsx`
   pass, cut down to the three cards.

3. **No new plugin route.** Vocabulary writes the bot's record (last-write-wins, like its title);
   cleanup writes `POST speech` and draws the answer, which is the whole `speech` record. A host that
   doesn't grant the plugin its model override refuses a cleanup pick with 403 and `DENIED`'s own
   sentence (`set_cleanup`'s `Withheld`), and a pick the host can't route is a 400 whose words the
   form shows (`host_model.check_pick`); nothing is stored either way.
   *Check:* a plugin test (or the existing `test_speech.py`) is unchanged; the app test fake drives
   `GET speech` and `POST speech` and the page writes through them.

4. **Decide `vocabulary.ts`.** `app/src/lib/vocabulary.ts` now has no importer but its own test.
   Either this page uses it again (preferred: the caps and the case rule are its) or it is deleted
   with `test-vocabulary.mjs`.
   *Check:* `grep -r "lib/vocabulary" app/src` answers something other than nothing, or the file is
   gone.

5. **Docs and proof.** `docs/agents/app-layout.md` gains the page's row and its segment;
   `docs/adr/0234-a-bots-hermes-settings-are-its-config-tabs.md`'s consequence about the lost
   settings points at this plan instead of saying they are unplaced; `docs/agents/hermes-api.md`'s
   vocabulary and cleanup paragraphs name the new page. Then the flow and the shots: `bot-settings`
   flow visits the page, asserts the three cards, and captures 390/1024 light and dark.
   *Check:* `pnpm test` green, `pnpm typecheck` clean, and every capture looked at with the vision
   tool.

## Decisions to make in that session

- **Where the row sits.** Last in the list was the owner's word; the list's other rows are _Coding_
  and _Notifications_ for Gots, then the host's tabs under _Hermes_. If "last" reads oddly under
  _Hermes_, say so before the build rather than moving it quietly.
- **Which gate.** `dictation` covers all three settings; `speech_model` covers only the cleanup pair.
  Gating on `dictation` draws the page on a host that carries cleanup but no take — hide the cleanup
  card there instead of the page, if that host exists in the wild.
- **Hearing prompt.** One switch, developer-only, under the level. It was on the old page and the
  route is still there.

## Risks

- Two places now write speech settings: the `stt` tab's schema rows and this page. They do not
  overlap — cleanup model, level and vocabulary are not `config.yaml` keys — but a future key that
  looks like one of them must not be drawn twice.
- The deleted page's tests are the best statement of these rules; port them rather than rewriting
  them from scratch, or the fifty-word cap and the "Set / Replace / Remove" wording come back wrong.
- `dictation-settings` is a long segment for a row; `bot-subs.ts` needs no entry for it (no
  sub-screens), so the address is the page.

## Not now

- **The measured speech-model picker and its probe** (`GET speech`'s `models` and `probe`,
  `POST speech/probe`, feature `speech_probe`). The catalogue survives as the `stt.local.model` pick
  on the host's tab; the measurements, the recommendation and the _Measure_ tap do not.
- **Provider API keys** (`POST /stt/key`, `DELETE /stt/key/{provider}`, feature `stt_keys`) and the
  Providers card with _Heard by_ — a home for them was not chosen.
- **The curated `stt` rows** (`STT_ROWS`, `PROVIDER_FIELDS`, `providerPage`, `providerOptions`,
  `pickOptions`): all in `git show bc1834d5:app/src/lib/stt-settings.ts` if a curated view is ever
  wanted again.

## References

- Plan and PR: PR #130 on `main`; the commit that deleted the pieces is `91735879`, the last commit
  that had them is `bc1834d5`.
- ADR 0234 — a bot's Hermes settings are its config tabs.
- ADR 0063 — the speech settings page this replaces; ADR 0036 and ADR 0066 — the cleanup model and
  level; ADR 0164 — a write that moves the microphone.
- `app/scripts/dictation-page-kit.tsx` — the fake host the old page's tests used, still here and now
  answering `/config/stt` as well as `/stt`.
