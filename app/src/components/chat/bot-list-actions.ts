/**
 * What a bot's own list does: the press a row makes, and the two things its foot starts.
 *
 * The press and the foot stand here once, so one place the lane the shell keeps cannot part ways
 * with itself. A list that stands for something other than one bot (the app's one Chat list) makes
 * its own.
 */
import type { NavigateFunction } from "react-router"

import type { ChatRowPress } from "@/components/chat/bot-chat-row"
import { NEW_ROOM_PATH } from "@/lib/list-screens"
import type { BotListRow } from "@/lib/chat-list"
import { beginChat } from "@/lib/threads"

export interface BotListActions {
  /** A row's press: its chat's address. `replace` is the list's own word about the item already
   * standing beside it. */
  press: (row: BotListRow, replace: boolean) => ChatRowPress
  /**
   * A chat of this bot's, made before the address moves to it, so the screen behind it is the list
   * that started it. `replace` — the same word `press` is given — makes it take the place of the
   * chat the list stands beside rather than stacking above it.
   */
  newChat: (replace: boolean) => Promise<void>
  /** The room screen, which opens over the list rather than in the place of what it holds. */
  newRoom: () => void
}

export function botListActions(botId: string, navigate: NavigateFunction): BotListActions {
  return {
    press: (row, replace) => ({ to: `/c/${row.id}`, replace }),
    newChat: async (replace) => {
      const chat = await beginChat(botId)
      navigate(`/c/${chat.id}`, { replace })
    },
    newRoom: () => navigate(NEW_ROOM_PATH, { state: { bot: botId } }),
  }
}
