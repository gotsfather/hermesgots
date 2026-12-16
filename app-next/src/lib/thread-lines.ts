/**
 * The last line a thread's row shows, and the title Hermes gave a chat still called "New chat". No
 * route lists either, so each is read from the session itself — a page of a few rows — and kept on
 * the row, local to this device, until the chat moves again.
 */
import { readPage, type Connection } from "@/chat-next/api"
import type { Row } from "@/chat-next/fold"
import { NEW_CHAT_TITLE } from "@/lib/chats"
import { db, type Conversation, type Profile } from "@/lib/db"
import { READ_TIMEOUT_MS } from "@/lib/freshness"
import { serverRoot } from "@/lib/host-url"
import type { LiveRuns } from "@/lib/live-runs"
import { ask } from "@/lib/net-watch"
import { rowText } from "@/lib/row-text"
import { oneLine, plainLine } from "@/lib/words"

/** How many sessions are read at once, so a long list doesn't flood the host. */
const AT_ONCE = 3
/** Rows read per session: enough to find the newest words past a run of tool rows. */
const ROWS = 6

/** The newest words in a page of rows, as one short line. A page is oldest first, so it reads back. */
export function lastLineOf(rows: Row[]): string | undefined {
  for (const row of [...rows].reverse()) {
    if (row.role !== "assistant" && row.role !== "user") continue
    const text = plainLine(rowText(row.content))
    if (text) return oneLine(text, 140)
  }
  return undefined
}

async function hermesTitle(connection: Connection, session: string) {
  const response = await ask(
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

const wantsTitle = (chat: Conversation) => chat.title === NEW_CHAT_TITLE && !chat.titleEdited

/** The waits before each later ask for a title Hermes hasn't given yet. */
const TITLE_WAITS = [3_000, 6_000, 12_000, 24_000]
/** Chats whose title is being waited for, so two passes don't wait twice. */
const titling = new Set<string>()

/** Asks again for a title Hermes hasn't given yet, until it has, the chat is named here, or the waits run out. */
async function titleLater(connection: Connection, chat: Conversation) {
  if (titling.has(chat.id)) return
  titling.add(chat.id)
  try {
    for (const wait of TITLE_WAITS) {
      await new Promise((done) => setTimeout(done, wait))
      const now = await db.conversations.get(chat.id)
      if (!now || !wantsTitle(now) || now.hermesTitle) return
      const title = await hermesTitle(connection, chat.hermesSessionId).catch(() => undefined)
      if (title) return void (await db.conversations.update(chat.id, { hermesTitle: title }))
    }
  } finally {
    titling.delete(chat.id)
  }
}

/**
 * The clock a row's line is read against: the chat's own, or later, the moment its last run ended on
 * the host. A reply or Hermes's title lands after the send that moved the chat, so the run's end is
 * what says there is something new to read.
 */
export function lineClock(chat: Conversation, runs: LiveRuns) {
  return Math.max(chat.updatedAt, runs.ended[chat.hermesSessionId] ?? 0)
}

/** Each chat's clock when it was last read, so one isn't read twice for the same moment. */
const asked = new Map<string, number>()

/** Whether a row's kept line is older than its clock, and not already being read for it. */
function due(chat: Conversation, clock: number) {
  if (((chat.lineAt as number | undefined) ?? 0) >= clock) return false
  return (asked.get(chat.id) ?? 0) < clock
}

/** Reads the lines (and Hermes's titles) the rows shown still lack, a few sessions at a time. */
export async function fillLines(bot: Profile, chats: Conversation[], runs: LiveRuns) {
  const connection = { server: bot.baseUrl, key: bot.apiKey }
  const reading = chats
    .filter((chat) => !chat.room)
    .map((chat) => ({ chat, clock: lineClock(chat, runs) }))
    .filter(({ chat, clock }) => due(chat, clock))
  for (let i = 0; i < reading.length; i += AT_ONCE)
    await Promise.all(
      reading.slice(i, i + AT_ONCE).map(async ({ chat, clock }) => {
        asked.set(chat.id, clock)
        try {
          const signal = AbortSignal.timeout(READ_TIMEOUT_MS)
          const [rows, title] = await Promise.all([
            readPage(connection, chat.hermesSessionId, 0, signal, false, ROWS),
            wantsTitle(chat)
              ? hermesTitle(connection, chat.hermesSessionId).catch(() => undefined)
              : undefined,
          ])
          const line = lastLineOf(rows)
          // Hermes names a chat a moment after its first reply, often after the run has ended: a
          // title still missing then is asked for again a few times, so a new thread's name lands.
          if (!title && wantsTitle(chat)) void titleLater(connection, chat)
          // Nothing to show yet: the run's end moves the clock and asks again.
          if (!line && !title) return
          // Local fields only: the clock sync merges on stays where it was.
          await db.conversations.update(chat.id, {
            ...(line ? { lastLine: line, lineAt: clock } : {}),
            ...(title ? { hermesTitle: title } : {}),
          })
        } catch {
          // An away host keeps the row's old line, and the next pass asks again.
          asked.delete(chat.id)
        }
      }),
    )
}
