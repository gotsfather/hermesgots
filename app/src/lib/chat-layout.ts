/**
 * The layout the app draws, by name: `chats` is the app's front door — the sidebar's **Chat** row over
 * one list of every bot's chats and rooms (`routes/chats.tsx`) — and `v1` is today's UX frozen as
 * **Bot Chat v1**: Bots in the sidebar, a bot opens on its **Main**, and its other chats stand on a
 * **Side Chat List** one press away (ADR 0182).
 *
 * Developer's switch chooses between them, off being `chats`. The two are named rather than read as a
 * stored boolean so that the day the switch changes which layout it turns on is a compile error at
 * every reader still comparing it, instead of a silent inversion of the switch.
 *
 * `chatLayout` is the rule, over the settings row alone and no React, so anything that has to decide
 * a layout without a screen can ask it too; `useChatLayout` is the same rule kept live from the row.
 */
import { useLiveQuery } from "dexie-react-hooks"

import { botChatsPath } from "@/lib/bot-tabs"
import { getSettings, type Settings } from "@/lib/db"
import { CHATS_PATH, CODE_PATH, PROJECTS_PATH, hidesListScreens } from "@/lib/list-screens"

export type ChatLayout = "chats" | "v1"

/**
 * The three list screens' addresses — Chat's, Projects' and Code's — are named in `list-screens.ts`,
 * with the rule that hides them, and re-exported here so the layout, the panes and every stored key
 * keep naming one string. `CHATS_PATH` is the address the Chat row opens and the screen a chat's way
 * back lands on under `chats`; the other two are where each list keeps its pill (`saveChatFilter`,
 * ADR 0193), so the string a screen names in a stored key is the same string the pane matches and a
 * link opens.
 */
export { CHATS_PATH, CODE_PATH, PROJECTS_PATH }

/**
 * New chat: the address one start screen is opened at, where the bot is picked above the composer,
 * **Chat** is the default, and picking a project makes the first send a session instead
 * (`components/new-start-screen.tsx`, ADR 0237). A screen of its own rather than a sheet over the
 * list, so a reader can reload it and back is the list it came from.
 */
export const NEW_CHAT_PATH = "/new"

/**
 * New room: the address the room screen is opened at (`components/room/new-room-screen.tsx`). A list
 * that holds many bots carries the list it came from in the state (`from`, as New chat does) so the
 * way back lands there; a bot's own chat list carries its bot; and the screen's own seats pick the
 * bots, so no bot is named to start a room.
 */
export const NEW_ROOM_PATH = "/new-room"

export function chatLayout(settings: Pick<Settings, "botChatV1"> | undefined): ChatLayout {
  return settings?.botChatV1 ? "v1" : "chats"
}

/**
 * Whether a screen is a bot's **Main** as a layout draws it.
 *
 * Main is Bot Chat v1's screen — the one a bot opens on, with no list behind it — so everything only
 * Main does *as a layout* (the list control in the ring's place, no usage sheet, no way back) belongs
 * to `v1` alone. Two things of Main's are not the layout's but the record's, and stand in both: its
 * bar is titled with the bot's name and its title presses onto the bot's settings page, and it opens
 * no Edit sheet (ADR 0182). Under `chats` the same record is otherwise a chat with the app's Chat list
 * beside it, with the ring and the way back every chat keeps, since that list draws every bot's chats
 * and a Main it could not open would be a conversation the app hides.
 *
 * One rule, asked by the bar and by the lead (`chat-lead.tsx`), so the two cannot disagree about
 * whether the screen in front of the reader is a Main.
 */
export function drawsMain(layout: ChatLayout | undefined, main: boolean | undefined): boolean {
  return layout === "v1" && Boolean(main)
}

/** `chatLayout`, kept live from the settings row. `undefined` until settings answer. */
export function useChatLayout(): ChatLayout | undefined {
  return useLiveQuery(async () => chatLayout(await getSettings()), [])
}

/**
 * Whether this device hides the three list screens, kept live from the settings row —
 * `hidesListScreens`'s answer, `undefined` until the row has been read. It stands beside
 * `useChatLayout` because both are a layout the device draws, both read the same row, and a screen
 * that asks one usually asks the other.
 */
export function useListScreensHidden(): boolean | undefined {
  return useLiveQuery(async () => hidesListScreens(await getSettings()), [])
}

/**
 * The address a layout draws a bot's list of chats on: Bot Chat v1's Side Chat List has one of its own
 * under the bot, and under `chats` a chat's way back is the app's one Chat list, since the bot's own
 * list is no screen of that layout (`/b/<bot>/sidechats` lands `/chat`).
 *
 * One rule for every reader of a list's address — the pane that names the list standing in a lane,
 * the lead that steps back onto it, and the routines page that offers it — so a list cannot have one
 * address in one place and another somewhere else. A layout not yet answered reads as `chats`: the
 * switch is a device's own, and nothing stored is that layout.
 */
export function listPathOf(layout: ChatLayout | undefined, bot: string): string {
  return layout === "v1" ? botChatsPath(bot) : CHATS_PATH
}

/**
 * The list a screen's way back lands on, by the layout this device draws: the bot's own Side Chat
 * List under `v1`, the app's one Chat list under `chats` — and **nothing** while the layout has not
 * answered, since a control drawn on a guess would land a reader on a list this device may not draw.
 *
 * A bot's **Main** names no list at all: it is what the bot opens onto, so there is nothing behind it
 * to lead back to, and a screen of no bot names none either. `drawsMain` and `listPathOf` are asked
 * here rather than restated, so the lead cannot disagree with either.
 */
export function backPathOf(
  layout: ChatLayout | undefined,
  bot: string | undefined,
  main: boolean | undefined,
): string | undefined {
  if (layout === undefined || !bot || drawsMain(layout, main)) return undefined
  return listPathOf(layout, bot)
}
