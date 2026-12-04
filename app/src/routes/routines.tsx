import { useCallback, useEffect, useState } from "react"
import { useLiveQuery } from "dexie-react-hooks"
import { Navigate, useNavigate, useParams } from "react-router"
import { PlusIcon, RefreshCwIcon } from "lucide-react"

import { botNewRoutinePath, botRoutinesPath } from "@/lib/bot-tabs"
import { LIST_MS, SAFETY_MS } from "@/lib/freshness"
import { BackButton } from "@/components/back-button"
import { ChatHeader } from "@/components/chat/chat-header"
import { Chip, ChipRow } from "@/components/chip"
import {
  MISSING_JOBS,
  RoutineSection,
  type Filter,
  type RoutineRead,
} from "@/components/routine-section"
import { Button } from "@/components/ui/button"
import { PluginMissingError, refusalWords, syncCron } from "@/lib/cron"
import { db, getActiveProfile } from "@/lib/db"
import { UNNAMED, useChatLead } from "@/lib/chat-lead"
import { listPathOf, useChatLayout } from "@/lib/chat-layout"
import { useChanges, useLive } from "@/lib/live"
import { useNav } from "@/lib/nav"
import { usePoll } from "@/lib/poll"
import { HEADER_BUTTON, PAGE_BODY } from "@/lib/layout"
import { cn } from "@/lib/utils"

/**
 * A bot's routines: its jobs and their runs, at `/b/<bot>/routines`. The page names the screen alone:
 * a routine belongs to the bot whose list opened this one, so no face, name or count of the bot is
 * drawn — the top bar is the bot's chat list's, whose one control names only the screen it returns to,
 * and the pills over the jobs filter them by state.
 */
export function RoutinesPage() {
  const { profileId = "" } = useParams()
  // The answer names the address it ran for, so one bot's row can never pass for another's.
  const answered = useLiveQuery(async () => {
    const bot = profileId ? await db.profiles.get(profileId) : undefined
    return { profileId, bot: bot ?? null }
  }, [profileId])
  const bot = answered && answered.profileId === profileId ? answered.bot : undefined
  // A bot's screens all wear one way back — the control leading the bar, named for the list it lands on
  // — with the platform's press registered beside it (ADR 0144). Under Bot Chat v1 the routines control
  // stands in the corner of the bot's Side Chat List, so this page steps back onto that list; under the
  // new UX there is no bot's list to stand in, and it steps back onto the app's one Chat list.
  // A page, not a chat: it keeps its way back even with the list beside it.
  const lead = useChatLead({ bot: profileId, beside: false })
  const layout = useChatLayout()
  const list = listPathOf(layout, profileId)
  const { up } = useNav()
  const navigate = useNavigate()
  const [tick, setTick] = useState(0)
  const [pollTick, setPollTick] = useState(0)
  // Which state the reader asked the page for. A page remembers nothing across visits: this is the
  // component's own state, not a kept setting.
  const [filter, setFilter] = useState<Filter>("all")
  const refresh = useCallback(() => setTick((n) => n + 1), [])

  usePoll(() => setPollTick((n) => n + 1), LIST_MS, [], { immediate: false, onShow: false })
  // Coming back reads everything, not just what's due.
  usePoll(refresh, false, [], { immediate: false })

  // The read lives here, above the bar and the list, because the bar's own actions will have to know
  // what it answered; the list is handed what it draws. It is held with the bot it was read for, so
  // one bot's jobs can never stand in for another's while the next read is out.
  const [read, setRead] = useState<RoutineRead>()
  const [ownTick, setOwnTick] = useState(0)
  const live = useLive(bot)
  const cronTick = useChanges("cron", bot)
  const timedTick = live ? Math.floor(pollTick / (SAFETY_MS / LIST_MS)) : pollTick

  useEffect(() => {
    const reading = bot
    if (!reading) return
    let cancelled = false
    syncCron(reading)
      .then((cron) => {
        if (cancelled) return
        setRead({
          profileId: reading.id,
          cron,
          syncedAt: Date.now(),
          error: null,
          pluginMissing: false,
        })
      })
      .catch((reason) => {
        if (cancelled) return
        // A refresh that failed leaves the jobs it last read on the page, as it always has.
        setRead((last) => ({
          profileId: reading.id,
          cron: last?.profileId === reading.id ? last.cron : undefined,
          syncedAt: last?.profileId === reading.id ? last.syncedAt : 0,
          error: refusalWords(reason, MISSING_JOBS),
          pluginMissing: reason instanceof PluginMissingError,
        }))
      })
    return () => {
      cancelled = true
    }
  }, [bot, tick, ownTick, timedTick, cronTick])

  const resync = useCallback(() => setOwnTick((n) => n + 1), [])
  const drawn = read?.profileId === bot?.id ? read : undefined

  if (bot === undefined) return null
  // A bot that is gone — deleted here or on another device — lands home rather than on a page it
  // cannot fill.
  if (!bot) return <Navigate to="/" replace />

  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-y-auto">
      {/*
        The app's bar in its pinned form (ADR 0140) — the same row, slots and frosted circles the chat
        and the bot's list draw. Its leading control is the way back at every width — a bot's Side Chat
        List under Bot Chat v1, the app's one Chat list under the new UX. Its title is the screen's own,
        its action is Refresh, and the four
        states it filters by are pinned under the row inside the same sticky box, so a long list is
        filtered without scrolling back up to reach them.
      */}
      <ChatHeader
        pinned
        leading={lead.leading ?? <BackButton label={UNNAMED} onClick={() => up(list)} floating />}
        title="Routines"
        actions={
          <>
            {/* New is offered only where routines can be read: a form that could only fail to save
                is worse than no control at all. */}
            {drawn?.cron && (
              <Button
                variant="outline"
                size="icon-lg"
                className={cn(HEADER_BUTTON, "shrink-0 text-muted-foreground")}
                onClick={() => navigate(botNewRoutinePath(bot.id))}
                aria-label="New routine"
              >
                <PlusIcon />
              </Button>
            )}
            <Button
              variant="outline"
              size="icon-lg"
              className={cn(HEADER_BUTTON, "shrink-0 text-muted-foreground")}
              onClick={refresh}
              aria-label="Refresh"
            >
              <RefreshCwIcon />
            </Button>
          </>
        }
        below={
          <ChipRow label="Routine states">
            {FILTERS.map(({ key, label }) => (
              <Chip key={key} active={filter === key} onClick={() => setFilter(key)}>
                {label}
              </Chip>
            ))}
          </ChipRow>
        }
      />

      <div
        className={cn(PAGE_BODY, "flex flex-col gap-3 pb-[max(2rem,env(safe-area-inset-bottom))]")}
      >
        <RoutineSection profile={bot} read={drawn} filter={filter} onChanged={resync} />
      </div>
    </div>
  )
}

/**
 * `/routines`, from before a bot's routines had an address under the bot: it lands on the active
 * bot's, which is somewhere sensible for an address this device kept.
 */
export function RoutinesHome() {
  const active = useLiveQuery(async () => (await getActiveProfile()) ?? null, [])
  if (active === undefined) return null
  return active ? <Navigate to={botRoutinesPath(active.id)} replace /> : <Navigate to="/" replace />
}

/** The four states the page's pills name, and the page is filtered by. */
const FILTERS: { key: Filter; label: string }[] = [
  { key: "all", label: "All" },
  { key: "healthy", label: "Healthy" },
  { key: "paused", label: "Paused" },
  { key: "failing", label: "Failing" },
]
