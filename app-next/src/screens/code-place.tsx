/**
 * Code, with a real bot: its coding sessions sorted into what needs you, what's working, what's
 * ready to merge and what's resting, and the box that starts a new one in a project. A session is
 * one of the bot's threads in a project, so opening one opens that thread, where the work sits
 * beside it. What the host can't do stays hidden: Merge waits on the host offering it, and a
 * session's whole diff against main needs plugin work.
 *
 * The bands are `lib/session-work.ts`'s, the session routes `lib/session-host.ts`'s.
 */
import { useLiveQuery } from "dexie-react-hooks"
import {
  ChevronDownIcon,
  CircleAlertIcon,
  CodeXmlIcon,
  MapIcon,
  MenuIcon,
  MessageCircleQuestionIcon,
  SearchIcon,
  ShieldAlertIcon,
  XCircleIcon,
  type LucideIcon,
} from "lucide-react"
import { useEffect, useMemo, useState, type ReactNode } from "react"

import type { Bot } from "@/components/bots"
import { NeedView, SessionRow, WorkingView, type Act } from "@/components/code-parts"
import { FloatButton } from "@/components/float-button"
import { AskBox, HomeTitle, PillButton, SectionHead } from "@/components/page-frame"
import { useDevice } from "@/components/responsive"
import { EmptyState, FilterChips, GREEN_FILL, LeadLine, type Tone } from "@/components/work-marks"
import { readTodos, type Connection } from "@/chat-next/api"
import { progressOf } from "@/chat-next/todos"
import { db, type Profile } from "@/lib/db"
import { NO_RUNS, refreshRuns, useLiveRuns } from "@/lib/live-runs"
import { openLink } from "@/lib/open-link"
import { usePluginInfo, type HostConnection } from "@/lib/plugin-info"
import { dayWords, projectOrder, prsIn } from "@/lib/project-board"
import { PROJECT_FEATURES as F, mergeSessionPr } from "@/lib/projects-host"
import { answerWait, branchOf } from "@/lib/session-host"
import {
  codeBoardOf,
  codeLead,
  hiddenCount,
  needWords,
  type CodeCard,
  type CodeSession,
} from "@/lib/session-work"
import { tell } from "@/lib/tell"
import { isThread, titleOf } from "@/lib/threads"
import { cn } from "@/lib/utils"
import { useProjectList, useSessionPrs } from "@/screens/host-reads"
import { useMinute } from "@/lib/use-minute"

const NO_PROFILES: Profile[] = []
/** How often a working session's to-do list is read again for its card. */
const TODOS_MS = 20_000

export interface CodePlaceOptions {
  onScreen: boolean
  /** Opens one of the bot's chats: a session. */
  onThread: (chatId: string) => void
  /** Starts a session in a project with its first message. */
  onStart: (projectId: string, words: string) => void
  /** Opens Projects, where a project is made. */
  onProjects: () => void
  onMenu: () => void
  onSearch: () => void
}

const NEED_ICON: Record<string, LucideIcon> = {
  approval: ShieldAlertIcon,
  plan: MapIcon,
  question: MessageCircleQuestionIcon,
  stalled: CircleAlertIcon,
  failed: XCircleIcon,
}

