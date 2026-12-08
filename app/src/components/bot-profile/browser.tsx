/**
 * The browser sessions, in the Browser tab of a bot's profile: one row each time Hermes asked this
 * bot's plugin for a browser, newest first, and every row opens the browser page for this bot.
 *
 * The browser itself is a page of its own (ADR 0221): a frame, the controls that drive it and the
 * holder that says who is driving need the whole screen, and a profile tab is a page of the profile.
 * What the tab holds is the way in — the sessions the browser was opened for — and the bot rides the
 * address (`/browser?bot=`), so the page a reader opens can never drive another bot's browser.
 */
import { useEffect, useState } from "react"
import { Globe, MonitorIcon } from "lucide-react"
import { Link } from "react-router"

import { EmptyPane } from "@/components/empty-pane"
import { Button } from "@/components/ui/button"
import { Spinner } from "@/components/ui/spinner"
import { serverConfig } from "@/lib/connection"
import type { Profile } from "@/lib/db"
import { usePluginBrowserReason, usePluginFeature, usePluginSettled } from "@/lib/features"
import { formatWhen } from "@/lib/format"
import { getBrowserSessions, type BrowserSession } from "@/lib/hermes"
import { READ_TIMEOUT_MS } from "@/lib/freshness"
import { useNow } from "@/lib/threads"

/**
 * What the pane says when the host answered without the feature, and when it never answered at all.
 * The second is not a refusal: a host that is away has said nothing, and the address under it is
 * what tells the reader which one to go and look at.
 */
const NO_BROWSER = "This bot's host can't show a browser."
const NO_ANSWER = "This bot's host didn't answer whether it can show a browser."
const NO_LIST = "This bot's host doesn't list its browser sessions."

export function BrowserTab({ profile }: { profile: Profile }) {
  const config = serverConfig(profile)
  const answer = usePluginFeature(config, "browser")
  /** The host's own words for why it can't, where it gave any (ADR 0222). */
  const why = usePluginBrowserReason(config)
  const supported = answer === "yes"
  /** Whether the host's read has ended at all: until it has, nobody has said it can't browse. */
  const settled = usePluginSettled(config)
  /** Whether this host lists the sessions it has opened a browser for (plugin 0.8x and newer). */
  const lists = usePluginFeature(config, "browser_sessions")
  const [sessions, setSessions] = useState<BrowserSession[] | null>(null)
  const [failure, setFailure] = useState<string | null>(null)
  const now = useNow()
  const open = `/browser?bot=${encodeURIComponent(profile.id)}`

  useEffect(() => {
    if (lists !== "yes") return
    let live = true
    const stop = new AbortController()
    void getBrowserSessions(
      config,
      AbortSignal.any([stop.signal, AbortSignal.timeout(READ_TIMEOUT_MS)]),
    )
      .then((rows) => {
        if (!live) return
        setSessions(rows)
        setFailure(null)
      })
      .catch((failed: unknown) => {
        if (!live) return
        setFailure(
          failed instanceof Error && failed.message ? failed.message : "The list didn't answer.",
        )
      })
    return () => {
      live = false
      stop.abort()
    }
    // The bot's id is what the read is for: `config` is made fresh off it every render.
  }, [profile.id, lists]) // eslint-disable-line react-hooks/exhaustive-deps

  if (answer === "unknown" && !settled)
    return (
      <div className="flex min-h-40 items-center justify-center">
        <Spinner />
      </div>
    )

  if (!supported)
    return (
      <div data-profile-browser className="flex min-h-56 flex-col">
        <EmptyPane icon={Globe} slot="browser-empty">
          {answer === "no" ? (why ? `${NO_BROWSER} (${why})` : NO_BROWSER) : NO_ANSWER}
          {config.baseUrl.trim() ? (
            <span className="mt-1 block break-all text-xs text-muted-foreground/80">
              {config.baseUrl.trim()}
            </span>
          ) : null}
        </EmptyPane>
      </div>
    )

  return (
    <div data-profile-browser className="flex flex-col gap-2">
      {lists === "yes" && sessions === null && !failure ? (
        <div className="flex min-h-40 items-center justify-center">
          <Spinner />
        </div>
      ) : sessions?.length ? (
        <div data-browser-sessions className="flex flex-col gap-2">
          {sessions.map((session) => {
            const when = session.at ? Date.parse(session.at) : Number.NaN
            const page = session.title || session.url || "Untitled page"
            return (
              <Link
                key={session.id}
                to={open}
                data-browser-session={session.id}
                className="flex items-center gap-3 rounded-2xl border bg-card px-4 py-3 text-left transition-colors hover:bg-muted/60"
              >
                <MonitorIcon aria-hidden className="size-4 shrink-0 text-muted-foreground" />
                <span className="flex min-w-0 flex-1 flex-col">
                  <span className="truncate text-sm font-medium">{page}</span>
                  <span className="truncate text-xs text-muted-foreground">
                    {Number.isNaN(when) ? session.url : formatWhen(when, now)}
                    {session.url ? ` · ${session.url}` : ""}
                  </span>
                </span>
              </Link>
            )
          })}
        </div>
      ) : (
        // Nothing to list yet: the tab says why, and the door stands under it — the one thing a
        // reader with no sessions can still do.
        <div className="flex min-h-56 flex-col items-center justify-center gap-3 rounded-2xl border bg-card px-6 py-8 text-center">
          <MonitorIcon aria-hidden className="size-10 text-muted-foreground" />
          <p className="text-sm text-muted-foreground" data-profile-empty="browser">
            {failure ?? (lists === "no" ? NO_LIST : "The bot hasn't browsed yet.")}
          </p>
          <Button nativeButton={false} render={<Link to={open} />} data-profile-browser-open>
            Open the browser
          </Button>
        </div>
      )}
      {failure && sessions?.length ? (
        <p className="text-xs text-muted-foreground">{failure}</p>
      ) : null}
    </div>
  )
}

