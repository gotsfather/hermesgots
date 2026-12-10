/**
 * One row of a chat list: the chat's icon, its title, the bot's last word, its age, and the dot the
 * item's read point decides. The row of the chat drawn beside the list is marked as the one open, as
 * Code's list marks its own.
 *
 * The row carries the bot it belongs to — `row.bot` — rather than being handed one, since a list may
 * draw rows of many bots.
 *
 * The row is drawn as Code's rows are: the disc carries what the row *is* — a chat's bubble, Main's
 * home glyph — and, in a list of many bots, the bot's face stands on the corner, so a row never loses
 * whose it is. A bot's profile draws rows that are all one bot's and leaves that corner bare: the
 * screen's own face is over them, and a face on every row would say the same thing again.
 * What the row is *doing* takes the disc in the three states Code's rows
 * use: a run in flight — the host's answer, else a reply this device still watches arrive — is a
 * spinner, so a list of quiet rows shows the one that is working; and a row that waits on the reader
 * takes the alert icon in the warning tone, with the reason in place of the line. Yellow is spent on
 * the one thing that wants the reader, never on nothing happening.
 *
 * A room is one of these rows, drawn by the same rule: it is nobody's bot, so it wears its members'
 * pictures in the disc's place and says the last message received in it, and while its own log ends
 * asking the reader for something its line is that sentence, in the warning tone, because the line is
 * where the room's own screen says it too (ADR 0115, ADR 0126). The cluster **is** a room's disc, so
 * no state takes it and no face stands on its corner, a room having no one bot to wear: it says what
 * it needs in words, and the warning line is the whole of its wait.
 *
 * Where the row leads is the caller's (`link`) and not the row's, and the press is tagged with the bot
 * the row carries — the one a bot's list keeps a lane for, and the one the app's one list names when
 * it draws rows of many bots.
 */
import type { ReactNode } from "react"
import { CircleAlertIcon, MessageCircleIcon } from "lucide-react"

import { ItemRow, rowLine } from "@/components/item-list"
import { RoomFaces } from "@/components/room/room-faces"
import { Spinner } from "@/components/ui/spinner"
import { chatAge, type BotListRow } from "@/lib/chat-list"
import type { LiveRunStatus } from "@/lib/hermes"
import { hasNews, runInFlight } from "@/lib/session-work"

export interface ChatRowPress {
  to: string
  /** The entry the shell reads, which is how a lane is kept while the row loads. */
  state?: unknown
  /** Whether the press takes the place of an item already beside the list, rather than stepping onto it. */
  replace?: boolean
}

export function BotChatRow({
  row,
  now,
  readPoint,
  selected,
  live,
  icon,
  badge,
  face = true,
  short,
  link,
  selecting,
  picked,
  onPick,
  onHold,
  pickSize,
}: {
  row: BotListRow
  now: number
  /** The item's read point: newer activity dots the row, and one read nowhere shows no dot. */
  readPoint?: number
  selected?: boolean
  /** What the host says of this chat's run: `running` beats a reply still streaming here. */
  live?: LiveRunStatus
  /**
   * The mark this row wears where a chat's bubble stands, for a row of the same list that is not a
   * chat's — Main's Home glyph. What a row is *doing* still wins over what it is: a wait takes the
   * alert icon and a run in flight the spinner, whatever stands here.
   */
  icon?: ReactNode
  /** A mark beside the title, for what the row is rather than what it's doing (`ItemRow`'s badge). */
  badge?: ReactNode
  /**
   * Whether the bot's face stands on the row's corner. A list of many bots' rows wears it, since that
   * corner is what says whose a row is; a bot's profile, whose rows are all the one bot's and whose
   * face is over them, passes `false`.
   */
  face?: boolean
  /** Drawn 4px shorter, for a list that stands a 4px gap between its rows (`ItemRow`'s `short`). */
  short?: boolean
  /** Where the press goes, made by the list that draws the row. */
  link: ChatRowPress
  /** The list is selecting: the row is a pick (`ItemRow`). */
  selecting?: boolean
  /** Whether this row is one of the picks. */
  picked?: boolean
  /** The press while selecting. */
  onPick?: () => void
  /** A finger held on the row starts a selection with it picked. */
  onHold?: () => void
  /** The measure the pick takes (`ItemRow`'s `pickSize`): a bare-glyph list keeps a glyph's 16px. */
  pickSize?: "glyph" | "disc"
}) {
  const working = runInFlight(live, { streaming: row.streaming, waiting: Boolean(row.needs) })
  /**
   * What the row is doing, where it is doing something: the disc is this state's, not the icon's. A
   * room has no disc to take — its members' cluster stands there whatever the room is doing — so its
   * wait is said in the warning line alone.
   */
  const state = row.room ? undefined : row.needs ? (
    <CircleAlertIcon />
  ) : working ? (
    <Spinner />
  ) : undefined
  return (
    <ItemRow
      icon={state ?? icon ?? <MessageCircleIcon />}
      avatar={
        row.room ? (
          <RoomFaces shown={row.room.shown} more={row.room.more} label={row.room.names} />
        ) : undefined
      }
      // A room has no one bot to stand on the corner, so its corner stays bare — and so does every
      // row of a list that is all one bot's (`face`).
      botId={row.room || !face ? undefined : row.bot.botId}
      botName={row.room || !face ? undefined : row.botLabel}
      tone={row.room ? undefined : row.needs ? "warning" : "muted"}
      unread={hasNews(row.newsAt ?? row.at, readPoint)}
      selected={selected}
      title={row.title}
      badge={badge}
      when={chatAge(row.at, now)}
      line={rowLine(row.needs ?? row.line)}
      pinned={row.pinned}
      muted={row.muted}
      warn={Boolean(row.needs)}
      short={short}
      selecting={selecting}
      picked={picked}
      onPick={onPick}
      onHold={onHold}
      pickSize={pickSize}
      link={link}
    />
  )
}
