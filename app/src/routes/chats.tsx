/**
 * The Chat list: every enabled bot's chats and rooms, as one list, at `/chat` (ADR 0182).
 *
 * It is the shared list body (`components/chat/chat-list.tsx`) with the app's own words: a bar that
 * names the list and leads to no bot, the app's five pills — All, Unread, Archived, Chats, Rooms — and
 * a foot whose New chat and New room each ask which bot first, since this list has no bot to start one
 * of. A bot's **Main** is no row of it (ADR 0182), and the order is flat: pins on top in the order they were
 * made, then by when each chat last moved at all (ADR 0182).
 *
 * Routine runs are rows here, shown by default and hidden by the bar's one three-dot switch; that
 * choice is the account's, so every device draws the same list (ADR 0182). At the split width the shell
 * stands this list in its lane and this screen is the item lane asking for a chat, and the lane claims
 * a row by its record rather than by the tag a press carried (`useChatsPane`).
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
import { CHATS_PATH } from "@/lib/chat-layout"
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

/**
 * The key this list's pill is kept under. The filter map holds one pill per list, keyed by the bot a
 * list is of (`chatFilters` in `db.ts`), and this list is the app's own rather than a bot's — so it is
 * keyed by its own address, which no profile id can be: an id never holds a `/`.
 */
const FILTER_KEY = CHATS_PATH

/**
 * The pills the merged list holds, in the order they stand: the bot list's five, less Routines —
 * every run is a row of this list while the bar's switch shows them, and the switch is where they are
 * turned off, so a pill narrowing to them would be a second control over one thing (ADR 0182).
 */
const PILLS = CHAT_FILTERS.filter((pill) => pill.key !== "routines")

/**
 * A row's press: its chat's address, tagged with the bot the row carries — the row's own bot, not
 * the one a screen was opened for, since one list draws rows of many bots. The lane does not read the
 * tag: a chat opens beside the list its record says holds it (`useChatsPane`, ADR 0182), so a chat
 * reached by a notification or a reload stands beside this list too. `replace` is the list's word
 * about the item already standing beside it.
 */
const press = (row: BotListRow, replace: boolean): ChatRowPress => ({
  to: `/c/${row.id}`,
  state: { bot: row.bot.id },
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

function ChatsList({ selected, beside }: { selected?: string; beside?: boolean }) {
  const filter = useChatFilter(FILTER_KEY, PILLS)
  const navigate = useNavigate()
  // The pick the foot's New chat or New room is waiting on: which one, and whether it takes the place
  // of the item already beside this list. Nothing is written until a bot answers it.
  const [pending, setPending] = useState<{ kind: "chat" | "room"; replace: boolean } | null>(null)
  // The bots this device holds and shows. A bot turned off here draws no rows — it is hidden from
  // the app, not deleted — and the set is read live, so turning one on or off redraws the list.
  const bots = useLiveQuery(async () => (await listEnabledProfiles()).map((bot) => bot.id), [])
  // The runs switch, read live as the word it says rather than the row it rides: a write of any other
  // setting re-runs this read and answers the same boolean, so the list is not redrawn for it. A
  // record written before the switch carries nothing, and the default is the one home it has.
  const runs = useLiveQuery(
    async () => (await getSettings()).routineRuns ?? DEFAULT_SETTINGS.routineRuns,
    [],
  )
  // The app's one list draws no bot's Main (ADR 0182), and the read leaves a Main out before it spends one
  // of the tails it reads — so the rows arrive with none in them, rather than the screen sifting
  // rows the read had already paid for.
  const answer = useBotRows(bots ?? [], filter, { dropMain: true })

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
          state: { bot: bot.id },
        }),
      )
      .catch(quietly("Starting a chat"))
  }

  // Nothing is drawn until every read has answered: an empty set would say "No chats yet." over a
  // device with chats in it, and the bar's switch would stand before the list it belongs to.
  if (!bots || !answer || runs === undefined) return null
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
          on: runs,
          onChange: (next) =>
            void saveAppearance({ routineRuns: next }).catch(quietly("Saving the runs switch")),
        }}
        rows={answer.rows}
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
