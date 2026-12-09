/**
 * The Chat list: every enabled bot's chats and rooms, as one list, at `/chat` (ADR 0182).
 *
 * It is the shared list body (`components/chat/chat-list.tsx`) with the app's own words: a bar that
 * names the list and leads to no bot, trails a `…` whose one row links a bot, and the app's five
 * pills — All, Unread, Archived, Chats, Rooms.
 * Over the rows stands a strip of the bots the pill keeps, as doors (`components/bot-strip.tsx`), each
 * tile a link into that bot's address — its doorway opens the bot's Main, and nothing else (ADR 0211).
 * The list's `…` swaps that strip for an Agents section (`components/chat/agents-section.tsx`), one row
 * a bot placed by the newest answer it said, off until the reader asks for it (ADR 0233).
 * Its foot starts both: New chat opens the New chat screen, where the bot is picked above the composer
 * and the first send makes the chat (ADR 0186), and New room asks which bot first, since this list has
 * no bot to start the room of. A bot's **Main** is no row of it (ADR 0182), and the order is flat: pins
 * on top in the order they were made, then by when each chat last moved at all (ADR 0182).
 *
 * A routine's run is no row of it, or of any list: the routines section is where runs are read
 * (ADR 0210). At the split width the shell stands this list in its lane and this screen is the item
 * lane asking for a chat, and the lane claims a row by its record rather than by the tag a press
 * carried (`useChatsPane`).
 */
import { useState } from "react"
import { useLiveQuery } from "dexie-react-hooks"
import { LayoutGridIcon, MessageCircleIcon, PlusIcon, UsersIcon } from "lucide-react"
import { useNavigate } from "react-router"

import { BotStrip } from "@/components/bot-strip"
import { BarMenu, type BarMenuItem } from "@/components/chat/bar-menu"
import { AgentsSection } from "@/components/chat/agents-section"
import type { ChatRowPress } from "@/components/chat/bot-chat-row"
import { BotChooser } from "@/components/chat/bot-picker"
import { ChatList } from "@/components/chat/chat-list"
import { LinkSheet } from "@/components/link-bots"
import { EmptyPane } from "@/components/empty-pane"
import { useBotRows } from "@/lib/chat-rows"
import { CHATS_PATH, NEW_CHAT_PATH, NEW_ROOM_PATH } from "@/lib/chat-layout"
import { CHAT_FILTERS, keptBots, type BotListRow } from "@/lib/chat-list"
import { setAgentsView, useAgentsView } from "@/lib/chats-agents"
import { listEnabledProfiles, saveChatFilter } from "@/lib/db"
import { useChatsPane, type FeaturePane } from "@/lib/pane"
import { useReadPoint } from "@/lib/read-point"
import { quietly } from "@/lib/report"
import { useChatFilter } from "@/lib/use-chat-filter"

/**
 * The key this list's pill is kept under. The filter map holds one pill per list, keyed by the bot a
 * list is of (`chatFilters` in `db.ts`), and this list is the app's own rather than a bot's — so it is
 * keyed by its own address, which no profile id can be: an id never holds a `/`.
 */
const FILTER_KEY = CHATS_PATH

/** The pills the merged list holds, in the order they stand: the bot list's five. */
const PILLS = CHAT_FILTERS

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
  // The choice is this device's, so the next visit opens on the same drawing (ADR 0233).
  const view = useAgentsView()
  const [asking, setAsking] = useState(false)
  // Linking a bot is the list's own `…` now that the Settings menu lists none: the sheet is where a
  // host is given the code it claims, and every bot that links appears over the rows as a door.
  const [linking, setLinking] = useState(false)
  // The row names the drawing the press gives the reader, not the one it takes away: the grid while the
  // agents stand, the list while the faces do. It stands under a rule of its own, below the one action.
  const agentItem: BarMenuItem = {
    id: "agents",
    label: view === "agents" ? "Agents Grid" : "Agents List",
    icon: view === "agents" ? LayoutGridIcon : UsersIcon,
    onSelect: () => setAgentsView(view === "agents" ? "grid" : "agents"),
  }
  const linkItem: BarMenuItem = {
    id: "link",
    label: "Link a bot",
    icon: PlusIcon,
    onSelect: () => setLinking(true),
  }
  // The bots this device holds and shows. A bot turned off here draws no rows — it is hidden from
  // the app, not deleted — and the set is read live, so turning one on or off redraws the list and
  // the strip over it.
  const bots = useLiveQuery(async () => listEnabledProfiles(), [])
  // The ids the rows are read by. A fresh array costs nothing: `useBotRows` keys its query on the ids
  // joined, so the array's identity never decides whether a read runs again.
  const ids = (bots ?? []).map((bot) => bot.id)
  // The app's one list draws no bot's Main (ADR 0182), and the read leaves a Main out before it spends one
  // of the tails it reads — so the rows arrive with none in them, rather than the screen sifting
  // rows the read had already paid for.
  const answer = useBotRows(ids, filter, { dropMain: true })
  const readPoint = useReadPoint()

  // Nothing is drawn until every read has answered: an empty set would say "No chats yet." over a
  // device with chats in it.
  if (!bots || !answer) return null
  // The bots the pill keeps, by the same rule the rows are drawn by: the strip over them is a map of
  // the doors under them, so Unread stands only the bots with something unread (ADR 0211).
  const over = keptBots(bots, answer.rows, answer.mains, filter, readPoint)
  return (
    <>
      <ChatList
        title="Chat"
        actions={<BarMenu label="Chat options" above={[linkItem]} marks={[agentItem]} />}
        pills={PILLS}
        filter={filter}
        onFilter={(next) =>
          void saveChatFilter(FILTER_KEY, next).catch(quietly("Saving the filter"))
        }
        listPath={CHATS_PATH}
        clock="latest"
        press={press}
        above={
          view === "agents" ? (
            <AgentsSection bots={over} mains={answer.mainRows} />
          ) : (
            <BotStrip bots={over} mains={answer.mains} />
          )
        }
        // The chats under the section are named: the heading that separates what the reader sent a bot
        // from the bots themselves, drawn only where there are rows to stand under it.
        group="Threads"
        onNewChat={() => navigate(NEW_CHAT_PATH)}
        onNewRoom={() => setAsking(true)}
        rows={answer.rows}
        selected={selected}
        beside={beside}
      />
      <BotChooser
        open={asking}
        onOpenChange={(open) => {
          if (!open) setAsking(false)
        }}
        onPick={(bot) => {
          setAsking(false)
          navigate(NEW_ROOM_PATH, { state: { bot: bot.id } })
        }}
      />
      <LinkSheet open={linking} onOpenChange={setLinking} />
    </>
  )
}
