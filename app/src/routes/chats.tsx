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
 * later step. At the split width it is a pair of panes like any list's: this screen is the item lane
 * and the shell stands the list in its own, so the lane asks for a chat — "Pick a chat" — until a row
 * is opened, and a row opens its chat beside the list it came from rather than the bot's own (G9).
 * That claim is the press's tag (`state.chats`) at this step, since a bot's list still draws the
 * default; the record answers it at the cutover. Its foot **starts** both things, and each asks which
 * bot first: this list draws every bot's chats, so it has no bot to start one of (G8). New chat opens
 * the bot chooser and, once a bot is picked, mints one of that bot's with `beginChat` and opens it at
 * `/c/<id>`, tagged with the bot and this list the way a row's press is, so the Chat lane holds; New
 * room opens `/new-room` with that bot in the router state, as a bot's list does. Nothing is minted
 * before a pick, and dismissing the chooser starts nothing.
 */
import { useState } from "react"
import { useLiveQuery } from "dexie-react-hooks"
import { MessageCircleIcon } from "lucide-react"
import { useNavigate } from "react-router"

import type { ChatRowPress } from "@/components/chat/bot-chat-row"
import { BotChooser } from "@/components/chat/bot-picker"
import { ChatList } from "@/components/chat/chat-list"
import { EmptyPane } from "@/components/empty-pane"
import { useBotRows } from "@/lib/chat-rows"
import { CHAT_FILTERS, type BotListRow } from "@/lib/chat-list"
import {
  DEFAULT_SETTINGS,
  getSettings,
  listEnabledProfiles,
  saveAppearance,
  saveChatFilter,
  type Profile,
} from "@/lib/db"
import { useChatsPane, type FeaturePane } from "@/lib/pane"
import { quietly } from "@/lib/report"
import { beginChat } from "@/lib/threads"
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
 * the one a screen was opened for, since one list draws rows of many bots — and with this list, the
 * way Code's links tag theirs (`state.chats`): a chat is one address for every screen, so the tag is
 * what tells the shell the chat opens beside this list rather than the bot's own. `replace` is the
 * list's word about the item already standing beside it.
 */
const press = (row: BotListRow, replace: boolean): ChatRowPress => ({
  to: `/c/${row.id}`,
  state: { bot: row.bot.id, chats: true },
  replace,
})

/**
 * The app's one list of chats: every enabled bot's, and the rooms they seat. At the split width the
 * shell draws this list in its lane and this screen is the item lane beside it, where nothing is
 * picked yet.
 */
export function ChatsPage() {
  return useChatsPane() ? <NoChatOpen /> : <ChatsList />
}

/** The same list as the lane beside the chat it opened, with that chat's row marked. */
export function ChatsPane({ pane }: { pane: FeaturePane }) {
  return <ChatsList selected={pane.selected} beside />
}

/**
 * The item lane with nothing picked: the Chat list stands in its lane, and a chat opened from it is
 * what goes here, so the lane asks for one rather than explaining itself.
 */
function NoChatOpen() {
  return (
    <EmptyPane icon={MessageCircleIcon} slot="chats-pane-empty">
      Pick a chat
    </EmptyPane>
  )
}

/** The list itself: the app's one list of chats, as the screen or as the lane beside a chat. */
function ChatsList({ selected, beside }: { selected?: string; beside?: boolean }) {
  const filter = useChatFilter(FILTER_KEY, PILLS)
  const navigate = useNavigate()
  // The pick the foot's New chat or New room is waiting on: which one, and whether it takes the place
  // of the item already beside this list. Nothing is written until a bot answers it.
  const [pending, setPending] = useState<{ kind: "chat" | "room"; replace: boolean } | null>(null)
  // The bots this device holds and shows. A bot turned off here draws no rows — it is hidden from
  // the app, not deleted — and the set is read live, so turning one on or off redraws the list.
  const bots = useLiveQuery(async () => (await listEnabledProfiles()).map((bot) => bot.id), [])
  // The runs switch, read live: it rides the appearance record, so a change made here — or one a
  // second device pushed — redraws the rows without this screen holding a copy of its own. A record
  // written before the switch carries nothing, and that reads as shown.
  const settings = useLiveQuery(() => getSettings(), [])
  const answer = useBotRows(bots ?? [], filter)

  /**
   * The bot picked starts what the foot asked for: a chat of that bot's, made here before the address
   * moves to it (so the list behind it is this one), or the room screen with the bot in its state. The
   * sheet is shut first, since the pick was the answer it wanted.
   */
  const start = (bot: Profile) => {
    const asking = pending
    if (!asking) return
    setPending(null)
    if (asking.kind === "room") {
      navigate("/new-room", { state: { bot: bot.id } })
      return
    }
    void beginChat(bot.id)
      .then((chat) =>
        navigate(`/c/${chat.id}`, {
          replace: asking.replace,
          state: { bot: bot.id, chats: true },
        }),
      )
      .catch(quietly("Starting a chat"))
  }

  // Nothing is drawn until every read has answered: an empty set would say "No chats yet." over a
  // device with chats in it, and the bar's switch would stand before the list it belongs to.
  if (!bots || !answer || !settings) return null
  return (
    <>
      <ChatList
        title="Chat"
        pills={PILLS}
        filter={filter}
        onFilter={(next) =>
          void saveChatFilter(FILTER_KEY, next).catch(quietly("Saving the filter"))
        }
        listPath={CHATS_PATH}
        clock="latest"
        press={press}
        onNewChat={(replace) => setPending({ kind: "chat", replace })}
        onNewRoom={() => setPending({ kind: "room", replace: false })}
        routineRuns={{
          on: settings.routineRuns ?? DEFAULT_SETTINGS.routineRuns,
          onChange: (runs) =>
            void saveAppearance({ routineRuns: runs }).catch(quietly("Saving the runs switch")),
        }}
        // A bot's Main is out of this list: it is the bot's own conversation with its host, reached at
        // the bot's address, never a row of the app's one list (G7).
        rows={answer.rows.filter((row) => !row.main)}
        selected={selected}
        beside={beside}
      />
      <BotChooser
        open={Boolean(pending)}
        onOpenChange={(open) => {
          if (!open) setPending(null)
        }}
        title={pending?.kind === "room" ? "New room" : "New chat"}
        onPick={start}
      />
    </>
  )
}
