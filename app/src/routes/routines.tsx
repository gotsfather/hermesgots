import { useCallback, useEffect, useMemo, useState } from "react"
import { useLiveQuery } from "dexie-react-hooks"
import { Navigate, useNavigate, useParams } from "react-router"
import { PlusIcon, RefreshCwIcon } from "lucide-react"

import { botNewRoutinePath, botRoutinesPath } from "@/lib/bot-tabs"
import { LIST_MS, SAFETY_MS } from "@/lib/freshness"
import { botsByLabel, labelOf } from "@/lib/bot-name"
import { BackButton } from "@/components/back-button"
import { ChatHeader } from "@/components/chat/chat-header"
import { Chip, ChipRow } from "@/components/chip"
import { ItemGroup } from "@/components/item-list"
import { RoutineSection } from "@/components/routine-section"
import { Button } from "@/components/ui/button"
import {
  ROUTINE_FILTERS,
  emptyRoutines,
  filterRoutineJobs,
  routineMark,
  type RoutineFilter,
} from "@/lib/cron"
import { folded, setFold, useRoutineFolds } from "@/lib/routine-folds"
import { useRoutineReads } from "@/lib/routine-reads"
import { db, getActiveProfile, listEnabledProfiles } from "@/lib/db"
import { UNNAMED, useChatLead } from "@/lib/chat-lead"
import { listPathOf, useChatLayout } from "@/lib/chat-layout"
import { useChanges, useLive } from "@/lib/live"
import { useNav } from "@/lib/nav"
import { usePoll } from "@/lib/poll"
import { HEADER_BUTTON, PAGE_BODY } from "@/lib/layout"
import { plural } from "@/lib/tools"
import { useBotLabels } from "@/lib/use-bot-labels"
import { cn } from "@/lib/utils"

/**
 * `/routines`: every enabled bot's routines on one screen. The app's bar names the screen and leads
 * nowhere (a root screen wears the app's own menu, as Code does), its one Refresh asks every bot
 * again, and the four pills narrow every bot's jobs at once. Under them stands one section per
 * enabled bot, in label order (`byName` over what each bot is called), each a group heading holding
 * the bot's name and the count the active pill leaves — the app's own words for it, "1 routine",
 * "2 routines" — a mark naming the bot's whole set (Failing over any, else Paused), and, under that
 * heading, the bot's own cards or its read's own sentence. A bot whose jobs the pill keeps none of is
 * not drawn, and where it leaves every bot empty the screen says the pill's sentence once. A bot
 * whose host has not answered with its jobs — still loading, refused, plugin-less — wears no count
 * beside its name: nobody has said how many there are, and an empty answer really does say zero.
 *
 * A heading folds, and the fold is this device's alone (`routine-folds.ts`): the bot's section starts
 * open, a press writes only that record, and the heading keeps its name, count and mark while closed.
 */
