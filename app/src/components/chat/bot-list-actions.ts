/**
 * What a bot's own list does: the press a row makes, and the two things its foot starts.
 *
 * Both of Bot Chat v1's lists are one list until v1 is retired, so the press and the foot stand here
 * once — two copies of a press are two places the lane the shell keeps could part ways. A list that
 * stands for something other than one bot (the app's one Chat list) makes its own.
 */
import type { NavigateFunction } from "react-router"

import type { ChatRowPress } from "@/components/chat/bot-chat-row"
import type { BotListRow } from "@/lib/chat-list"
import { beginChat } from "@/lib/threads"

export interface BotListActions {
  /**
   * A row's press: its chat's address, tagged with the bot whose lane the shell keeps while the row
   * loads. `replace` is the list's own word about the item already standing beside it.
   */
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

/** What a bot's list does, built by the screen that knows which bot it draws. */
export function botListActions(botId: string, navigate: NavigateFunction): BotListActions {
  return {
    press: (row, replace) => ({ to: `/c/${row.id}`, state: { bot: botId }, replace }),
    newChat: async (replace) => {
      const chat = await beginChat(botId)
      navigate(`/c/${chat.id}`, { replace, state: { bot: botId } })
    },
    newRoom: () => navigate("/new-room", { state: { bot: botId } }),
  }
}
