/**
 * A list of chats, drawn as a body: the bar the words are pinned under, the search where the width
 * puts it, the pill row, the rows themselves, the sentence a pill that keeps nothing says, and the
 * foot's shape.
 *
 * What the bar says, where a row's press goes and what the foot starts are the **caller's**: a
 * layout's own words and its own moves are not this body's to word or to place. What is drawn here,
 * so that no second list of the same chats can disagree with the first, is everything a row is
 * drawn by — the search's one field, the order of the pills under it, the order the rows stand in,
 * the sentence an empty pill says, and whether a press replaces the item the list stands beside.
 *
 * One control is the body's rather than a caller's: the runs switch, which a list offering it passes
 * as `routineRuns`. It takes the runs out of the rows before the pill and the search narrow it, so
 * the filtering and the control that does it cannot part ways.
 */
import { useEffect, useMemo, useState, type ReactNode } from "react"
import { useLocation } from "react-router"

import { BotChatRow, type ChatRowPress } from "@/components/chat/bot-chat-row"
import { ChatHeader } from "@/components/chat/chat-header"
import { ListMenu } from "@/components/chat/list-menu"
import { Chip, ChipRow } from "@/components/chip"
import { ItemGroup } from "@/components/item-list"
import { CHATS_SEARCH_FIELD_ID, ListFoot } from "@/components/list-foot"
import { SearchField } from "@/components/search-field"
import {
  CHAT_FILTERS,
  chatList,
  emptyOf,
  filterChatRows,
  shownRuns,
  type BotListRow,
  type ChatClock,
  type ChatFilter,
} from "@/lib/chat-list"
import { useXLarge } from "@/lib/media"
import { setBackGuard } from "@/lib/native"
import { useNav } from "@/lib/nav"
import { useReadMarks } from "@/lib/read-marks"
import { useCanMakeRoom } from "@/lib/room"
import { useNow } from "@/lib/threads"
import { useAllLiveRuns } from "@/lib/waiting"
import { PAGE_BODY } from "@/lib/layout"
import { cn } from "@/lib/utils"

/** A pill as a list holds it: the key it narrows by, its word, and the sentence it keeps nothing by. */
type ChatPill = (typeof CHAT_FILTERS)[number]

