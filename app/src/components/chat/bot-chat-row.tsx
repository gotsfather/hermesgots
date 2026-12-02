/**
 * One row of a chat list: the bot's face, its title, the bot's last word, its age, and the dot the
 * item's read point decides. The row of the chat drawn beside the list is marked as the one open, as
 * Code's list marks its own.
 *
 * The row carries the bot it belongs to — `row.bot` — rather than being handed one, since a list may
 * draw rows of many bots: that bot is what the row says it is for, and the identity it wears in the
 * disc.
 *
 * The bot's face stands in the disc at rest, and it is the row's whole identity: the face is named for
 * the bot, so a screen reader hears the name the row does not draw. What the row is *doing* takes the
 * disc in the three states Code's rows use, and the face it displaced moves to the corner the tiny bot
 * badge already stands on: a run in flight — the host's answer, else a reply this device still watches
 * arrive — is a spinner, so a list of quiet rows shows the one that is working; and a row that waits on
 * the reader takes the alert icon in the warning tone, with the reason in place of the line. Yellow is
 * spent on the one thing that wants the reader, never on nothing happening.
 *
 * A routine's delivery is a row of this list too, and its clock takes the disc whether it waits or
 * not, because it is a run rather than a chat with the bot: its line and time are the record's, since
 * the run's words are in the run's own session.
 *
 * A room is one of these rows, drawn by the same rule: it is nobody's bot, so it wears its members'
 * pictures in the face's place and says the last message received in it, and while its own log ends
 * asking the reader for something its line is that sentence, in the warning tone, because the line is
 * where the room's own screen says it too (ADR 0115, ADR 0126). The cluster **is** a room's disc, so
 * no state takes it: a chat's alert has a bot's face to move to the corner and a room has none, and a
 * room says what it needs in words — the warning line is the whole of its wait.
 *
 * Where the row leads is the caller's (`link`) and not the row's, and the press is tagged with the bot
 * the row carries — the one a bot's list keeps a lane for, and the one the app's one list names when
 * it draws rows of many bots.
 */
import type { ReactNode } from "react"
import { CircleAlertIcon, RotateCcwClockIcon } from "lucide-react"

import { Bot } from "@/components/bot"
import { ItemRow, pinnedLine } from "@/components/item-list"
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
  link,
}: {
  row: BotListRow
  now: number
  /** The item's read point: newer activity dots the row, and one read nowhere shows no dot. */
  readPoint?: number
  selected?: boolean
  /** What the host says of this chat's run: `running` beats a reply still streaming here. */
  live?: LiveRunStatus
  /**
   * The mark this row wears where the bot's face stands, for a row of the same list that is not a
   * chat's — Main's Home glyph. What a row is *doing* still wins over what it is: a wait takes the
   * alert icon and a run in flight the spinner, whatever stands here.
   */
  icon?: ReactNode
  /** A mark beside the title, for what the row is rather than what it's doing (`ItemRow`'s badge). */
  badge?: ReactNode
  /** Where the press goes, made by the list that draws the row. */
  link: ChatRowPress
}) {
  const working = runInFlight(live, { streaming: row.streaming, waiting: Boolean(row.needs) })
  /**
   * What the row is doing, where it is doing something: the disc is this state's, not the face's. A
   * room has no disc to take — its members' cluster stands there whatever the room is doing — so its
   * wait is said in the warning line alone.
   */
  const state = row.room ? undefined : row.routine ? (
    <RotateCcwClockIcon />
  ) : row.needs ? (
    <CircleAlertIcon />
  ) : working ? (
    <Spinner />
  ) : undefined
  return (
    <ItemRow
      icon={state ?? icon ?? <Bot id={row.bot.botId} label={row.botLabel} className="size-[85%]" />}
      avatar={
        row.room ? (
          <RoomFaces shown={row.room.shown} more={row.room.more} label={row.room.names} />
        ) : undefined
      }
      // The face moves to the corner wherever a state has taken the disc, so the row never loses the
      // bot it is of; a room's corner stays bare, since its cluster is already nobody's one face.
      botId={!row.room && state ? row.bot.botId : undefined}
      botName={row.botLabel}
      tone={row.room ? undefined : row.needs ? "warning" : "muted"}
      unread={hasNews(row.at, readPoint)}
      selected={selected}
      title={row.title}
      badge={badge}
      when={chatAge(row.at, now)}
      line={pinnedLine(row.pinned, row.needs ?? row.line)}
      warn={Boolean(row.needs)}
      link={link}
    />
  )
}
