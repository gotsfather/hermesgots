# A room that reads as a chat

## Goals

- **G1** A room's bar ends with the same `…` a chat's does — Pin, Archive and Disband — so the header
  reads as a chat's instead of stopping after the title.
- **G2** The line a just-made room says about its own making, "The Host was configured to seat …", is
  centred.
- **G3** Each member's reply names its sender at the top, in a weightier face than the message.
- **G4** A member's picture sits at the top of its reply, beside the name, instead of hugging the
  bubble's bottom.
- **G5** A reply sits on a grey wash, not on the room's own background.
- **G6** A room's reply is drawn at the size a chat's reply is (15px), not a size smaller (14px).

## Non-goals

- A work row, tool calls, thinking or the reply's token/time stats in a room: a room draws what its
  members said, never what they did (Q7 of ADR 0116).
- A context ring on a room's bar: a room runs no model call of its own (ADR 0153).
- The members line under the title, which stays a room's own; a chat's "Online" is a presence this
  screen does not have.
- Any new room feature — a bigger composer, a member list sheet, a round control.

## Change map

| Layer | Status | Goals | Tested at |
|---|---|---|---|
| UI — a room's screen (`components/room/room-chat.tsx`) | changed | G2, G3, G4, G5, G6 | `scripts/test-room-actions.tsx`, `scripts/test-new-room.tsx`, `scripts/e2e/rooms.mjs` |
| UI — a conversation's `…` (`components/chat/chat-menu.tsx`) | new | G1 | `scripts/test-chat-settings.tsx` |
| UI — a conversation's Edit sheet (`components/chat/chat-settings.tsx`) | changed | G1 | `scripts/test-room-actions.tsx` |
| UI — the chat screen (`routes/chat.tsx`) | changed | G1 | `scripts/test-chat-settings.tsx` |
| Rule — the app's pins (`lib/chat-list.ts`, `lib/chat-marks.ts`) | deleted | G1 | `scripts/test-chat-list.mjs` |

## Flows

No flow crosses layers: every change is drawn by one screen and reads records that already exist.

## Steps

1. **Preparatory refactor: one `…` for every conversation.** Move `ChatMenu` and its `pinAction` out of
   `routes/chat.tsx` into `components/chat/chat-menu.tsx`, taking the one action that ends what the menu
   is on (a chat's Delete, a room's Disband) as an argument rather than drawing it. Prepares: 2.
   After: none. Layers: UI (the menu, the chat screen). Check: `scripts/test-chat-settings.tsx`, which
   drives a chat's bar, menu and Delete, green before and after. Done.
2. **A room's bar trails that `…`.** The room's screen draws the menu — Pin, Archive, then Disband behind
   its own confirmation — and the Edit sheet keeps the room's name alone, as a chat's sheet keeps its name
   and its mute. The pin count the sheet used to draw goes with it, and so does what only it read
   (`PinRow`, `usePinsInApp`, `pinSwitchOf`). Goals: G1. After: 1. Layers: UI (a room's screen, the
   sheet, the room's bar). Check: `scripts/test-room-actions.tsx`, red then green: the bar draws the
   menu, a press on it pins, archives and disbands. Done.
3. **The note about a room's making is centred.** Goals: G2. After: none. Layers: UI (a room's screen).
   Check: `scripts/test-new-room.tsx`, red then green: the note a seated create leaves is drawn as a
   centred line. Done.
4. **A reply's sender is named above its pictures and its picture is beside the name.** The reply becomes
   a name line — the member's picture at 24px and the name in a semibold 13px — with the message under it,
   so the picture no longer trails the bubble's bottom. Goals: G3, G4. After: none. Layers: UI (a room's
   screen). Check: `scripts/e2e/rooms.mjs`, red then green: a member's row holds its picture and its name
   before its words. Done.
5. **A reply wears the grey wash at a chat's size.** The bubble takes the app's muted fill, the reply's
   words take `REPLY_TEXT` (15px), and the room's rows stand on `REPLY_EDGE`, the inset a chat's reply
   stands on, so the two screens line up. Goals: G5, G6. After: none. Layers: UI (a room's screen).
   Check: `scripts/e2e/rooms.mjs`, red then green: a reply's computed size is 15px and its bubble's fill
   is the app's muted tone, not the page's. Done.

## Decisions

- **The room's `…` holds Pin, Archive and Disband, and the sheet keeps only the name.** Made by the user
  (Q1), because a room's bar should end where a chat's does.
- **The picture moves beside the name rather than being top-aligned in its own column.** Made by the user
  (Q2), because that is the reading of "the images at the top".
- **The sheet's pin count is dropped with the switch.** Made by the agent: its only surface was the
  room's sheet, and a sixth pin is refused with the app's own sentence in a toast, exactly as it is for
  every chat's `…` today. Flagged for the user in the plan's confirmation.
- **The arena is skipped.** Made by the agent: no layer is new, the plan is five steps, the grill put no
  big decision to the user, and the boundary between the steps is not in question — each step is one
  screen's own look.
- **The `…` is one component for both conversations.** Made by the agent, per ADR 0196's "what a bar
  trails is its own `…`", so a chat and a room cannot word the same actions apart.

## Risks

- The room's sheet stops counting the app's five pins. Pin, Archive and Disband move one press into the
  bar's `…`, which is the menu a chat already uses.
- `scripts/test-chat-list.mjs` and `scripts/test-rooms-list.tsx` lose the cases that covered the sheet's
  pin switch, since nothing draws it any more.
- A room's reply keeps its bubble where a chat's reply has none: a room groups several speakers, and the
  grey wash is what tells one member's words from the next.

## Not now

- A presence or away line in a room's bar, from the read failure the screen already knows.
- A room's reply drawn as a chat's is — no bubble, no name, no picture.