export function useCodePlace(bot: Bot, options: CodePlaceOptions) {
  const { onScreen, onThread, onStart, onProjects, onMenu, onSearch } = options
  const phone = useDevice() === "phone"
  const profile = useLiveQuery(() => db.profiles.get(bot.id), [bot.id])
  const baseUrl = onScreen ? profile?.baseUrl : undefined
  const apiKey = onScreen ? profile?.apiKey : undefined
  const host = useMemo<HostConnection | undefined>(
    () => (baseUrl !== undefined && apiKey !== undefined ? { baseUrl, apiKey } : undefined),
    [baseUrl, apiKey],
  )
  const info = usePluginInfo(host)
  const has = (feature: string) => Boolean(info?.features.includes(feature))

  const list = useProjectList(host, has(F.list), `code:${bot.id}`)
  const chats = useLiveQuery(
    () => db.conversations.where("profileId").equals(bot.id).toArray(),
    [bot.id],
  )
  const sessions = useMemo(
    () =>
      (chats ?? []).filter((c) => isThread(c) && typeof c.projectId === "string" && !c.archived),
    [chats],
  )
  const watched = useMemo(
    () => (profile && onScreen ? [profile] : NO_PROFILES),
    [profile, onScreen],
  )
  const runs = useLiveRuns(watched).get(bot.id) ?? NO_RUNS
  const now = useMinute()
  const prRead = useSessionPrs(host, has(F.prs), sessions, now)
  const working = sessions.map((c) => c.hermesSessionId).filter((id) => runs.running.has(id))
  const todos = useWorkingTodos(host, working)

  const [chip, setChip] = useState("all")
  const [all, setAll] = useState(false)
  const [pick, setPick] = useState(0)
  const [text, setText] = useState("")
  const [busy, setBusy] = useState<string>()

  const projects = list.projects
  const named = new Map((projects ?? []).map((p) => [p.id, p.name]))
  const startable = (projects ?? [])
    .filter((p) => !p.archived && p.status === "ready")
    .sort(projectOrder)

  const codeSessions: CodeSession[] = sessions.map((c) => {
    const id = c.hermesSessionId
    const helpers = runs.subagents[id] ?? 0
    const todo = todos[id]
    const progress = todo && progressOf(todo)
    return {
      id: c.id,
      session: id,
      title: titleOf(c),
      project: named.get(c.projectId as string) ?? "A project",
      branch: branchOf(c),
      at: c.updatedAt,
      resolvedAt: typeof c.resolvedAt === "number" ? c.resolvedAt : undefined,
      wait: runs.waiting[id],
      running: runs.running.has(id) || helpers > 0,
      helpers,
      prs: prRead.held[id] ?? prsIn(c.prs),
      steps: progress?.total
        ? {
            ...progress,
            now: todo?.items.find((item) => item.status === "in_progress")?.content,
          }
        : undefined,
    }
  })
  const chips = [...new Set(sessions.map((c) => c.projectId as string))]
    .filter((id) => named.has(id))
    .map((id) => ({ key: id, name: named.get(id)! }))
  const chosen = chip === "all" || chips.some((c) => c.key === chip) ? chip : "all"
  const visible = codeSessions.filter(
    (s) => chosen === "all" || sessions.find((c) => c.id === s.id)?.projectId === chosen,
  )
  const board = codeBoardOf(visible, now, (at) => dayWords(at, now), { all })
  const lead = codeLead(board)

  const connection: Connection | undefined = host && { server: host.baseUrl, key: host.apiKey }
  /** Answers a waiting command from its card; the session's page asks where it can't. */
  const allow = async (card: CodeCard, choice: "once" | "deny") => {
    if (!connection || busy) return
    setBusy(card.id)
    try {
      const took = await answerWait(connection, card.session, choice)
      if (!took) {
        tell("That changed. Open it to answer.")
        return
      }
      tell(choice === "deny" ? `Denied. ${bot.name} looks for another way.` : "Allowed once")
      if (profile) refreshRuns(profile)
    } catch (error) {
      tell(error instanceof Error && error.message ? error.message : `Couldn’t reach ${bot.host}`)
    } finally {
      setBusy(undefined)
    }
  }
  const merge = async (card: CodeCard) => {
    if (!host || busy || !card.pr) return
    setBusy(card.id)
    try {
      await mergeSessionPr(host, card.session)
      tell(`Merged #${card.pr.number}`)
      prRead.reread()
    } catch (error) {
      tell(error instanceof Error && error.message ? error.message : `Couldn’t reach ${bot.host}`)
    } finally {
      setBusy(undefined)
    }
  }
  const github = (card: CodeCard): Act[] =>
    card.pr?.url
      ? [
          {
            t: "GitHub",
            label: `Open #${card.pr.number} on GitHub`,
            go: () => openLink(card.pr!.url!),
          },
        ]
      : []
  const open = (card: CodeCard): Act => ({
    t: "Open",
    label: `Open ${card.title}`,
    go: () => onThread(card.id),
  })

  const needActs = (card: CodeCard): Act[] => {
    const wait = card.wait
    if (!wait) return [{ ...open(card), dark: true }, ...github(card)]
    if (wait.kind === "approval")
      return [
        { t: "Allow once", dark: true, go: () => void allow(card, "once") },
        { t: "Deny", go: () => void allow(card, "deny") },
        open(card),
      ]
    if (wait.kind === "plan")
      return [{ t: "Read the plan", dark: true, go: () => onThread(card.id) }]
    if (wait.kind === "question")
      return [
        { t: "Answer", dark: true, label: `Answer ${card.title}`, go: () => onThread(card.id) },
      ]
    return [{ ...open(card), dark: true }]
  }

  const cols = phone ? "grid-cols-1" : "grid-cols-1 md:grid-cols-2 xl:grid-cols-3"
  const empty = sessions.length === 0
  const noPlugin = Boolean(info) && !has(F.list)
  const noProjects = projects !== undefined && startable.length === 0

  const top = phone && (
    <div className="flex items-center justify-between">
      <FloatButton aria-label="Menu" onClick={onMenu}>
        <MenuIcon />
      </FloatButton>
      <FloatButton aria-label="Search" onClick={onSearch}>
        <SearchIcon />
      </FloatButton>
    </div>
  )

  const body = (
    <div
      className={cn(
        "flex flex-col gap-6",
        phone ? "pb-6" : "mx-auto w-full max-w-[1120px] px-7 pt-7 pb-8",
      )}
    >
      {top}
      <HomeTitle title="Code">
        {noPlugin ? (
          <p className="text-[15px] text-muted-foreground">
            The Gots plugin on {bot.host} has no projects yet. Update it to use Code.
          </p>
        ) : list.failed && !projects ? (
          <p className="text-[15px] text-muted-foreground">Couldn’t reach {bot.host}</p>
        ) : (
          <LeadLine
            parts={
              empty
                ? [{ t: "No sessions yet" }]
                : [
                    {
                      t: `${lead.needs} ${lead.needs === 1 ? "needs" : "need"} you`,
                      tone: lead.needs ? "info" : undefined,
                    },
                    { t: ", " },
                    { t: `${lead.working} working`, tone: "green" },
                    { t: ` and ${board.ready.length} ready to merge` },
                  ]
            }
          />
        )}
      </HomeTitle>
      {list.failed && !projects && (
        <div>
          <PillButton size={44} onClick={list.reread}>
            Try again
          </PillButton>
        </div>
      )}
      {!empty && chips.length > 1 && (
        <FilterChips
          label="Which project"
          value={chosen}
          onChange={setChip}
          items={[{ key: "all", name: "All" }, ...chips]}
        />
      )}
      {noPlugin ? null : empty ? (
        projects &&
        (noProjects ? (
          <EmptyState
            icon={<CodeXmlIcon />}
            className="pt-16"
            action={
              <PillButton dark size={48} className="px-6 text-base" onClick={onProjects}>
                Open Projects
              </PillButton>
            }
          >
            {bot.name} codes in a project. Make one in Projects first.
          </EmptyState>
        ) : (
          <EmptyState icon={<CodeXmlIcon />} className="pt-16">
            Nothing is being built. Ask {bot.name} for a change below, and it works on its own
            branch in your project.
          </EmptyState>
        ))
      ) : (
        <>
          <Band name="Needs you" dot="bg-info" tone="info" count={board.needs.length}>
            <div className={cn("grid gap-3", cols)}>
              {board.needs.map((card) => {
                const kind = card.wait?.kind ?? "failed"
                return (
                  <NeedView
                    key={card.id}
                    why={needWords(card)}
                    icon={NEED_ICON[kind]}
                    title={card.title}
                    where={card.where}
                    box={card.wait?.kind === "approval" ? card.wait.command : undefined}
                    mono
                    acts={needActs(card)}
                    onOpen={() => onThread(card.id)}
                  />
                )
              })}
            </div>
          </Band>
          <Band name="Working" dot={GREEN_FILL} tone="green" count={board.working.length}>
            <div className={cn("grid gap-3", cols)}>
              {board.working.map((card) => (
                <WorkingView
                  key={card.id}
                  title={card.title}
                  where={card.where}
                  step={card.steps?.now ?? "Working"}
                  steps={card.steps}
                  helpers={card.helpers}
                  onOpen={() => onThread(card.id)}
                />
              ))}
            </div>
          </Band>
          <Band name="Ready to merge" dot={GREEN_FILL} tone="green" count={board.ready.length}>
            <div className="flex flex-col divide-y divide-border">
              {board.ready.map((card) => (
                <SessionRow
                  key={card.id}
                  ready
                  title={card.title}
                  sub={`${card.sub} · ${card.project}`}
                  onOpen={() => onThread(card.id)}
                  acts={[
                    ...(has(F.merge)
                      ? [{ t: "Merge", dark: true, go: () => void merge(card) }]
                      : []),
                    ...github(card),
                  ]}
                />
              ))}
            </div>
          </Band>
          <Band name="Resting" dot="bg-muted-foreground/60" count={board.resting.length}>
            <div className="flex flex-col divide-y divide-border">
              {board.resting.map((card) => (
                <SessionRow
                  key={card.id}
                  title={card.title}
                  sub={`${card.sub} · ${card.project}`}
                  onOpen={() => onThread(card.id)}
                />
              ))}
            </div>
          </Band>
          {all && (
            <Band name="Resolved" dot="bg-muted-foreground/60" count={board.resolved.length}>
              <div className="flex flex-col divide-y divide-border">
                {board.resolved.map((card) => (
                  <SessionRow
                    key={card.id}
                    title={card.title}
                    sub={`${card.sub} · ${card.project}`}
                    onOpen={() => onThread(card.id)}
                  />
                ))}
              </div>
            </Band>
          )}
          {(all || board.resolved.length > 0 || hiddenCount(visible, board) > 0) && (
            <button
              type="button"
              aria-expanded={all}
              onClick={() => setAll(!all)}
              className="h-11 self-start rounded-full px-3 text-sm font-medium whitespace-nowrap text-muted-foreground hover:bg-accent"
            >
              {all
                ? "Show less"
                : board.resolved.length
                  ? `${board.resolved.length} resolved this week`
                  : "Show older"}
            </button>
          )}
        </>
      )}
    </div>
  )

  const project = startable.length ? startable[pick % startable.length] : undefined
  const canStart = Boolean(project) && has("sessions")
  const dock =
    canStart && project ? (
      <AskBox
        className={phone ? "px-4 pt-0 pb-0" : "p-0"}
        label={
          phone ? "What should it build?" : `What should ${bot.name} build in ${project.name}?`
        }
        value={text}
        onChange={setText}
        before={
          startable.length > 1 ? (
            <button
              type="button"
              aria-label={`Change project: ${project.name}`}
              onClick={() => setPick(pick + 1)}
              className="inline-flex h-11 max-w-[45%] shrink-0 items-center gap-1 rounded-full bg-background px-3 text-sm font-medium whitespace-nowrap ring-1 ring-border"
            >
              <span className="truncate">{project.name}</span>
              <ChevronDownIcon aria-hidden className="size-4 shrink-0 text-muted-foreground" />
            </button>
          ) : (
            <span className="inline-flex h-11 max-w-[45%] shrink-0 items-center rounded-full bg-background px-3 text-sm font-medium whitespace-nowrap ring-1 ring-border">
              <span className="truncate">{project.name}</span>
            </span>
          )
        }
        onSend={() => {
          const words = text.trim()
          if (!words) return
          setText("")
          setChip("all")
          onStart(project.id, words)
        }}
      />
    ) : undefined

  return { body, dock, wide: "scroll" as const, needs: board.needs.length }
}

