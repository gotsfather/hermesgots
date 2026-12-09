/**
 * The Chat list's **Agents** section: one row a bot, placed by the tail of its **Main**, drawn where
 * the grid of bot tiles stands once the reader picks *Agents List* in the list's `…` (ADR 0233).
 *
 * A row is the app's list row — the bot's face, its name, what that Main last said and when — and it
 * leads where its tile led: the bot's **Main** where this device holds one, and the bot's doorway where
 * it does not (ADR 0222). A Main nothing has been said in yet says so in the row's line, so an agent
 * with no message of its own draws the app's sentence rather than an empty line. It wears the unread dot
 * by the tile's own rule, since the section is the same map of who there is: the dot speaks for that
 * bot's own conversation with its host, and the chats under the section carry theirs (ADR 0188).
 *
 * The bots handed in are the ones the pressed pill keeps, as the strip's are, and none is no section at
 * all: the list's own sentence says what a pill left empty. `mains` are those bots' Mains as rows, their
 * tails read out of the one walk the list's rows already made (`useBotRows`), so the section costs the
 * screen no read of its own.
 */
import { Bot } from "@/components/bot"
import type { ChatRowPress } from "@/components/chat/bot-chat-row"
import { ItemGroup, ItemRow, rowLine } from "@/components/item-list"
import { botMainPath } from "@/lib/bot-tabs"
import { botsByLabel, labelOf } from "@/lib/bot-name"
import { agentsOf, chatAge, type ChatWithBot } from "@/lib/chat-list"
import type { Profile } from "@/lib/db"
import { useReadPoint } from "@/lib/read-point"
import { hasNews } from "@/lib/session-work"
import { useNow } from "@/lib/threads"
import { useBotLabels } from "@/lib/use-bot-labels"

export function AgentsSection({
  bots,
  mains,
}: {
  /** Every bot this device shows, as the list draws them. */
  bots: readonly Profile[]
  /** Their Mains as rows, whose own tails place each agent. */
  mains: readonly ChatWithBot[]
}) {
  const labels = useBotLabels()
  const readPoint = useReadPoint()
  const now = useNow()
  const agents = agentsOf(botsByLabel(bots, labels), mains)
  // No bot the pill keeps is no section at all: the list's own emptiness sentence is what is left to say.
  if (!agents.length) return null
  const byBot = new Map(mains.map((main) => [main.bot.id, main]))
  return (
    <ItemGroup group={{ label: "Agents", items: agents }} listSlot="agent-rows">
      {agents.map(({ bot, at, line }) => {
        const main = byBot.get(bot.id)
        const link: ChatRowPress = {
          to: main ? `/c/${main.id}` : botMainPath(bot.id),
          state: { bot: bot.id },
        }
        return (
          <li key={bot.id}>
            <ItemRow
              // The face is the row's whole mark: a bot's picture where a chat's disc stands.
              icon={null}
              avatar={<Bot id={bot.botId} className="size-10" />}
              title={labelOf(labels, bot)}
              line={rowLine(line)}
              when={at === undefined ? undefined : chatAge(at, now)}
              unread={Boolean(main && hasNews(main.newsAt ?? main.at, readPoint(main.id)))}
              link={link}
            />
          </li>
        )
      })}
    </ItemGroup>
  )
}
