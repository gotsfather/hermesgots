/**
 * The Chat list: every enabled bot's chats and rooms, as one list, at `/chat`.
 *
 * It is the shared list body (`components/chat/chat-list.tsx`) with the app's own words: the bar says
 * **Chat** and nothing on it leads to a bot — no face, no title link. Its pills are the five the app's
 * list holds (All, Unread, Archived, Chats, Rooms), with no Routines among them: a run is a row of the
 * routines page's own list, not a conversation (G11).
 *
 * The rows are every enabled bot this device holds, read as one set by `useBotRows` — so a room two
 * of the bots seat is one row, drawn once, carrying the first bot asked that seats it — less every
 * bot's **Main**, which is no row of this list at all (G7). The order is flat: `clock="latest"` hands
 * the list the Side Chat List's clock, so the pins stand on top in the order they were made and the
 * rest follow by when each chat last moved at all, with no day heading over them (G5).
 *
 * A routine's run **is** a row (G6), and the bar's three-dot holds the one switch that hides it. That
 * choice is the account's rather than this device's: it is one of `APPEARANCE_FIELDS`, written through
 * `saveAppearance` so sync carries it and a second device adopts it with the rest of the record, and
 * every device draws the same list. The body applies it before the pill and the search narrow the
 * rows, so a hidden run is nowhere: not a row of All and no match of a search.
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
import {
  DEFAULT_SETTINGS,
  getSettings,
  listEnabledProfiles,
  saveAppearance,
  saveChatFilter,
} from "@/lib/db"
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
 * every run is a row of this list while the bar's switch shows them, and the switch is where they are
 * turned off, so a pill narrowing to them would be a second control over one thing (G6, G11).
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
  // The runs switch, read live: it rides the appearance record, so a change made here — or one a
  // second device pushed — redraws the rows without this screen holding a copy of its own. A record
  // written before the switch carries nothing, and that reads as shown.
  const settings = useLiveQuery(() => getSettings(), [])
  const answer = useBotRows(bots ?? [], filter)
  // Nothing is drawn until every read has answered: an empty set would say "No chats yet." over a
  // device with chats in it, and the bar's switch would stand before the list it belongs to.
  if (!bots || !answer || !settings) return null
  return (
    <ChatList
      title="Chat"
      pills={PILLS}
      filter={filter}
      onFilter={(next) => void saveChatFilter(FILTER_KEY, next).catch(quietly("Saving the filter"))}
      listPath={CHATS_PATH}
      clock="latest"
      press={press}
      routineRuns={{
        on: settings.routineRuns ?? DEFAULT_SETTINGS.routineRuns,
        onChange: (runs) =>
          void saveAppearance({ routineRuns: runs }).catch(quietly("Saving the runs switch")),
      }}
      // A bot's Main is out of this list: it is the bot's own conversation with its host, reached at
      // the bot's address, never a row of the app's one list (G7).
      rows={answer.rows.filter((row) => !row.main)}
    />
  )
}
