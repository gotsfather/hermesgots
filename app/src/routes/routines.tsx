import { useEffect, useRef, useState } from "react"
import { useLiveQuery } from "dexie-react-hooks"
import { Navigate, useLocation, useNavigate } from "react-router"
import { CalendarDaysIcon, ListIcon, PlusIcon, RefreshCwIcon } from "lucide-react"

import { startOfDay } from "@/lib/agenda"
import { labelOf } from "@/lib/bot-name"
import { botNewRoutinePath, openedByVisit } from "@/lib/bot-tabs"
import { connectionKey } from "@/lib/connection"
import { BotChooser } from "@/components/chat/bot-picker"
import { ChatHeader } from "@/components/chat/chat-header"
import { Chip, ChipRow } from "@/components/chip"
import { HeaderMenu, HEADER_ICON_BUTTON } from "@/components/header-menu"
import { GroupHeading } from "@/components/item-list"
import { RoutineAgenda } from "@/components/routine-agenda"
import { RoutineWeekStrip } from "@/components/routine-week-strip"
import { RoutineSection } from "@/components/routine-section"
import { Collapsible, CollapsibleContent } from "@/components/ui/collapsible"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { ROUTINE_FILTERS, emptyRoutines, filterRoutineJobs, type RoutineFilter } from "@/lib/cron"
import { folded, setFold, useRoutineFolds } from "@/lib/routine-folds"
import { setRoutineView, useRoutineView } from "@/lib/routine-view"
import { askAll, askRoutine, useRoutineReads } from "@/lib/routine-reads"
import { getSettings } from "@/lib/db"
import { PAGE_BODY } from "@/lib/layout"
import { usePoll } from "@/lib/poll"
import { plural } from "@/lib/tools"
import { useBotLabels } from "@/lib/use-bot-labels"
import { useBotOptions } from "@/lib/use-bot-options"
import { cn } from "@/lib/utils"

/**
 * `/routines`: every enabled bot's routines on one screen. The app's bar names the screen and leads
 * nowhere (a root screen wears the app's own menu, as Code does); its menu switches the screen
 * between the list of cards it has always drawn and an agenda of the days the routines run on, and
 * the `…` on the trailing edge holds the screen's two actions — New, which asks which bot a new
 * routine belongs to and opens that bot's create form, and Refresh, which asks every bot again. The
 * four pills narrow every bot's jobs at once and stand only over the list; the agenda wears the week
 * strip in their place. Under the bar stands one section per
 * enabled bot, in label order (`byName` over what each bot is called), each a group heading holding
 * the bot's name and the count the active pill leaves — the number alone, since the screen is
 * routines already — and nothing else: the state a routine is in belongs to the card that draws it,
 * not to the bot's name. Under that heading stand the bot's own cards or its read's own sentence. A bot whose jobs the pill keeps none of is
 * not drawn, and where no bot holds a job the pill keeps the screen says the pill's sentence once —
 * above the sections whose bot said why it has none, or alone where there are none. A bot
 * whose host has not answered with its jobs — still loading, refused, plugin-less — wears no count
 * beside its name: nobody has said how many there are, and an empty answer really does say zero.
 *
 * The agenda view (`RoutineAgenda`) lays the same jobs out by day instead of by bot: one continuous
 * list from thirty days back to thirty ahead that opens on today, with a row per routine per day it
 * runs, an empty day standing as its heading alone. The week strip pinned in the bar draws the week
 * of the day at the top of the list and turns as the reader scrolls; a press on one of its days takes
 * the list there. A row that has run opens that run's output — the row it delivered, whether the run
 * succeeded or failed — and the pencil beside it opens the routine's settings; a run still ahead, and
 * a past run this device no longer holds, say so in a toast. A paused routine is left out — it does
 * not run. The chosen view is this device's record (`routine-view.ts`), so a reader who works on the
 * agenda comes back to it; the day it shows is this component's own, like the pills.
 *
 * A heading folds, and the fold is this device's alone (`routine-folds.ts`): the bot's section starts
 * open, a press writes only that record, and the heading keeps its name, count and mark while closed.
 * The sections stand 8px apart, so a screen of folded bots is one compact list of 44px rows; an open
 * section keeps 12px under its last card, so its cards never run into the next bot's heading.
 *
 * A bot's own address lands here rather than on a page of its own (`BotRoutinesRoute`, at
 * `/b/<bot>/routines`): it carries the bot in navigation state, and this screen opens that heading
 * for the visit over the stored fold without writing the record. The visit's claim is spent on the
 * first draw — the entry's state is cleared — so Back or a reload cannot re-open a heading over the
 * reader's stored fold. The first press on it afterwards is the reader's own answer, and is stored
 * like every other press.
 */