export function ChatList({
  leading,
  title,
  subtitle,
  actions,
  routineRuns,
  pills,
  filter,
  onFilter,
  above,
  group,
  clock = "at",
  listPath,
  onBack,
  press,
  onNewChat,
  onNewRoom,
  rows,
  selected,
  beside,
}: {
  /** The way back, where the screen leads with one: nothing here is the drawer's button. */
  leading?: ReactNode
  /** The bar's title, and the line under it, which are the screen's own words. */
  title: ReactNode
  subtitle?: ReactNode
  /** The control the bar trails, drawn by the screen that knows what it leads to. */
  actions?: ReactNode
  /**
   * The runs switch, for a list that draws routine runs and offers to hide them: whether a run is a
   * row, and the write the bar's three-dot makes. Hand it and the body trails the control in the
   * bar's slot beside `actions` and takes the runs out of the rows before anything narrows them; a
   * list that draws no runs — a bot's Side Chat List — passes none and the runs are never asked for.
   */
  routineRuns?: { on: boolean; onChange: (runs: boolean) => void }
  /** The pills this list narrows by, in the order they stand. */
  pills: readonly ChatPill[]
  /** The pill this list is drawn under, and the way the reader presses another. */
  filter: ChatFilter
  onFilter: (filter: ChatFilter) => void
  /** What the screen draws above its rows, under the pills: the Side Chat List's Main. */
  above?: ReactNode
  /** The heading its rows stand under, in Code's group style; a list that has none draws them bare. */
  group?: string
  /**
   * The clock the rows are ordered by (`ChatClock`). A bot's list is as old as the last thing it was
   * told, so the default is that received clock; the Side Chat List and the app's one list ask for
   * `latest`, since the chat the reader has just written in is the one they are in.
   */
  clock?: ChatClock
  /**
   * The address this list stands on. A row's press replaces an item already open beside the list
   * rather than stacking a second — two rows of one list are siblings — and the list's own address is
   * where the press is a push instead, so the list stays the rung behind the chat it opens.
   */
  listPath: string
  /**
   * What the platform's back press is where this list is the screen: the step behind it, where the
   * screen has none to name. A list whose way back is a named screen — the Side Chat List's is Main —
   * hands its own move here, so the control and the press cannot disagree.
   */
  onBack?: () => boolean
  /**
   * Where a row's press goes, as the caller makes it: its address and the entry it carries. The
   * list says whether the press replaces the item already beside it, since that is the one thing
   * every list of a screen's rows decides the same way.
   */
  press: (row: BotListRow, replace: boolean) => ChatRowPress
  /**
   * The foot's New chat, which the caller answers: the app's Chat list moves to the New chat screen,
   * where the bot is picked above the composer and the first send makes the chat, while a bot's own
   * list mints a chat of that bot there and then. `replace` as its press is given. A list that
   * starts nothing passes none, and its foot draws the search alone.
   */
  onNewChat?: (replace: boolean) => void
  /** The foot's New room, which opens over the list rather than in the place of anything in it. */
  onNewRoom?: () => void
  rows: readonly BotListRow[]
  selected?: string
  /** Whether the list stands beside a chat, which is what its rows' presses turn on. */
  beside?: boolean
}) {
  const { back } = useNav()
  const { pathname } = useLocation()
  const marks = useReadMarks()
  // The press is the app's at its first entry — where this list stands when nothing opened it — and a
  // step back wherever something did, which `back()` answers itself; a list with a screen above it
  // names that screen's move instead.
  const step = onBack ?? back()
  useEffect(() => setBackGuard(step), [step])
  // The host's answer for each session, read once for the whole list: a run started on another device
  // is in flight here too, and only the poll can say so.
  const runs = useAllLiveRuns()
  // A room is made on a Host that advertises it, so the control is offered only where it can be used
  // — the rule every list of the app's keeps (ADR 0129).
  const canMakeRoom = useCanMakeRoom()
  const now = useNow()
  // From the laptop width up the list has room for the field to stand in the bar, and the foot draws no
  // search at all there: one field, in the one place this width puts it (ADR 0145).
  const wide = useXLarge()
  const [query, setQuery] = useState("")
  // The pill narrows first and the search narrows what it kept, so the two emptinesses stay apart: a pill
  // that holds nothing says its own sentence, and a pill whose rows the words miss says the search's.
  // The runs switch takes the runs out of the rows first, so what the pill and the search see is the
  // list without them at all: a hidden run is no row of All and no match of a search (ADR 0182).
  const runsOn = routineRuns?.on
  const kept = useMemo(
    () => filterChatRows(runsOn === undefined ? rows : shownRuns(rows, runsOn), filter, marks),
    [rows, filter, marks, runsOn],
  )
  const shown = useMemo(() => chatList(kept, query, clock), [kept, query, clock])
  const empty = kept.length === 0 ? emptyOf(filter) : shown.length === 0 ? "No chats match." : null

  // A row opens its conversation over this list: a push from the list's own screen, so the list stays
  // the rung behind it. Where an item already stands beside the list the press replaces it instead —
  // two rows of one list are siblings, not steps, so back from the second is still the list.
  const replace = Boolean(beside) && pathname !== listPath

  /**
   * One row of the list. Every row here is a sibling of the list's: a chat, a room and a routine's
   * run alike open above it, and take the place of one already open beside it.
   */
  const draw = (row: BotListRow) => (
    <li key={row.id}>
      <BotChatRow
        row={row}
        now={now}
        mark={marks[row.id]}
        selected={row.id === selected}
        live={row.session ? runs[row.session] : undefined}
        link={press(row, replace)}
      />
    </li>
  )

  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-y-auto">
      <ChatHeader
        pinned
        // The screen's title names the bot itself — its face in a link, its name in the line under it
        // — so a second face here would say it twice.
        showBot={false}
        leading={leading}
        title={title}
        subtitle={subtitle}
        actions={
          routineRuns ? (
            <>
              {actions}
              <ListMenu runs={routineRuns.on} onRuns={routineRuns.onChange} />
            </>
          ) : (
            actions
          )
        }
        // The pills are pinned with the bar, in the slot the routines page fills with its state chips, so
        // a long list is filtered without scrolling back up to reach them (ADR 0145).
        below={
          <div className="flex flex-col gap-2">
            {wide && (
              <SearchField
                id={CHATS_SEARCH_FIELD_ID}
                value={query}
                onChange={setQuery}
                label="Search chats"
              />
            )}
            <ChipRow label="Filter chats">
              {pills.map(({ key, label }) => (
                <Chip key={key} active={filter === key} onClick={() => onFilter(key)}>
                  {label}
                </Chip>
              ))}
            </ChipRow>
          </div>
        }
      />

      <div
        className={cn(
          PAGE_BODY,
          "flex flex-col gap-4 pt-2 pb-[max(2rem,env(safe-area-inset-bottom))]",
        )}
      >
        {above}
        {empty && <p className="py-8 text-center text-sm text-muted-foreground">{empty}</p>}

        {shown.length > 0 &&
          (group ? (
            // The rows wear the same slot whether or not a heading names them.
            <ItemGroup group={{ label: group, items: shown }} listSlot="chat-rows">
              {shown.map(draw)}
            </ItemGroup>
          ) : (
            <ul data-slot="chat-rows" className="flex flex-col">
              {shown.map(draw)}
            </ul>
          ))}
      </div>

      <ListFoot
        canMakeRoom={canMakeRoom}
        searchable={!wide}
        query={query}
        onQueryChange={setQuery}
        onNewChat={onNewChat ? () => void onNewChat(replace) : undefined}
        onNewRoom={onNewRoom}
      />
    </div>
  )
}
