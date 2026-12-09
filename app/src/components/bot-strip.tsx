/**
 * A grid of bots as doors: each bot's picture over its name, the whole tile a link into that bot's chat
 * — its **Main**'s own address where this device holds one, and the bot's doorway (`/b/<bot>`) where it
 * does not (ADR 0222).
 *
 * The address is the chat's own whenever there is a chat to open, because the doorway is a screen with
 * nothing of the list beside it: a press through it takes the whole chat screen down and builds it
 * again, where a chat's address swaps the chat the way a list row does (ADR 0222).
 *
 * It is `BotCard` in `ChipRow` — the app's one "a bot as a picture over a name" tile, in the app's one
 * sideways row; New project's picker is the same pair — so a bot reads the same wherever it stands.
 * The tile over a list is plain at rest, taking the muted background on hover and on focus: a face and
 * a name are the whole of what it is.
 *
 * **Two rows a page**, paging sideways: four tiles to a row on a phone, six from the tablet step, and four
 * again once the list stands in a lane beside a chat (`useSplit`) — the split view's 412px lane holds
 * four, where the full column holds six. A page is a whole number of rows, so a swipe moves whole tiles
 * and never rests with one cut by the edge (ADR 0205), and it fills the list's column exactly — no
 * further page peeks in. A device holding fewer bots than a page fills its one page with as many as it
 * has.
 *
 * The bots stand A–Z by the name this device says for each (ADR 0149), as New project's strip does, so
 * two bots a host sealed "Hermes" are told apart here as they are everywhere else. The order is not
 * the reader's to sort: a grid of doors is a map of who there is, and a map that moves is a map to
 * re-learn.
 *
 * The bots handed in are the ones the pressed pill keeps (`keptBots`), and no bot is no grid: the
 * list's own sentence is what says a pill is empty.
 *
 * A tile wears the app's unread dot when that bot's **Main** is past its read point (ADR 0188), and
 * says so in the name it is spoken as. The dot speaks for the bot's own conversation with its host
 * and for nothing else: the chats of its list stand right underneath with dots of their own, so a
 * second count of them up here would say the same news twice.
 *
 * `mains` is handed in rather than read here. A Main is a chat of the bot's, so it rides the one walk
 * the list's rows already make (`useBotRows`), and a grid of bots costs the app's front screen no
 * query of its own.
 */
import { BotCard } from "@/components/bot-card"
import { ChipRow } from "@/components/chip"
import { botMainPath } from "@/lib/bot-tabs"
import { botsByLabel, labelOf } from "@/lib/bot-name"
import type { Conversation, Profile } from "@/lib/db"
import { useWide } from "@/lib/media"
import { useSplit } from "@/lib/pane"
import { useReadPoint } from "@/lib/read-point"
import { hasNews } from "@/lib/session-work"
import { useBotLabels } from "@/lib/use-bot-labels"
import { cn } from "@/lib/utils"

const ROWS = 2

export function BotStrip({
  bots,
  mains,
}: {
  /** Every bot this device shows, as the list draws them. */
  bots: readonly Profile[]
  /** Their Mains: one conversation a bot, where the bot has one. */
  mains: readonly Conversation[]
}) {
  const labels = useBotLabels()
  const readPoint = useReadPoint()
  // How many tiles stand a row: four on a phone, six from the tablet step, and four again once the list
  // stands in a lane beside a chat — the split view, which takes the lane's width and is the one thing
  // the extra two columns need. Neither the order nor the lookup is memoised: the screen hands a fresh
  // array of bots on every render (it is the pill's own answer), so a memo would be rebuilt anyway, and
  // a handful of bots is cheaper to sort than it is to keep apart from what it was sorted from.
  const wide = useWide()
  const split = useSplit()
  const columns = wide && !split ? 6 : 4
  const sorted = botsByLabel(bots, labels)
  const byBot = new Map<string, Conversation>()
  for (const main of mains) byBot.set(main.profileId, main)
  // No bot the pill keeps is no grid at all: an empty group of doors says nothing, and the list's
  // own emptiness sentence is the one thing left to say.
  if (!sorted.length) return null
  const pages: Profile[][] = []
  for (let at = 0; at < sorted.length; at += columns * ROWS) {
    pages.push(sorted.slice(at, at + columns * ROWS))
  }
  return (
    // The grid lives in the list's own column — no bleed past its gutters — so a page of tiles fills
    // the column exactly and no further page peeks in at the edge: a bot is whole or it is not there.
    // The vertical padding is the room a card's focus ring falls in, which a scroll box would cut, and
    // the negative margin gives that room back. The row snaps, so a swipe lands on the next page rather
    // than between two tiles; pages butt against each other, each holding the gaps between its cells.
    <ChipRow label="Bots" className="mx-0 -my-1 snap-x snap-mandatory gap-0 px-0 py-1">
      {pages.map((page, index) => (
        <div
          key={index}
          data-slot="bot-page"
          className={cn(
            "grid w-full shrink-0 snap-start gap-1",
            columns === 6 ? "grid-cols-6" : "grid-cols-4",
          )}
        >
          {page.map((bot) => {
            const main = byBot.get(bot.id)
            return (
              <BotCard
                key={bot.id}
                data-slot="bot-tile"
                data-bot={bot.id}
                // The chat itself where this device holds the bot's Main: the doorway is a screen with
                // nothing of the list beside it, so a press through it takes the whole chat screen down
                // and builds it again — while a chat's own address swaps the chat beside the list the way
                // a row does (ADR 0222). A bot with no Main here is still its door's.
                to={main ? `/c/${main.id}` : botMainPath(bot.id)}
                botId={bot.botId}
                name={labelOf(labels, bot)}
                news={Boolean(main && hasNews(main.updatedAt, readPoint(main.id)))}
                size="lg"
                // A tile is its cell: the page's grid says how many stand in a row, and the gap is the
                // grid's own, four pixels rather than eight, so a page reads as faces with air between
                // them rather than as spaced cards.
                className="w-full min-w-0 ring-0"
              />
            )
          })}
        </div>
      ))}
    </ChipRow>
  )
}