export function RoutinesScreen() {
  const labels = useBotLabels()
  // The bots this device holds and shows. Read live, so a bot turned off here leaves the screen and
  // one turned on joins it, as it does in every other list of bots.
  const bots = useLiveQuery(listEnabledProfiles, [])
  // The app's order for bots: `byName` over what each is called, and the id where two are called the
  // same, so the screen keeps one order between two draws.
  const ordered = useMemo(() => botsByLabel(bots ?? [], labels), [bots, labels])
  // Which state the reader asked the screen for. The screen remembers nothing across visits: this is
  // the component's own state, and every bot's section reads it.
  const [filter, setFilter] = useState<RoutineFilter>("all")
  // Which headings this reader has folded, as this device's own record. Subscribed, so a press
  // re-draws the one screen; no bot's entry means open.
  const folds = useRoutineFolds()

  // The read lives in the routines reads door, one answer per bot, each landing on its own — so a
  // bot that is slow, refused or plugin-less never holds another's cards or the screen itself.
  const { ask, askAll, of } = useRoutineReads()

  // One read of every bot on open, and again when the set of them changes; the bar's Refresh is the
  // same asks on demand.
  useEffect(() => {
    if (bots) askAll(bots)
  }, [bots, askAll])

  if (!bots) return null

  // Each bot's jobs as the active pill leaves them. The heading's count is this set's length and the
  // section draws the same set, so the two cannot disagree — and a bot the pill empties is not drawn
  // at all. A bot whose read has not answered, whose read failed, whose host has no plugin, or whose
  // host answered with no jobs at all is kept whatever the pill says: those are evidence about the
  // bot, not filter results, and hiding them would hide what the reader needs to see.
  const sections = ordered.map((bot) => {
    const read = of(bot.id)
    const jobs = read?.cron?.jobs
    const shown = filterRoutineJobs(jobs ?? [], filter)
    return {
      bot,
      read,
      shown,
      kept: !jobs?.length || shown.length > 0,
      // The heading's mark names the bot's whole set, never the pill's: under Healthy a bot whose
      // third routine is paused still says Paused.
      mark: routineMark(jobs ?? []),
    }
  })
  const drawn = sections.filter((one) => one.kept)

  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-y-auto">
      {/*
        The app's bar in its pinned form (ADR 0140), with no leading control: this is the app's own
        screen and wears its menu, as Code's does. Its one action is Refresh, which reads every bot
        again, and the four states it filters by are pinned under the row inside the same sticky box.
      */}
      <ChatHeader
        pinned
        heading
        title="Routines"
        actions={
          <Button
            variant="outline"
            size="icon-lg"
            className={cn(HEADER_BUTTON, "shrink-0 text-muted-foreground")}
            onClick={() => askAll(bots)}
            aria-label="Refresh"
          >
            <RefreshCwIcon />
          </Button>
        }
        below={
          <ChipRow label="Routine states">
            {ROUTINE_FILTERS.map(({ key, label }) => (
              <Chip key={key} active={filter === key} onClick={() => setFilter(key)}>
                {label}
              </Chip>
            ))}
          </ChipRow>
        }
      />

      <div
        className={cn(
          PAGE_BODY,
          "flex flex-col gap-6 pt-2 pb-[max(2rem,env(safe-area-inset-bottom))]",
        )}
      >
        {drawn.length === 0 ? (
          // Every bot was emptied by the pill: the screen says the pill's own sentence, once, in
          // place of a queue of bodies each saying the same thing.
          <p className="px-1 py-2 text-sm text-muted-foreground">{emptyRoutines(filter)}</p>
        ) : (
          drawn.map(({ bot, read, shown, mark }) => (
            <ItemGroup
              key={bot.id}
              group={{ label: labelOf(labels, bot), items: shown, folded: false }}
              // Only a host that answered with its jobs has said how many there are: a bot still
              // loading, refused or plugin-less keeps its heading and its own sentence, no count.
              count={read?.cron ? plural(shown.length, "routine", "routines") : null}
              mark={
                mark && (
                  <span
                    className={cn(
                      "font-medium",
                      mark === "Failing" ? "text-destructive" : "text-muted-foreground",
                    )}
                  >
                    {mark}
                  </span>
                )
              }
              fold={{
                open: !folded(folds, bot.id),
                onOpenChange: (open) => setFold(bot.id, !open),
              }}
            >
              <li>
                <RoutineSection
                  profile={bot}
                  read={read}
                  filter={filter}
                  onChanged={() => ask(bot)}
                />
              </li>
            </ItemGroup>
          ))
        )}
      </div>
    </div>
  )
}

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
  const [filter, setFilter] = useState<RoutineFilter>("all")
  const refresh = useCallback(() => setTick((n) => n + 1), [])

  usePoll(() => setPollTick((n) => n + 1), LIST_MS, [], { immediate: false, onShow: false })
  // Coming back reads everything, not just what's due.
  usePoll(refresh, false, [], { immediate: false })

  // The read lives in the routines reads door, above the bar and the list, because the bar's own
  // actions will have to know what it answered; the list is handed what the door holds. Each answer
  // is filed with the bot it was read for, so one bot's jobs can never stand in for another's while
  // the next read is out.
  const { ask, of } = useRoutineReads()
  const [ownTick, setOwnTick] = useState(0)
  const live = useLive(bot)
  const cronTick = useChanges("cron", bot)
  const timedTick = live ? Math.floor(pollTick / (SAFETY_MS / LIST_MS)) : pollTick

  useEffect(() => {
    if (bot) ask(bot)
  }, [bot, tick, ownTick, timedTick, cronTick, ask])

  const resync = useCallback(() => setOwnTick((n) => n + 1), [])
  const drawn = bot ? of(bot.id) : undefined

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
            {ROUTINE_FILTERS.map(({ key, label }) => (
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
 * `/routines` from before the one screen: it steps onto the active bot's routines. The address is
 * `RoutinesScreen` now — the app's one list of every bot's routines — so nothing routes this; it
 * stands for the move the address used to make.
 */
export function RoutinesHome() {
  const active = useLiveQuery(async () => (await getActiveProfile()) ?? null, [])
  if (active === undefined) return null
  return active ? <Navigate to={botRoutinesPath(active.id)} replace /> : <Navigate to="/" replace />
}