export function RoutinesScreen() {
  // Developer's Routines v2 swaps this screen for the design mock, and only while it is on.
  const v2 = useLiveQuery(async () => (await getSettings()).routinesV2 === true, [])
  if (v2 === undefined) return null
  if (v2) return <Navigate to="/routines-v2" replace />
  return <RoutinesList />
}

function RoutinesList() {
  const labels = useBotLabels()
  // The bots this device holds and shows, in label order, and nothing until it has answered — the
  // same read every pick of a bot makes, so this screen cannot order bots differently from one.
  const bots = useBotOptions()
  // Which state the reader asked the screen for. The screen remembers nothing across visits: this is
  // the component's own state, and every bot's section reads it.
  const [filter, setFilter] = useState<RoutineFilter>("all")
  // Which of the screen's two drawings is drawn. It is this device's record rather than this
  // component's: a reader who works on the agenda comes back to the agenda. The pills and the day
  // the agenda shows stay this component's own, and are forgotten with the visit.
  const view = useRoutineView()
  // The day the agenda is showing, which the week strip fills and a press there moves. It is today
  // when the agenda is opened, and this component's state like the rest: nothing is remembered.
  const [agendaDay, setAgendaDay] = useState<Date>(() => startOfDay(new Date()))
  // The screen's scroller: the agenda's days move in it, and its pinned bar sits at the top of it.
  const scroller = useRef<HTMLDivElement>(null)
  // Whether the view menu is open. The radio row the reader picks is the answer, so the pick closes
  // the menu itself rather than leaving it standing over the drawing it just changed.
  const [viewOpen, setViewOpen] = useState(false)
  // Which headings this reader has folded, as this device's own record. Subscribed, so a press
  // re-draws the one screen; no bot's entry means open.
  const folds = useRoutineFolds()
  // The bot an address named, open for this visit alone: read once from the entry's navigation state
  // and cleared by the reader's first press on that heading, which writes the fold as any press does.
  // Nothing is written by arriving here for it, so the reader's stored fold stands when they come
  // back by any other way.
  const location = useLocation()
  const [opened, setOpened] = useState<string | undefined>(() => openedByVisit(location.state))
  // New asks which bot before it goes anywhere: a routine belongs to a bot, and this screen belongs
  // to none of them, so the question is the bar's one action rather than a choice the screen makes.
  const [asking, setAsking] = useState(false)
  const navigate = useNavigate()

  // The visit's claim on one heading is spent as the screen draws it: clearing the entry's state means
  // Back or a reload finds `/routines` with no open, so the stored fold stands again. Nothing is
  // written to the fold record.
  useEffect(() => {
    if (!openedByVisit(location.state)) return
    navigate(location.pathname, { replace: true, state: null })
  }, [location.state, location.pathname, navigate])

  // The read lives in the routines reads door, one answer per bot and connection, each landing on its
  // own — so a bot that is slow, refused or plugin-less never holds another's cards or the screen
  // itself — and the screen subscribes to what it holds rather than keeping a read of its own.
  const { of } = useRoutineReads()

  // One read of every bot on open, and again when the set of them changes; the bar's Refresh is the
  // same asks on demand. The effect names every value it reads, the bots themselves included, and
  // skips the read while the ids are the ones it last read — so a bot renamed (a new labels map, a
  // new ordered array) re-renders the screen and reads no host, and a change of set always reads the
  // array this render was handed rather than the one that carried the old ids. Each bot's key carries
  // its connection too: a bot re-linked to another server is a different read, not a rename.
  const botIds = bots?.map((bot) => `${bot.id}\n${connectionKey(bot)}`).join("|")
  const readFor = useRef<string | undefined>(undefined)
  useEffect(() => {
    if (!bots || botIds === readFor.current) return
    readFor.current = botIds
    void askAll(bots)
  }, [bots, botIds, askAll])

  // Coming back reads everything: the screen has no timer, but a return to the app or the network
  // asks every bot again, the way the per-bot page it replaced did.
  usePoll(
    () => {
      if (bots) void askAll(bots)
    },
    false,
    [],
    { immediate: false, onShow: true, active: bots !== undefined },
  )

  if (!bots) return null

  // Each bot's jobs as the active pill leaves them. The heading's count is this set's length and the
  // section draws the same set, so the two cannot disagree — and a bot the pill empties is not drawn
  // at all. A bot whose read has not answered, whose read failed, whose host has no plugin, or whose
  // host answered with no jobs at all is kept whatever the pill says: those are evidence about the
  // bot, not filter results, and hiding them would hide what the reader needs to see.
  const sections = bots.map((bot) => {
    const read = of(bot.id, connectionKey(bot))
    const jobs = read?.cron?.jobs
    const shown = filterRoutineJobs(jobs ?? [], filter)
    // The heading counts in numbers: the screen is routines already, so "4" beside a bot's name
    // says enough, and a reader who cannot see it hears "4 routines" through the trigger's name.
    const count = read?.cron ? shown.length : null
    return {
      bot,
      read,
      shown,
      count,
      // Evidence wins: a read that failed or a host with no plugin is why no job matches, so its
      // section stands under every pill.
      kept: !read || read.error !== null || read.pluginMissing || !jobs?.length || shown.length > 0,
      // The trigger's spoken name: the visible pieces are separate spans, so they are joined with
      // separators rather than read as one glued word, and the count keeps its noun here because a
      // number alone is spoken as nothing.
      name: [
        labelOf(labels, bot),
        count === null ? undefined : plural(count, "routine", "routines"),
      ]
        .filter(Boolean)
        .join(", "),
    }
  })
  const drawn = sections.filter((one) => one.kept)
  // Whether any bot holds a job the pill keeps. Where none does the pill's sentence is said once,
  // whatever evidence sections still stand under it: a bot with no jobs, a refusal or a missing
  // plugin is why that bot holds none, not a job the pill kept.
  const matched = sections.some((one) => one.shown.length > 0)
  // The screen's one empty sentence waits for every section's read to settle, and then stands only
  // where it adds something the sections do not: under All, an answered empty bot says "No routines
  // yet." in its own section, so the screen says nothing; with no section drawn at all it is the
  // only sentence there is.
  const settled = sections.every((one) => one.read !== undefined)
  const saysEmpty = settled && !matched && (filter !== "all" || drawn.length === 0)

  return (
    <div ref={scroller} className="flex min-h-0 flex-1 flex-col overflow-y-auto">
      {/*
        The app's bar in its pinned form (ADR 0140), with no leading control: this is the app's own
        screen and wears its menu, as Code's does. Its actions are New — which asks which bot before
        it opens one — and Refresh, which reads every bot again, and the four states it filters by
        are pinned under the row inside the same sticky box.
      */}
      <ChatHeader
        pinned
        heading
        title="Routines"
        actions={
          <>
            {/* The bar's first control: which of the screen's two drawings is drawn. Its trigger is
                the drawing that is on, swapped with the app's own icon-swap transition rather than a
                second label beside the title. */}
            <DropdownMenu open={viewOpen} onOpenChange={setViewOpen}>
              <DropdownMenuTrigger
                render={
                  <button
                    type="button"
                    className={HEADER_ICON_BUTTON}
                    aria-label={view === "list" ? "View: list" : "View: agenda"}
                  />
                }
              >
                <span aria-hidden className="t-icon-swap" data-state={view === "list" ? "a" : "b"}>
                  <ListIcon className="t-icon" data-icon="a" />
                  <CalendarDaysIcon className="t-icon" data-icon="b" />
                </span>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="min-w-44">
                <DropdownMenuRadioGroup
                  value={view}
                  onValueChange={(value) => {
                    const next = value === "agenda" ? "agenda" : "list"
                    setRoutineView(next)
                    // The agenda opens on today whatever day the last visit stopped on.
                    if (next === "agenda") setAgendaDay(startOfDay(new Date()))
                    // A radio row in a menu of views is the answer itself: the menu closes behind it
                    // rather than asking the reader to dismiss a question they have answered.
                    setViewOpen(false)
                  }}
                >
                  <DropdownMenuRadioItem value="list">
                    <ListIcon />
                    List
                  </DropdownMenuRadioItem>
                  <DropdownMenuRadioItem value="agenda">
                    <CalendarDaysIcon />
                    Agenda
                  </DropdownMenuRadioItem>
                </DropdownMenuRadioGroup>
              </DropdownMenuContent>
            </DropdownMenu>
            {/* The screen's own actions, behind the three-dot every bar keeps on its trailing edge.
                New is offered only where there is a bot to ask about: with none, there is no question
                to ask and the screen already says there is nothing. */}
            <HeaderMenu label="Routine actions">
              {bots.length > 0 && (
                <DropdownMenuItem onClick={() => setAsking(true)}>
                  <PlusIcon />
                  New routine
                </DropdownMenuItem>
              )}
              <DropdownMenuItem onClick={() => void askAll(bots)}>
                <RefreshCwIcon />
                Refresh
              </DropdownMenuItem>
            </HeaderMenu>
          </>
        }
        below={
          <div className="flex flex-col gap-3">
            {/* The state pills narrow the list's sections, so they stand only over it. The agenda is
                a calendar of the days, and its own control is the week under them. */}
            {view === "list" && (
              <ChipRow label="Routine states">
                {ROUTINE_FILTERS.map(({ key, label }) => (
                  <Chip key={key} active={filter === key} onClick={() => setFilter(key)}>
                    {label}
                  </Chip>
                ))}
              </ChipRow>
            )}
            {view === "agenda" && <RoutineWeekStrip day={agendaDay} onPick={setAgendaDay} />}
          </div>
        }
      />

      <div
        className={cn(
          PAGE_BODY,
          "flex flex-col gap-2 pt-2 pb-[max(2rem,env(safe-area-inset-bottom))]",
        )}
      >
        {view === "agenda" ? (
          // The same jobs, laid out by day: each bot's kept set handed over with the name the screen
          // calls it, so a row can say whose routine it is without the section headings.
          <RoutineAgenda
            bots={drawn.map(({ bot, read, shown }) => ({
              profile: bot,
              label: labelOf(labels, bot),
              jobs: shown,
              runs: read?.cron?.runs ?? {},
              // A host with no Gots plugin has no screen that can write a routine, so its runs are
              // drawn without the pencil rather than with one that could only fail.
              editable: !read?.pluginMissing,
            }))}
            day={agendaDay}
            onShowDay={setAgendaDay}
            scroller={scroller}
          />
        ) : (
          <>
            {saysEmpty && (
              // No bot holds a job the pill keeps: the screen says the pill's own sentence once, above
              // the sections that say why their bot has none, or alone where no section stands. It is
              // announced as it appears, since it can land long after the screen opened.
              <p
                role="status"
                aria-live="polite"
                className="px-1 py-2 text-sm text-muted-foreground"
              >
                {emptyRoutines(filter)}
              </p>
            )}
            {drawn.map(({ bot, read, shown, count, name }) => {
              const label = labelOf(labels, bot)
              // An address's bot is open for this visit whatever the record says; every other heading
              // is the record's, and so is this one after the reader's press. An open section keeps
              // 12px under its last card, so its cards never run into the next bot's heading.
              const unfolded = bot.id === opened || !folded(folds, bot.id)
              return (
                <Collapsible
                  key={bot.id}
                  open={unfolded}
                  onOpenChange={(open) => {
                    // The press is the reader's own answer, so the visit's claim on this heading ends
                    // here, and the answer is written as any other press is.
                    setOpened((named) => (named === bot.id ? undefined : named))
                    setFold(bot.id, !open)
                  }}
                  render={
                    <section
                      className={cn("flex flex-col gap-1", unfolded && "pb-3")}
                      aria-label={label}
                    />
                  }
                >
                  <GroupHeading
                    label={label}
                    name={name}
                    // Only a host that answered with its jobs has said how many there are: a bot still
                    // loading, refused or plugin-less keeps its heading and its own sentence, no count.
                    count={count}
                    fold
                  />
                  <CollapsibleContent>
                    <RoutineSection
                      profile={bot}
                      read={read}
                      jobs={shown}
                      onChanged={() => void askRoutine(bot)}
                    />
                  </CollapsibleContent>
                </Collapsible>
              )
            })}
          </>
        )}
      </div>

      {/* The question the bar's New opens, over this device's enabled bots; a pick goes to that
          bot's create address, which is the form that exists today, with nothing in it. */}
      <BotChooser
        open={asking}
        onOpenChange={(open) => {
          if (!open) setAsking(false)
        }}
        title="New routine"
        onPick={(bot) => {
          setAsking(false)
          navigate(botNewRoutinePath(bot.id))
        }}
      />
    </div>
  )
}
