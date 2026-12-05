# The unread dot takes the row's end, in place of the time

## Goals

- **G1** A list row with something unread — a chat, a code session, a research mission, a meeting, a project's session — keeps its time at the row's end and wears the app's dot under it, with the time drawn in the dot's own blue while the dot stands. Once the row is read the dot goes and the time returns to the muted grey.

## Non-goals

- The sidebar's feature rows (Chat, Code, Research, Meetings, Routines) and its bot rows keep the mark they wear now, at the row's end or on the picture's corner.
- What counts as unread (`hasNews`, the read marks) does not change.
- The dot's look — its size, its blue and its glow — is `UnreadDot`'s own and stays as it is.

## Change map

| Layer | Status | Goals | Tested at |
|---|---|---|---|
| The app's list row (`ItemRow` / `RowMark`, `components/item-list.tsx`) | changed | G1 | `scripts/test-code-rows.tsx`, `scripts/test-read-status.tsx` |
| The Code list's browser flow (`scripts/e2e/code-list.mjs`) | affected | G1 | the flow's own dot case |
| The docs for the row and the marker (`docs/agents/app-layout.md`, `components/unread-dot.tsx`) | affected | G1 | — |

## Flows

No flow crosses layers: one component's DOM changes, and every list that draws it inherits the change.

## Steps

1. **The row's dot case says where the dot stands.** Goals: G1. After: none. Layers: the app's list row (its test). Check: `node --test --import ./scripts/component-hooks.mjs scripts/test-code-rows.tsx` — the new assertions are red against today's row, and `pnpm e2e code-list` is red on the geometry it measures.
2. **The dot takes the time's place.** Goals: G1. After: 1. Layers: the app's list row, the Code flow, the docs. Check: both commands above green, and `pnpm lint && pnpm typecheck && pnpm build && pnpm test` pass.

## Decisions

- **The swap lives in `ItemRow`, not in each row component.** Made by the agent: a row that has news already says so through `ItemRow`'s `unread`, so one swap serves every caller; drawing it per row would copy the same three lines six times. The boundary could instead sit in each caller — that is the other place it could go, and it is more code for the same rule. The review found two callers that never handed it one: Research's and Meetings' rows, which now pass the read point their screens hold, so G1's missions and meetings are met rather than assumed.
- **The dot at the end is `UnreadDot`, the app's shared marker, not the flat span `RowMark` drew.** Made by the agent, from the request's "the new unread dot": one mark, one glow rule.
- **The time stays, and wears the dot's blue while the dot stands.** Made by the user, after the first cut dropped the time: a dotted row still says how long ago it moved, and the colour ties the two into one mark.
- **The words still travel with the mark.** Made by the agent: the dot is `aria-hidden`, so the row keeps the `sr-only` "New activity" the corner dot carried.
- **This session decides its own gates.** Made by the agent, as the app's prompt ships without asking: the request states the behaviour exactly, and the plan is read with the pull request.

## Risks

- Every list row loses its corner dot, so a row whose mark is the thing a reader looks at (a session's spinner, a wait's alert) no longer says "unread" on the disc. The end of the row says it instead, which is the request.
- `docs/e2e-flow-audit.md` has a verdict per flow; the Code flow's dot case changes meaning with this diff, so its verdict needs no new row but the flow must stay green.

## Not now

- The sidebar's bot rows: they keep the dot on the picture's corner with the age at the row's end, from the same pattern this request names. Left out because the request names the list's rows, not the sidebar's.
