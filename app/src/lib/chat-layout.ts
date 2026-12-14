/**
 * The layout the app draws, by name: `chats` is the app's front door — the sidebar's **Chat** row over
 * one list of every bot's chats and rooms (`routes/chats.tsx`) — and `v1` is today's UX frozen as
 * **Bot Chat v1**: Bots in the sidebar, a bot opens on its **Main** (ADR 0182).
 *
 * Developer's switch chooses between them, off being `chats`. The two are named rather than read as a
 * stored boolean so that the day the switch changes which layout it turns on is a compile error at
 * every reader still comparing it, instead of a silent inversion of the switch.
 *
 * `chatLayout` is the rule, over the settings row alone and no React, so anything that has to decide
 * a layout without a screen can ask it too; `useChatLayout` is the same rule kept live from the row.
 */
import { useLiveQuery } from "dexie-react-hooks"

import { getSettings, type Settings } from "@/lib/db"
import { CHATS_PATH } from "@/lib/list-screens"

export type ChatLayout = "chats" | "v1"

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
 * The address a bot's list of chats lives at: the app's one Chat list (`/chat`), since no bot has a
 * list screen of its own. Kept as a function until the layout module retires, so callers ask one
 * place for a list's address.
 */
export function listPathOf(_layout: ChatLayout | undefined, _bot: string): string {
  return CHATS_PATH
}

/**
 * The list a screen's way back lands on: the app's one Chat list, and **nothing** while the layout
 * has not answered, since a control drawn on a guess would land a reader on a list this device may
 * not draw.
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
