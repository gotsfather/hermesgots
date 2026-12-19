/**
 * A sub-agent's own transcript, read only: what it was asked, what it did and what it said, as the
 * chat draws a reply. A sub-agent is a session of its own on the host, so its messages are read the
 * way a chat's are (`/api/sessions/{id}/messages`), and read again while it works. New in the app.
 */
import { useEffect, useMemo, useState } from "react"

import { readPage, type Connection } from "@/chat-next/api"
import { PAGE } from "@/chat-next/pages"
import { foldTurns, type Row } from "@/chat-next/fold"
import { chatRows } from "@/chat-next/rows"
import type { Bot } from "@/components/bots"
import { BotText, MyBubble, WorkRow } from "@/components/chat-parts"
import { PageSheet } from "@/components/page-frame"

/** The most pages read: a sub-agent's work is short, and a sheet isn't the place for a long one. */
const MAX_PAGES = 6
/** How often a sub-agent still at work is read again. */
const AGAIN_MS = 4_000

/** The sheet's chat transcript while the sub-agent's messages are read. */
function SubAgentSkeleton({ label }: { label: string }) {
  return (
    <div role="status" data-skeleton="sub-agent" className="m-skeleton flex flex-col gap-4 py-1">
      <span className="sr-only">{label}</span>
      <div aria-hidden className="flex justify-end">
        <div className="flex w-3/5 flex-col gap-1.5 rounded-2xl bg-muted px-4 py-3">
          <span className="m-skeleton-block h-4 w-full rounded-full" />
          <span className="m-skeleton-block h-4 w-2/3 rounded-full" />
        </div>
      </div>
      <div aria-hidden className="flex flex-col gap-2">
        {[0, 1].map((work) => (
          <div key={work} className="flex items-center gap-2">
            <span className="m-skeleton-block size-4 shrink-0 rounded-sm" />
            <span className="m-skeleton-block h-3.5 w-2/3 rounded-full" />
          </div>
        ))}
      </div>
      <div aria-hidden className="flex flex-col gap-1.5">
        <span className="m-skeleton-block h-4 w-full rounded-full" />
        <span className="m-skeleton-block h-4 w-11/12 rounded-full" />
        <span className="m-skeleton-block h-4 w-3/4 rounded-full" />
      </div>
    </div>
  )
}

export function SubAgentSheet({
  bot,
  connection,
  session,
  title,
  sub,
  working,
  start,
  onClose,
}: {
  bot: Bot
  connection: Connection
  /** The sub-agent's own session on the host. */
  session: string
  title: string
  /** Where it stands: at work, finished or stopped. */
  sub: string
  working: boolean
  /** Storybook's loading frame: the transcript stays pending. */
  start?: "reading"
  onClose: () => void
}) {
  const [read, setRead] = useState<{ rows: Row[]; more: boolean } | "failed">()
  const { server, key } = connection
  useEffect(() => {
    if (start === "reading") return
    const controller = new AbortController()
    const host = { server, key }
    let timer: ReturnType<typeof setTimeout> | undefined
    const once = async () => {
      try {
        const pages: Row[][] = []
        for (let at = 0; at < MAX_PAGES; at++) {
          const page = await readPage(host, session, at * PAGE, controller.signal)
          pages.unshift(page)
          if (page.length < PAGE) break
        }
        if (controller.signal.aborted) return
        const more = (pages[0]?.length ?? 0) >= PAGE && pages.length === MAX_PAGES
        setRead({ rows: pages.flat(), more })
      } catch {
        if (!controller.signal.aborted) setRead((was) => (was && was !== "failed" ? was : "failed"))
      }
      if (working && !controller.signal.aborted) timer = setTimeout(() => void once(), AGAIN_MS)
    }
    void once()
    return () => {
      controller.abort()
      clearTimeout(timer)
    }
  }, [server, key, session, working, start])

  const rows = useMemo(
    () =>
      read && read !== "failed"
        ? chatRows({ turns: foldTurns(read.rows, { partial: read.more }), running: working })
        : [],
    [read, working],
  )

  return (
    <PageSheet title={title} sub={sub} onClose={onClose}>
      {read === undefined ? (
        <SubAgentSkeleton label="Reading what it did…" />
      ) : read === "failed" ? (
        <p className="text-sm text-muted-foreground">Couldn’t reach {bot.host} to read it.</p>
      ) : rows.length === 0 ? (
        <p className="text-sm text-muted-foreground">Nothing written yet.</p>
      ) : (
        <div role="log" className="m-loaded flex flex-col gap-4 pb-2">
          {read.more && (
            <p className="text-xs text-muted-foreground">Its earliest steps aren’t shown.</p>
          )}
          {rows.map((row) => {
            switch (row.k) {
              case "me":
                return <MyBubble key={row.id} text={row.t} botName={bot.name} />
              case "bot":
                return <BotText key={row.id} text={row.t} caret={row.caret} />
              case "work":
                return (
                  <WorkRow
                    key={row.id}
                    title={row.title}
                    sub={row.sub}
                    added={row.added}
                    removed={row.removed}
                    steps={row.steps}
                    done={row.done}
                    stopped={row.stopped}
                  />
                )
              default:
                return null
            }
          })}
        </div>
      )}
    </PageSheet>
  )
}
