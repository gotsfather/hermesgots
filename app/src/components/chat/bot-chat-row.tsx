/**
 * One row of a chat list: a chat's icon, its title, the bot's last word, its age, and the dot this
 * device's read mark decides. The row of the chat drawn beside the list is marked as the one open, as
 * Code's list marks its own.
 *
 * The row carries the bot it belongs to — `row.bot` — rather than being handed one, since a list may
 * draw rows of many bots: that bot is what the row says it is for, and the identity it will wear once
 * its state is not using the mark.
 *
 * The icon says what is happening, in the three states Code's rows use: a chat at rest is grey, the
 * app's own colour for nothing to say; a run in flight — the host's answer, else a reply this device
 * still watches arrive — is a spinner, so a list of quiet rows shows the one that is working; and a
 * row that waits on the reader takes the alert icon in the warning tone, with the reason in place of
 * the line. Yellow is spent on the one thing that wants the reader, never on nothing happening.
 *
 * A routine's delivery is a row of this list too, and wears the routine's icon rather than a chat's,
 * because it is a run rather than a chat with the bot: its line and time are the record's, since
 * the run's words are in the run's own session.
 *
 * A room is one of these rows, drawn by the same rule: it wears its members' pictures where a chat
 * wears its icon and says the last message received in it, and while its own log ends asking the
 * reader for something its line is that sentence, in the warning tone, because the line is where the
 * room's own screen says it too (ADR 0115, ADR 0126).
 *
 * Where the row leads is the caller's (`link`) and not the row's: a bot's list opens the chat tagged
 * with the bot whose lane the shell keeps, and a list standing for the app opens it tagged with the
 * list it came from.
 */
import type { ReactNode } from "react"
import { CircleAlertIcon, MessageCircleIcon, RotateCcwClockIcon } from "lucide-react"

import { ItemRow, pinnedLine } from "@/components/item-list"
import { RoomFaces } from "@/components/room/room-faces"
import { Spinner } from "@/components/ui/spinner"
import { chatAge, type BotListRow } from "@/lib/chat-list"
import type { LiveRunStatus } from "@/lib/hermes"
import { isUnread, runInFlight } from "@/lib/session-work"

/** Where a row's press goes: the address, the entry it carries, and whether it replaces what is open. */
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
  mark,
  selected,
  live,
  icon,
  badge,
  link,
}: {
  row: BotListRow
  now: number
  mark?: number
  selected?: boolean
  /** What the host says of this chat's run: `running` beats a reply still streaming here. */
  live?: LiveRunStatus
  /**
   * The mark this row wears where a chat's message icon stands, for a row of the same list that is not
   * a chat's — Main's Home glyph. What a row is *doing* still wins over what it is: a wait takes the
   * alert icon and a run in flight the spinner, whatever stands here.
   */
  icon?: ReactNode
  /** A mark beside the title, for what the row is rather than what it's doing (`ItemRow`'s badge). */
  badge?: ReactNode
  /** Where the press goes, made by the list that draws the row. */
  link: ChatRowPress
}) {
  const working = runInFlight(live, { streaming: row.streaming, waiting: Boolean(row.needs) })
  return (
    <ItemRow
      icon={
        row.routine ? (
          <RotateCcwClockIcon />
        ) : row.needs ? (
          <CircleAlertIcon />
        ) : working ? (
          <Spinner />
        ) : (
          (icon ?? <MessageCircleIcon />)
        )
      }
      avatar={
        row.room ? (
          <RoomFaces shown={row.room.shown} more={row.room.more} label={row.room.names} />
        ) : undefined
      }
      tone={row.room ? undefined : row.needs ? "warning" : "muted"}
      unread={isUnread(row.at, mark)}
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
