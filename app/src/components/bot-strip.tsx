/**
 * A row of bots as doors: each bot's picture over its name, scrolling sideways, the whole tile a press
 * that starts a new chat with that bot and opens it (ADR 0207).
 *
 * It is `BotCard` in `ChipRow` — the app's one "a bot as a picture over a name" tile, in the app's one
 * sideways row; New project's picker is the same pair — so a bot reads the same wherever it stands.
 * The tile over a list is plain at rest, taking the muted background on hover and on focus: a face and
 * a name are the whole of what it is.
 *
 * The bots stand A–Z by the name this device says for each (ADR 0149), as New project's strip does, so
 * two bots a host sealed "Hermes" are told apart here as they are everywhere else. The order is not
 * the reader's to sort: a strip of doors is a map of who there is, and a map that moves is a map to
 * re-learn.
 *
 * The bots handed in are the ones the pressed pill keeps (`keptBots`), and no bot is no strip: the
 * list's own sentence is what says a pill is empty.
 *
 * A tile wears the app's unread dot when that bot's **Main** is past its read point (ADR 0188), and
 * says so in the name it is spoken as. The dot speaks for the bot's own conversation with its host
 * and for nothing else: the chats of its list stand right underneath with dots of their own, so a
 * second count of them up here would say the same news twice.
 *
 * `mains` is handed in rather than read here. A Main is a chat of the bot's, so it rides the one walk
 * the list's rows already make (`useBotRows`), and a strip of bots costs the app's front screen no
 * query of its own.
 */
import { useMemo } from "react"
import { useNavigate } from "react-router"

import { BotCard } from "@/components/bot-card"
import { ChipRow } from "@/components/chip"
import { botsByLabel, labelOf } from "@/lib/bot-name"
import type { Conversation, Profile } from "@/lib/db"
import { useReadPoint } from "@/lib/read-point"
import { hasNews } from "@/lib/session-work"
import { beginChat } from "@/lib/threads"
import { useSaidRefusal } from "@/lib/use-refusal"
import { useBotLabels } from "@/lib/use-bot-labels"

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
  const navigate = useNavigate()
  // Sorted once per set of bots or names rather than once per render, as New project's strip is: a
  // write that wakes the list must not re-sort the tiles under the reader's thumb.
  const sorted = useMemo(() => botsByLabel(bots, labels), [bots, labels])
  const byBot = useMemo(() => {
    const held = new Map<string, Conversation>()
    for (const main of mains) held.set(main.profileId, main)
    return held
  }, [mains])
  // A press starts a chat rather than opening the bot's Main (ADR 0207): the address is minted here,
  // which is why a tile is a press and not a link. A write that refuses is said in passing — a strip
  // of faces has nowhere to draw a notice — and the list already on screen is where the reader stays.
  const refused = useSaidRefusal()
  const start = (bot: Profile) =>
    void refused.write("start the chat", async () => {
      const chat = await beginChat(bot.id)
      navigate(`/c/${chat.id}`, { state: { bot: bot.id } })
    })
  // No bot the pill keeps is no strip at all: an empty group of doors says nothing, and the list's
  // own emptiness sentence is the one thing left to say.
  if (!sorted.length) return null
  return (
    // The strip lives in the list's own column — no bleed past its gutters — so a page of tiles fills
    // the column exactly and no further one peeks in at the edge: a bot is whole or it is not there.
    // The vertical padding is the room a card's focus ring falls in, which a scroll box would cut, and
    // the negative margin gives that room back. The row snaps, so a swipe lands on the next page rather
    // than between two tiles.
    <ChipRow label="Bots" className="mx-0 -my-1 snap-x snap-mandatory gap-1 px-0 py-1">
      {sorted.map((bot) => {
        const main = byBot.get(bot.id)
        return (
          <BotCard
            key={bot.id}
            data-slot="bot-tile"
            data-bot={bot.id}
            onClick={() => start(bot)}
            botId={bot.botId}
            name={labelOf(labels, bot)}
            news={Boolean(main && hasNews(main.updatedAt, readPoint(main.id)))}
            size="lg"
            // Three to a page on a phone and four from the tablet step: a tile is its page's share of the
            // column less its share of the gaps between them — two gaps at three, three at four — so the
            // tiles and their gaps are the column exactly. The gap is the strip's, four pixels rather
            // than eight, so a page reads as faces with air between them rather than as spaced cards.
            className="w-auto min-w-0 basis-[calc((100%_-_0.5rem)_/_3)] snap-start ring-0 md:basis-[calc((100%_-_0.75rem)_/_4)]"
          />
        )
      })}
    </ChipRow>
  )
}
