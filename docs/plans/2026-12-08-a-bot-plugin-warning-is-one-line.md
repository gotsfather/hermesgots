# A bot's plugin warning reads as one line

## Goals

- **G1** The warning a bot's profile wears while its plugin is behind the app's floor is one line at
  every width the app draws that profile in — a 390px phone, a 768px tablet and a 1024px pane — so a
  reader takes it in at a glance instead of reading two balanced rows, and it still names the version
  to update to.

## Non-goals

- The banner's own shape stays the profile's warning `Banner`: same tone, same icon, same place under
  the bar and over the face (ADR 0019's alert, #100's placement).
- No other outdated-plugin notice changes: the dictation bar's sentence (`app/src/lib/dictation.ts`)
  is its own line in its own surface, and the alert primitive keeps `text-balance` for the notices
  that still run to several rows.
- No second way to say it: the words stay drawn from `MIN_PLUGIN_VERSION`, so a version bump still
  changes the sentence with no second edit.

## Change map

| Layer | Status | Goals | Tested at |
|---|---|---|---|
| UI — the profile's banner (`app/src/components/bot-profile.tsx`) | changed | G1 | `scripts/test-bot-profile.tsx`, `scripts/e2e/bot-settings.mjs` |
| UI — the alert primitive (`app/src/components/ui/alert.tsx`) | changed | G1 | `scripts/test-alert.tsx`, `scripts/e2e/bot-settings.mjs` |
| Tests and record (`test-bot-profile.tsx`, `test-bot-settings-list.tsx`, `test-bot-page.tsx`, `e2e/bot-settings.mjs`, `docs/e2e-flow-audit.md`) | changed | G1 | `pnpm test`, `pnpm e2e bot-settings` |

## Flows

No flow crosses layers: the change is copy in one component, and the layers it touches are the app
alone. What crosses the boundary — the sentence fitting a phone's column — is geometry, so it is
measured in the browser at the widths the profile is drawn at.

## Steps

1. **The browser proves one line, at every width the profile is drawn at.** Goals: G1. After: none.
   Layers: UI — the profile's banner, tests. Check: `pnpm e2e bot-settings` measures the profile's
   banner at 390, 768 and 1024px and asserts its words hold one line — red on today's words
   (`the banner's words hold one line (2)`, measured first at 390px with `shot.mjs`), green once step
   2's words land. This step adds the measurement and the flow's own copy.
2. **The banner's words are cut to what a phone's column holds.** Goals: G1. After: 1. Layers: UI —
   the profile's banner, tests and record. Check: the words become "Update this bot's plugin to
   0.141.0 or newer." (266px against the 300px column, measured in the browser),
   `node --test --import ./scripts/component-hooks.mjs scripts/test-bot-profile.tsx` red before
   (the old sentence) and green after, `scripts/test-bot-settings-list.tsx` and
   `scripts/test-bot-page.tsx` green on the new words, then `pnpm e2e bot-settings` green.
3. **The icon centres on the one line it sits beside.** Goals: G1. After: 2. Layers: UI — the alert
   primitive. Check: the profile's alert reads icon 15→31 against text 12→32 (centre 23 against 22,
   the empty row's 2px gap) and 44px tall rather than 46 before, and 14→30 against 12→32 (22 and 22)
   after; `scripts/test-alert.tsx` red on the unconditional span and green on the conditional one;
   `pnpm e2e bot-settings` green with the centring asserted exactly instead of to a pixel.

## Decisions

- **The words are cut, not truncated or shrunk.** Made by the user (Q1): the same sentence on one line
  at a phone's width is 382.5px against a 300px column, so it can only be one line if it is shorter,
  clipped with an ellipsis, or set at 12px with no icon — and the user chose the shorter sentence,
  "Update this bot's plugin to 0.141.0 or newer." (266px, icon kept).
- **The warning keeps `Banner`'s warning tone and icon.** Made by the agent, per KISS and YAGNI: the
  shorter sentence dropped "out of date!", so the tone and the triangle are now the whole of what says
  this is a warning rather than a task, and dropping either would need a replacement.
- **The one-line claim is measured, not asserted on the words.** Made by the agent, per ADR 0019: a
  DOM without layout cannot say where a text wraps, so the line count is a browser measurement, and
  the component tests keep their claim to the words themselves.
- **The icon spans two rows only beside a title.** Made by the agent: the user read the icon a pixel
  low under the one-line words. `row-span-2` over a lone description buys an empty second row and
  still takes the grid's 2px row gap, so the span is asked for where a title stands and nowhere else
  — measured at 0px off with one row and 0px off across a title and its words.
- **Arena skipped.** Made by the agent, per lfg-lean: no layer is new, nothing new is public, the plan
  is two steps, and only one boundary between the pieces is defensible.

## Risks

- A narrower phone than the flow's 390px (a 360px or 320px screen) leaves the sentence to wrap again:
  the column there is 270px and 230px against 266px of words. The banner wraps rather than clipping,
  so nothing is lost at those widths; the one-line claim is the widths the app is drawn at.
- No screen draws an alert with a title — only the Storybook stories do — so the two-row span is
  measured by hand in the browser and pinned by the primitive's rules, not by a flow.
- The shorter sentence no longer says the plugin *is* out of date in words, only that it must be
  updated. The warning tone and the triangle carry that, and the version named makes the reason plain.

## Not now

- A banner that draws one line and opens its own detail on a tap: no notice in the app has a second
  row behind it, and this one has nothing more to say.
