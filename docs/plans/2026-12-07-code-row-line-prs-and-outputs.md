# A Code row's line names the pull requests and outputs it left

## Goals

- **G1** A session with no pull requests and no outputs still reads its branch on the row's line, as it does today.
- **G2** A session with one pull request reads that pull request's number, then the outputs count: `PR #123 · 3 outputs`.
- **G3** A session with more than one pull request reads `2 PRs · 5 outputs`.
- **G4** A part that is zero is dropped, so one pull request with no outputs reads `PR #123`, and a session with outputs and no pull requests reads `3 outputs`.
- **G5** The count is every pull request the session has, merged and closed included.
- **G6** The count is the files the session filed in its library, as the plugin reports them — not the outputs pill's figure, which adds the session's pull requests to its files.

## Non-goals

- Searching the list by a pull request's number.
- Opening the outputs drawer from a list row's count.
- A per-pull-request breakdown on the row.
- Changing the wait reason and the removed-repositories lines, which still outrank it.

## Change map

| Layer | Status | Goals | Tested at |
|---|---|---|---|
| The row's rule (`lib/session-work.ts`) | new | G1–G6 | `scripts/test-session-work.mjs`, over the pure rule |
| The list's reads (`lib/workspace.ts`, `lib/code.ts`) | changed | G6 | `scripts/test-session-work.mjs` and `scripts/test-code-list.tsx` hold the rules they share; the read itself is the browser flow `e2e/code-list.mjs` |
| The row (`components/session-row.tsx`) | changed | G1–G4 | `scripts/test-code-rows.tsx`, a row drawn over a seeded device |

## Flows

No flow crosses layers: the rule answers a string from a row's stored facts, and the row draws it. The one read this adds is the plugin's existing per-session library route, asked the way the list already asks for a session's workspace — no new wire shape, so no diagram.

## Steps

1. **The rule: what a row's line says of the work left.** Goals: G1–G5. After: none. Layers: the row's rule. Check: `node --test scripts/test-session-work.mjs`, the new cases red then green.
2. **The list knows how many files each session filed.** Goals: G6. After: 1. Layers: the list's reads. Check: the component case in `scripts/test-code-list.tsx`, the list asking each listed session's library route over a faked HTTP boundary and the row's line counting the answer — red while the list asks nothing, green after.
3. **The row draws it.** Goals: G1–G4. After: 1. Layers: the row. Check: `pnpm test` — the component case in `scripts/test-code-rows.tsx` red then green.

## Decisions

- **A part that is zero is dropped.** Made by the user (Q1), because `PR #7 · 0 outputs` says a thing that isn't there.
- **Every pull request counts, merged and closed included.** Made by the user (Q2), because the count is what the session left behind, not what is still open.
- **The wait reason and the removed-repositories line outrank the count.** Made by the agent, because both say the reader has a move and a count does not.
- **The line is a pure rule, not a string built in the component.** Made by the agent: the cheapest tier that fails for the reason this can fail is a unit test (ADR 0019), and the rule sits beside the session's other rules in `session-work.ts`.
- **The row counts filed files, where the outputs pill counts files and pull requests together.** Made by the agent, because the row has already numbered the pull requests on the same line: counting them twice would have it say `2 PRs · 5 outputs` for two pull requests and three files.
- **The counts are read per session, not through a new batched plugin route.** Made by the agent: the list already reads each row's workspace one session at a time through the same poll, so this adds a read of the same shape — a few at a time, and stopped when the host answers none — not a new wire route and its plugin test.
- **The boundary could have gone the other way** — the whole line, wait and branch included, inside the component with no exported rule — and the shared rule is simpler: the row already imports its state and tone from `session-work.ts`, so the line lands beside them.

## Risks

- A session with a worktree now sends one more read a minute per listed row. It is the read its chat screen already makes when open, at the same freshness (`LIBRARY_MS`), and it writes only when the count moved.
- The branch stops being visible on a row that has pull requests or outputs; the row's link and the session's own screen still carry it.
- A row the list has put away keeps the count this device already holds, as it keeps the pull requests it read while the session was open: the list reads open sessions only.

## Not now

- A batched library route in the plugin, from the read this steps over.
- The count opening the outputs drawer from the list, from the outputs pill's own behaviour.
