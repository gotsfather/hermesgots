/**
 * The Chat list: every enabled bot's chats and rooms, as one list, at `/chat`.
 *
 * It is the shared list body (`components/chat/chat-list.tsx`) with the app's own words: the bar says
 * **Chat** and nothing on it leads to a bot — no face, no title link, no control — since this screen
 * is the list of every bot's chats rather than one bot's. Its pills are the five the app's list holds
 * (All, Unread, Archived, Chats, Rooms), with no Routines among them: a run is a row of the routines
 * page's own list, not a conversation (G11).
 *
 * The rows are every enabled bot this device holds, read as one set by `useBotRows` — so a room two
 * of the bots seat is one row, drawn once, carrying the first bot asked that seats it — less every
 * bot's **Main**, which is no row of this list at all (G7). The order is flat: `clock="latest"` hands
 * the list the Side Chat List's clock, so the pins stand on top in the order they were made and the
 * rest follow by when each chat last moved at all, with no day heading over them (G5).
 *
 * The address is reached by URL alone for now: the sidebar's row and the layout switch land in a
 * later step, and the foot starts nothing yet — New chat and New room pick a bot first, and that pick
 * is the next step's (G8).
 */
import { useLiveQuery } from "dexie-react-hooks"

import type { ChatRowPress } from "@/components/chat/bot-chat-row"
import { ChatList } from "@/components/chat/chat-list"
import { useBotRows } from "@/lib/chat-rows"
import { CHAT_FILTERS, type BotListRow } from "@/lib/chat-list"
import { listEnabledProfiles, saveChatFilter } from "@/lib/db"
import { quietly } from "@/lib/report"
import { useChatFilter } from "@/lib/use-chat-filter"

/** The address this list stands on, which a row's press is a push from. */
const CHATS_PATH = "/chat"

/**
 * The key this list's pill is kept under. The filter map holds one pill per list, keyed by the bot a
 * list is of (`chatFilters` in `db.ts`), and this list is the app's own rather than a bot's — so it
 * takes a key of its own, which no bot's id can be.
 */
const FILTER_KEY = "chat"

/**
 * The pills the merged list holds, in the order they stand: the bot list's five, less Routines —
 * every run is the routines page's row, and this list draws no runs of its own yet (G6, G11).
 */
const PILLS = CHAT_FILTERS.filter((pill) => pill.key !== "routines")

/**
 * A row's press: its chat's address, tagged with the bot the row carries — the row's own bot, not
 * the one a screen was opened for, since one list draws rows of many bots. `replace` is the list's
 * word about the item already standing beside it.
 */
const press = (row: BotListRow, replace: boolean): ChatRowPress => ({
  to: `/c/${row.id}`,
  state: { bot: row.bot.id },
  replace,
})

/** The app's one list of chats: every enabled bot's, and the rooms they seat. */
export function ChatsPage() {
  const filter = useChatFilter(FILTER_KEY, PILLS)
  // The bots this device holds and shows. A bot turned off here draws no rows — it is hidden from
  // the app, not deleted — and the set is read live, so turning one on or off redraws the list.
  const bots = useLiveQuery(async () => (await listEnabledProfiles()).map((bot) => bot.id), [])
  const answer = useBotRows(bots ?? [], filter)
  // Nothing is drawn until both reads have answered: an empty set would say "No chats yet." over a
  // device with chats in it.
  if (!bots || !answer) return null
  return (
    <ChatList
      title="Chat"
      pills={PILLS}
      filter={filter}
      onFilter={(next) => void saveChatFilter(FILTER_KEY, next).catch(quietly("Saving the filter"))}
      listPath={CHATS_PATH}
      clock="latest"
      press={press}
      // A bot's Main is out of this list: it is the bot's own conversation with its host, reached at
      // the bot's address, never a row of the app's one list (G7).
      rows={answer.rows.filter((row) => !row.main)}
    />
  )
}
