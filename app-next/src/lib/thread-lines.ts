/**
 * The last line a thread's row shows, and the title Hermes gave a chat still called "New chat". No
 * route lists either, so each is read from the session itself — a page of a few rows — and kept on
 * the row, local to this device, until the chat moves again.
 */
import { readPage, type Connection } from "@/chat-next/api"
import type { Row } from "@/chat-next/fold"
import { NEW_CHAT_TITLE } from "@/lib/chats"
import { db, type Conversation, type Profile } from "@/lib/db"
import { serverRoot } from "@/lib/host-url"
import { READ_TIMEOUT_MS } from "@/lib/freshness"
import { rowText } from "@/lib/row-text"

/** How many sessions are read at once, so a long list doesn't flood the host. */
const AT_ONCE = 3
/** Rows read per session: enough to find the newest words past a run of tool rows. */
const ROWS = 6

/** The newest words in a page of rows, as one short line. A page is oldest first, so it reads back. */
export function lastLineOf(rows: Row[]): string | undefined {
  for (const row of [...rows].reverse()) {
    if (row.role !== "assistant" && row.role !== "user") continue
    const text = rowText(row.content)
      .replace(/[*_`#>]+/g, "")
      .replace(/\s+/g, " ")
      .trim()
    if (text) return text.length > 140 ? `${text.slice(0, 139)}…` : text
  }
  return undefined
}

async function hermesTitle(connection: Connection, session: string) {
  const response = await fetch(
    `${serverRoot(connection.server)}/api/sessions/${encodeURIComponent(session)}`,
    {
      headers: connection.key ? { Authorization: `Bearer ${connection.key}` } : {},
      signal: AbortSignal.timeout(READ_TIMEOUT_MS),
    },
  )
  if (!response.ok) return undefined
  const body = (await response.json()) as { session?: { title?: unknown } }
  const title = body.session?.title
  return typeof title === "string" && title.trim() ? title.trim() : undefined
}

const asked = new Set<string>()

/** Whether a row's kept line is older than the chat. */
function stale(chat: Conversation) {
  return ((chat.lineAt as number | undefined) ?? 0) < chat.updatedAt
}

/** Reads the lines (and Hermes's titles) the rows shown still lack, a few sessions at a time. */
export async function fillLines(bot: Profile, chats: Conversation[]) {
  const connection = { server: bot.baseUrl, key: bot.apiKey }
  const due = chats.filter(
    (chat) => !chat.room && stale(chat) && !asked.has(`${chat.id}:${chat.updatedAt}`),
  )
  for (let i = 0; i < due.length; i += AT_ONCE)
    await Promise.all(
      due.slice(i, i + AT_ONCE).map(async (chat) => {
        asked.add(`${chat.id}:${chat.updatedAt}`)
        try {
          const signal = AbortSignal.timeout(READ_TIMEOUT_MS)
          const [rows, title] = await Promise.all([
            readPage(connection, chat.hermesSessionId, 0, signal, false, ROWS),
            chat.title === NEW_CHAT_TITLE && !chat.titleEdited
              ? hermesTitle(connection, chat.hermesSessionId).catch(() => undefined)
              : undefined,
          ])
          // Local fields only: the clock sync merges on stays where it was.
          await db.conversations.update(chat.id, {
            lastLine: lastLineOf(rows) ?? "",
            lineAt: chat.updatedAt,
            ...(title ? { hermesTitle: title } : {}),
          })
        } catch {
          // Asked again once the chat moves; an away host keeps the row's old line.
        }
      }),
    )
}
