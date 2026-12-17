/**
 * The bot profile's own pieces with a real bot: its bar, and the Upcoming and Browser tabs. One of its
 * files opens in the Previewer. The page that puts them together is `screens/profile-place.tsx`.
 */
import { ArrowLeftIcon, CalendarIcon, EllipsisIcon, GlobeIcon, XIcon } from "lucide-react"
import { useEffect, useMemo, useState, type ReactNode } from "react"

import { FloatButton } from "@/components/float-button"
import { BackButton } from "@/components/page-frame"
import { NOT_SET, SettingsRow, SettingsSection } from "@/components/profile-parts"
import { useDevice } from "@/components/responsive"
import { Skeleton } from "@/components/skeleton"
import { cronJobsOf } from "@/lib/cron-jobs"
import { BROWSER_SESSIONS_MS } from "@/lib/freshness"
import type { HostConnection } from "@/lib/plugin-info"
import { closeBrowserSession, readBrowserSessions, type BrowserSession } from "@/lib/profile-host"
import { whenText, words } from "@/lib/profile-words"
import { routineGroups } from "@/lib/routine-groups"
import { describeSchedule } from "@/lib/schedule"
import { tell } from "@/lib/tell"

/** The page's own bar over its column: Back, and ⋯ for the bot. */
export function ProfileFrame({
  name,
  back = "Chat",
  title,
  onBack,
  onMore,
  children,
}: {
  name: string
  /** Where Back goes, for the wide bar's words. */
  back?: string
  /** A page under the profile names itself under the bar. */
  title?: string
  onBack: () => void
  /** Opens the bot's … menu from its button. */
  onMore?: (button: HTMLElement) => void
  children: ReactNode
}) {
  const wide = useDevice() !== "phone"
  return (
    <div className="mx-auto flex w-full max-w-[560px] flex-col gap-5 pb-8">
      <div className="flex min-h-14 items-center justify-between gap-2">
        {wide ? (
          <BackButton to={back} onClick={onBack} />
        ) : (
          <FloatButton aria-label="Back" onClick={onBack}>
            <ArrowLeftIcon />
          </FloatButton>
        )}
        {!onMore ? null : wide ? (
          <button
            type="button"
            aria-label={`More for ${name}`}
            aria-haspopup="menu"
            onClick={(e) => onMore(e.currentTarget)}
            className="inline-flex size-11 items-center justify-center rounded-full hover:bg-accent"
          >
            <EllipsisIcon className="size-5" />
          </button>
        ) : (
          <FloatButton
            aria-label={`More for ${name}`}
            aria-haspopup="menu"
            onClick={(e) => onMore(e.currentTarget)}
          >
            <EllipsisIcon />
          </FloatButton>
        )}
      </div>
      {title && <h1 className="px-1 text-[26px] font-semibold">{title}</h1>}
      {children}
    </div>
  )
}

/** The enabled routines under Daily, Weekly, Monthly and Custom, each with when it runs. */
export function Upcoming({ name, jobs }: { name: string; jobs: unknown[] | undefined }) {
  const groups = useMemo(
    () => routineGroups(cronJobsOf({ jobs: jobs ?? [] }).filter((j) => j.enabled)),
    [jobs],
  )
  if (jobs === undefined)
    return <Skeleton shape="rows" count={3} label={`Reading ${name}’s routines…`} />
  if (!groups.length) return <Quiet>{name} has no routines yet.</Quiet>
  return (
    <div className="m-loaded flex flex-col gap-4">
      {groups.map((group) => (
        <SettingsSection key={group.key} title={group.label}>
          {group.items.map((job) => (
            <SettingsRow
              key={job.id}
              icon={CalendarIcon}
              title={job.title}
              value={
                // The host's next run carries its zone, so a host elsewhere says its own clock.
                describeSchedule(
                  job.schedule,
                  typeof job.nextRunAt === "string" ? job.nextRunAt : null,
                ) || NOT_SET
              }
            />
          ))}
        </SettingsSection>
      ))}
    </div>
  )
}

