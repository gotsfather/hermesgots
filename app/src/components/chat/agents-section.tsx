/**
 * The Chat list's **Agents** section: one row a bot, placed by the newest answer it said, drawn where
 * the grid of bot tiles stands once the reader picks *Show agents* in the list's `…` (ADR 0233).
 *
 * A row is the app's list row — the bot's face, its name, what it last answered with and when — and it
 * leads where its tile led: the bot's **Main** where this device holds one, and the bot's doorway where
 * it does not (ADR 0222). It wears the unread dot by the tile's own rule, since the section is the same
 * map of who there is: the dot speaks for that bot's own conversation with its host, and the chats under
 * the section carry theirs (ADR 0188).
 *
 * The bots handed in are the ones the pressed pill keeps, as the strip's are, and none is no section at
 * all: the list's own sentence says what a pill left empty. `rows` rides the one walk the list's rows
 * already made (`useBotRows`), so the section costs the screen no read of its own.
 */
import { Bot } from "@/components/bot"
import type { ChatRowPress } from "@/components/chat/bot-chat-row"
import { ItemGroup, ItemRow, rowLine } from "@/components/item-list"
import { botMainPath } from "@/lib/bot-tabs"
import { botsByLabel, labelOf } from "@/lib/bot-name"
import { agentsOf, chatAge, type BotListRow } from "@/lib/chat-list"
import type { Conversation, Profile } from "@/lib/db"
import { useReadPoint } from "@/lib/read-point"
import { hasNews } from "@/lib/session-work"
import { useNow } from "@/lib/threads"
import { useBotLabels } from "@/lib/use-bot-labels"

export function AgentsSection({
  bots,
  rows,
  mains,
}: {
  /** Every bot this device shows, as the list draws them. */
  bots: readonly Profile[]
  /** The chats the list drew, whose own tails place each agent. */
  rows: readonly BotListRow[]
  /** Their Mains: where a row's press leads where the bot has one. */
  mains: readonly Conversation[]
}) {
  const labels = useBotLabels()
  const readPoint = useReadPoint()
  const now = useNow()
  const agents = agentsOf(botsByLabel(bots, labels), rows)
  // No bot the pill keeps is no section at all: the list's own emptiness sentence is what is left to say.
  if (!agents.length) return null
  const byBot = new Map(mains.map((main) => [main.profileId, main]))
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
              unread={Boolean(main && hasNews(main.updatedAt, readPoint(main.id)))}
              link={link}
            />
          </li>
        )
      })}
    </ItemGroup>
  )
}
