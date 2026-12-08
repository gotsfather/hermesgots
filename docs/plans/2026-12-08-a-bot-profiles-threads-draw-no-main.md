# A bot's Threads tab draws no Main

## Goals

- **G1** A bot's **Main** (the host's "Bot Chat") no longer shows up as a row of the Threads tab on the Bot Profile screen.
- **G2** A bot whose only conversation is its Main reads the tab's empty state and can start a thread from it.

## Non-goals

- Changing the app's one Chat list or a bot's own chat list, which already leave Main out.
- Changing what `chatList` orders or searches, or teaching it to hide a Main.
- Hiding Main anywhere it is meant to be drawn: its own chat screen, and the bot strip's door.

## Change map

| Layer | Status | Goals | Tested at |
|---|---|---|---|
| The profile's threads read (`components/bot-profile.tsx`) | changed | G1, G2 | `scripts/test-bot-profile.tsx`, the profile mounted over a seeded device |
| The rows' one door (`lib/chat-rows.ts`) | affected | G1 | `useBotRows`'s existing `dropMain` option; no edit, proved by the test above |

## Flows

No flow crosses layers: the tab reads the device through an option the rows' door already has, and draws what it gets back.

## Steps

1. **The regression test: a Main is no thread of the profile.** Goals: G1, G2. After: none. Layers: the profile's threads read. Check: `node --max-old-space-size=1536 --test --test-force-exit --import ./scripts/component-hooks.mjs scripts/test-bot-profile.tsx`, the two new cases red — two rows where one is expected, and no empty state for a Main-only bot.
2. **The fix: the tab reads its rows leaving Main out.** Goals: G1, G2. After: 1. Layers: the profile's threads read. Check: step 1's file green.

## Decisions

- **The profile's rows are read with `useBotRows(…, { dropMain: true })`.** Made by the agent, because the rows' one door already offers that option — the app's Chat list passes it — and it takes the Main out before the tail read spends a bound on a row nobody draws, where a filter written in the screen would be a third copy of a rule the app already holds.
- **The plan is the agent's decision rather than the user's.** Made by the agent, because the request's one sentence names the defect and the shape the fix takes — the Main is no thread — leaving no choice to put to the user.
- **Confirmed cause.** Made by the agent: red, `the Threads tab draws no Main` — `2 !== 1`, the two rows being the Main and the side chat; the tab reads `useBotRows([profile.id], "all")` with `dropMain` defaulting to false, where `routes/chats.tsx` passes `{ dropMain: true }` and `lib/chat-list.ts`'s `sideChats` is the rule that a Main is never a row beside its own screen.

## Risks

- The tab's empty state is now reachable for a bot that has only ever talked in its Main; that is the reading its sentence was written for, and *New thread* still starts a side chat.

## Not now

- Any change to the bot's own chat list or the Chat screen, from the same walk: both are already correct.