/** One lane of the board. A lane with nothing in it is left out: the lead line already counts it. */
function Band({
  name,
  dot,
  tone,
  count,
  children,
}: {
  name: string
  dot: string
  tone?: Tone
  count: number
  children: ReactNode
}) {
  if (!count) return null
  return (
    <section aria-label={name} className="flex flex-col gap-3">
      <SectionHead name={name} dot={dot} tone={tone} count={count} />
      {children}
    </section>
  )
}

/** The to-do lists of the sessions running now, for their cards' rings, read now and then. */
function useWorkingTodos(host: HostConnection | undefined, sessions: string[]) {
  const asked = [...sessions].sort().join("\n")
  const [held, setHeld] = useState<Record<string, Awaited<ReturnType<typeof readTodos>>>>({})
  useEffect(() => {
    if (!host || !asked) return
    const connection = { server: host.baseUrl, key: host.apiKey }
    const controller = new AbortController()
    const scanned = new Set<string>()
    const listOf = async (id: string) => {
      const newest = await readTodos(connection, id, controller.signal)
      if (newest) {
        scanned.add(id)
        return [id, newest] as const
      }
      if (scanned.has(id)) return [id, undefined] as const
      const older = await readTodos(connection, id, controller.signal, { allPages: true })
      scanned.add(id)
      return [id, older] as const
    }
    const read = () =>
      Promise.all(asked.split("\n").map(listOf)).then((pairs) => {
        if (controller.signal.aborted) return
        setHeld((was) => {
          const next = { ...was }
          for (const [id, list] of pairs) if (list !== undefined) next[id] = list
          return next
        })
      })
    void read()
    const timer = setInterval(() => void read(), TODOS_MS)
    return () => {
      controller.abort()
      clearInterval(timer)
    }
  }, [host, asked])
  return held as Record<string, NonNullable<Awaited<ReturnType<typeof readTodos>>> | undefined>
}