/**
 * The browser sessions it opened, newest first, each with Close where the host can close its tab.
 * A host that can't show a browser says why, in its own words where it gives some.
 */
export function BrowserTab({
  name,
  host,
  info,
  has,
}: {
  name: string
  host: HostConnection | undefined
  info: { browserReason?: string } | null | undefined
  has: (feature: string) => boolean
}) {
  const browses = has("browser")
  const lists = has("browser_sessions")
  const closes = has("browser_close")
  const [sessions, setSessions] = useState<{ key: string; rows: BrowserSession[] }>()
  const [failed, setFailed] = useState<string>()
  const [closing, setClosing] = useState<string>()
  const key = host ? `${host.baseUrl}\n${host.apiKey}` : ""
  useEffect(() => {
    if (!host || !lists) return
    let gone = false
    const read = () => {
      if (document.visibilityState !== "visible") return
      readBrowserSessions(host).then(
        (rows) => {
          if (gone) return
          setSessions({ key, rows })
          setFailed(undefined)
        },
        (error: unknown) => !gone && setFailed(words(error, "The list didn’t answer.")),
      )
    }
    read()
    const timer = setInterval(read, BROWSER_SESSIONS_MS)
    return () => {
      gone = true
      clearInterval(timer)
    }
  }, [host, key, lists])

  if (info === undefined)
    return <Skeleton shape="rows" count={3} label={`Asking ${name}’s host…`} />
  if (info === null)
    return <Quiet>{name}’s host didn’t answer whether it can show a browser.</Quiet>
  if (!browses)
    return (
      <Quiet>
        {name}’s host can’t show a browser.
        {info.browserReason && (
          <span className="mt-1 block text-xs text-muted-foreground">{info.browserReason}</span>
        )}
      </Quiet>
    )
  if (!lists) return <Quiet>{name}’s host doesn’t list its browser sessions.</Quiet>
  const rows = sessions?.key === key ? sessions.rows : undefined
  if (!rows)
    return failed ? (
      <Quiet>{failed}</Quiet>
    ) : (
      <Skeleton shape="rows" count={3} label={`Reading ${name}’s browser sessions…`} />
    )
  if (!rows.length) return <Quiet>{failed ?? `${name} hasn’t browsed yet.`}</Quiet>
  return (
    <div className="m-loaded flex flex-col gap-2">
      <SettingsSection title="Visits">
        {rows.map((session) => {
          const page = session.title || session.url || "Untitled page"
          const at = Date.parse(session.at)
          const line = [Number.isNaN(at) ? "" : whenText(at), session.url]
            .filter(Boolean)
            .join(" · ")
          return (
            <div key={session.id} className="flex items-center gap-1 pr-2">
              <div className="min-w-0 flex-1">
                <SettingsRow icon={GlobeIcon} title={page} sub={line} />
              </div>
              {closes && session.browser === "builtin" && (
                <button
                  type="button"
                  aria-label={`Close ${page}`}
                  disabled={closing === session.id}
                  onClick={async () => {
                    if (!host) return
                    setClosing(session.id)
                    try {
                      const { closed } = await closeBrowserSession(host, session.id)
                      setSessions(
                        (held) =>
                          held && { ...held, rows: held.rows.filter((r) => r.id !== session.id) },
                      )
                      tell(closed ? "Tab closed" : "That tab had already gone")
                    } catch (error) {
                      tell.error(words(error, "The tab didn’t close."))
                    } finally {
                      setClosing(undefined)
                    }
                  }}
                  className="inline-flex size-11 shrink-0 items-center justify-center rounded-full text-muted-foreground hover:bg-accent disabled:opacity-50"
                >
                  <XIcon className="size-5" />
                </button>
              )}
            </div>
          )
        })}
      </SettingsSection>
      {failed && <p className="px-1 text-xs text-muted-foreground">{failed}</p>}
    </div>
  )
}

export function Quiet({ children }: { children: ReactNode }) {
  return <p className="px-4 py-12 text-center text-muted-foreground">{children}</p>
}
