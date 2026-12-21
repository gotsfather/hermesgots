/**
 * A coding session, as its thread shows it: the header names its project and branch, and its ring
 * carries the session's progress; its menu holds Finish; the work beside the thread on a wide screen,
 * behind the header pill on a phone (its steps, the files its edits changed, its sub-agents, its pull
 * request and what it made); its mode on the box; and a plan waiting for a go in the box's place. A session is any of the bot's threads in a project, so this adds to the thread
 * rather than replacing it.
 */
import { useLiveQuery } from "dexie-react-hooks"
import { useEffect, useMemo, useState, type ReactNode } from "react"
import {
  ArrowLeftIcon,
  CheckIcon,
  MapIcon,
  Trash2Icon,
} from "lucide-react"

import type { Bot } from "@/components/bots"
import { SlotCard, WorkAside, WorkList } from "@/components/code-parts"
import { PageSheet } from "@/components/page-frame"
import { Presence } from "@/components/presence"
import { useDevice } from "@/components/responsive"
import { ReadOnlyCard } from "@/components/threads-screen"
import type { ThreadProgress } from "@/components/thread-bar"
import { GREEN_SOFT, GREEN_TEXT } from "@/components/work-marks"
import { ChangeSheet } from "@/components/change-sheet"
import type { ChatPlace } from "@/screens/chat-place"
import { db } from "@/lib/db"
import { usePluginInfo, type HostConnection } from "@/lib/plugin-info"
import { prsIn } from "@/lib/project-board"
import { PROJECT_FEATURES as F } from "@/lib/projects-host"
import {
  branchOf,
  keepWorkspace,
  modeOfChat,
  readSessionLibrary,
  readWorkspace,
  setWorkspaceMode,
  startClose,
  closeNow,
  followClose,
} from "@/lib/session-host"
import {
  MODE_WORDS,
  SUBAGENT_WORDS,
  changesOf,
  planApprovalMessage,
  prLine,
  sessionPr,
  sessionProgress,
  subagentState,
  type ModeControl,
  type SessionClose,
  type SessionMode,
  type WorkListHelper,
} from "@/lib/session-work"
import { tell } from "@/lib/tell"
import { archiveThreads, resolveThreads } from "@/lib/thread-marks"
import { titleOf } from "@/lib/threads"
import { cn } from "@/lib/utils"
import { oneLine } from "@/lib/words"
import { useHostRead, useProjectList, useSessionPrs } from "@/screens/host-reads"
import { useMinute } from "@/lib/use-minute"
import { SubAgentChat, SubAgentPane } from "./sub-agent-sheet"
import { usePreviewer } from "@/screens/use-previewer"

export interface CodeSessionOptions {
  /** The session's chat, once it has one. */
  chatId?: string
  onScreen: boolean
  onBack: () => void
}

export interface CodeSessionPlace {
  /** Whether this thread is a coding session at all: one in a project. */
  on: boolean
  /** What its header says, and Finish for its menu while the session is open. */
  header: { title: string; line: string; finish?: () => void } | null
  /** The header pill's ring, line and dot; null when resolved or with nothing to show. */
  progress: ThreadProgress | null
  /** The work beside the thread on a tablet or desktop. */
  aside: ReactNode
  /** The session's mode, for + badge and + menu switch; absent once resolved. */
  mode?: ModeControl
  slot: ReactNode
  over: ReactNode
  /** Opens a sub-agent's chat in the work panel; false when this screen has no panel to show it in. */
  openAgent?: (session: string) => boolean
}

export function useCodeSession(
  bot: Bot,
  chat: ChatPlace,
  { chatId, onScreen, onBack }: CodeSessionOptions,
): CodeSessionPlace {
  const device = useDevice()
  const phone = device === "phone"
  const profile = useLiveQuery(() => db.profiles.get(bot.id), [bot.id])
  const row = useLiveQuery(() => (chatId ? db.conversations.get(chatId) : undefined), [chatId])
  const on = Boolean(onScreen && row && typeof row.projectId === "string")
  const baseUrl = on ? profile?.baseUrl : undefined
  const apiKey = on ? profile?.apiKey : undefined
  const host = useMemo<HostConnection | undefined>(
    () => (baseUrl !== undefined && apiKey !== undefined ? { baseUrl, apiKey } : undefined),
    [baseUrl, apiKey],
  )
  const info = usePluginInfo(host)
  const has = (feature: string) => Boolean(info?.features.includes(feature))
  const now = useMinute()
  const list = useProjectList(host, on && has(F.list), `session:${bot.id}`)
  const rows = useMemo(() => (on && row ? [row] : []), [on, row])
  const prRead = useSessionPrs(host, has(F.prs), rows, now)
  const snap = chat.snap
  const turns = snap?.turns.length ?? 0
  const library = useHostRead(
    host,
    on && has(F.library),
    (h, signal) => readSessionLibrary(h, row!.hermesSessionId, signal),
    `made:${row?.hermesSessionId}:${turns}`,
    { kind: "session-library", item: row?.hermesSessionId ?? "" },
  )
  const preview = usePreviewer({
    host,
    hostName: bot.host,
    others: "Same folder",
    embedded: !phone,
    onQuote: chat.quote,
    closeOnQuote: phone,
  })
  // A plan is saved during a turn, so the workspace is read again whenever a turn ends: that is
  // how a finished plan reaches the box, and how a session opened here learns its branch.
  const idle = !snap?.busy
  const workspaceSession = on && has("sessions") ? row?.hermesSessionId : undefined
  const chatRow = row?.id
  useEffect(() => {
    if (!host || !workspaceSession || !chatRow || !idle) return
    const controller = new AbortController()
    readWorkspace(host, workspaceSession, controller.signal).then(
      (workspace) => {
        if (workspace && !controller.signal.aborted) void keepWorkspace(chatRow, workspace)
      },
      // An unreachable host leaves what the row last held.
      () => undefined,
    )
    return () => controller.abort()
  }, [host, workspaceSession, chatRow, idle, turns])
  const [sheet, setSheet] = useState<"" | "work" | "finish">("")
  const [file, setFile] = useState("")
  /** The sub-agent whose transcript sheet is open, by the child session's id. */
  const [helperId, setHelperId] = useState<string>()
  const [busy, setBusy] = useState(false)
  /** While a mode change is on its way to the host, so the + menu can spin and refuse taps. */
  const [savingMode, setSavingMode] = useState(false)
  /** The plan set aside with Keep planning, by its file, so a new plan asks again. */
  const [keptPlanning, setKeptPlanning] = useState<string>()

  const items = (snap?.todos?.items ?? []).filter((item) => item.status !== "cancelled")
  const done = items.filter((item) => item.status === "completed").length
  const steps = items.map((item) => ({
    t: item.content,
    kind: (item.status === "completed"
      ? "done"
      : item.status === "in_progress"
        ? "doing"
        : "todo") as "done" | "doing" | "todo",
  }))
  const changes = changesOf(snap?.turns ?? [])
  /** Every sub-agent of the session, working or finished, as the work list and its pane read one. */
  const helpers: WorkListHelper[] = (snap?.thread.agents ?? []).map((agent) => ({
    id: agent.id,
    goal: oneLine(agent.goal, 80) ?? agent.goal,
    state: subagentState(agent.status),
  }))
  const openedHelper = helperId ? helpers.find((one) => one.id === helperId) : undefined
  const connection =
    profile?.baseUrl !== undefined && profile.apiKey !== undefined
      ? { server: profile.baseUrl, key: profile.apiKey }
      : undefined
  const showHelper = (session: string) => {
    setHelperId(session)
    setFile("")
    preview.close()
    if (phone) setSheet("work")
  }
  /** Swaps the work panel for a sub-agent's chat; false when the panel cannot show one. */
  const openAgent = (session: string): boolean => {
    if (!helpers.some((one) => one.id === session)) return false
    if (!on && phone) return false
    showHelper(session)
    return true
  }
  const helperPane =
    openedHelper && connection ? (
      <SubAgentPane
        bot={bot}
        connection={connection}
        session={openedHelper.id}
        title={openedHelper.goal}
        state={openedHelper.state}
        onBack={() => setHelperId(undefined)}
      />
    ) : undefined
  /** A changed file opens over the work list it was picked from, so the sheet below stays. */
  const openEdits = (path: string) => {
    setFile(path)
  }
  /** What any thread has done that the work beside it shows: its steps, changes and sub-agents. */
  const threadWork = (
    <WorkList
      steps={steps}
      changes={changes}
      helpers={helpers}
      onOpenChange={openEdits}
      onOpenHelper={(helper) => showHelper(helper.id)}
    />
  )
  const editing =
    file !== "" ? (
      <ChangeSheet
        key="file"
        changes={changes}
        path={file}
        onClose={() => setFile("")}
        embedded={!phone}
      />
    ) : null

  // A thread outside a project has no session's work, but on a wide screen its steps, changes and
  // sub-agents still sit beside it, once it has any; a phone keeps the to-do pill on the box.
  if (!on && onScreen && row && !phone && (items.length || changes.length || helpers.length))
    return {
      on: false,
      header: null,
      progress: null,
      aside: (
        <WorkAside device={device}>
          {editing ?? (helperPane ?? threadWork)}
        </WorkAside>
      ),
      mode: undefined,
      slot: null,
      over: null,
      openAgent,
    }

  if (!on || !row)
    return {
      on: false,
      header: null,
      progress: null,
      aside: null,
      mode: undefined,
      slot: null,
      over: null,
    }

  const session = row.hermesSessionId
  const title = titleOf(row)
  const branch = branchOf(row)
  const project = list.projects?.find((p) => p.id === row.projectId)?.name
  const where = [project, branch].filter(Boolean).join(" · ")
  const mode = modeOfChat(row)
  const prs = prRead.held[session] ?? prsIn(row.prs)
  const pr = sessionPr(prs)
  const resolved = typeof row.resolvedAt === "number"

  const madeFolders = library.value ?? []
  const made = madeFolders.flatMap((folder) => folder.files).sort((a, b) => b.at - a.at)

  /** Opens a Library file in the Previewer, beside the other files in its library folder. */
  const openMade = (path: string) => {
    const folder = madeFolders.find((one) => one.files.some((file) => file.path === path))
    if (!folder) return
    preview.open(
      folder.files.map((file) => ({
        path: file.path,
        name: file.name,
        at: file.at,
        where: folder.name,
        from: bot.name,
      })),
      folder.files.findIndex((file) => file.path === path),
    )
  }

  const failure = (error: unknown) =>
    tell(error instanceof Error && error.message ? error.message : `Couldn’t reach ${bot.host}`)

  const changeMode = async (next: SessionMode) => {
    if (!host || busy || savingMode) return false
    setSavingMode(true)
    setBusy(true)
    try {
      const workspace = has("sessions") ? await setWorkspaceMode(host, session, next) : null
      if (workspace) await keepWorkspace(row.id, workspace)
      // The host clears a waiting plan on any change of mode; an older plugin's row does the same.
      else await db.conversations.update(row.id, { mode: next, planPending: false })
      return true
    } catch (error) {
      failure(error)
      return false
    } finally {
      setSavingMode(false)
      setBusy(false)
    }
  }

  const resolve = async () => {
    setSheet("")
    tell(await resolveThreads([row.id]))
    onBack()
  }

  /** What a finished close kept, in the toast's words. */
  const closeWords = (close: SessionClose) =>
    close.state === "failed"
      ? `Couldn’t finish discarding “${title}”: ${close.error ?? "try again"}`
      : close.kept
        ? `Discarded “${title}”. ${close.kept === 1 ? "A copy" : `${close.kept} copies`} with unpushed work ${close.kept === 1 ? "was" : "were"} kept.`
        : `Discarded “${title}”`

  const discard = async () => {
    if (!host || !profile || busy) return
    setBusy(true)
    try {
      // A plugin with `closes` takes the close and finishes it on its own; an older one closes in the
      // request.
      const close = has("closes") ? await startClose(host, session) : await closeNow(host, session)
      if (close.state === "failed") return void tell.error(closeWords(close))
      await archiveThreads(profile, [row.id], true)
      setSheet("")
      onBack()
      if (close.state !== "closing") return void tell(closeWords(close))
      tell(`Discarding. ${bot.name} removes its copies of the project.`)
      // What it kept, or why it couldn't finish, is told when the host is done, wherever the reader is.
      void followClose(host, session).then((done) => {
        if (done.state === "failed") tell.error(closeWords(done))
        else if (done.state === "done") tell(closeWords(done))
      })
    } catch (error) {
      failure(error)
    } finally {
      setBusy(false)
    }
  }

  const header = {
    title,
    line: where,
    finish: resolved ? undefined : () => setSheet("finish"),
  }

  const prLook = pr && prLine(pr)

  const panel = (
    <WorkList
      prs={prs}
      steps={steps}
      changes={changes}
      helpers={helpers}
      made={made.map((file) => ({ name: file.name, path: file.path }))}
      onOpenChange={openEdits}
      onOpenHelper={(helper) => setHelperId(helper.id)}
      onOpenMade={(file) => {
        if (file.path) openMade(file.path)
      }}
    />
  )

  // Nothing is drawn beside the thread until there is work to show: no stand-in while it loads.
  // Opening a file from the Library or a changed file swaps the work list for that viewer in the
  // same pane, so they are always the pane's own width.
  const work =
    items.length > 0 ||
    changes.length > 0 ||
    helpers.length > 0 ||
    Boolean(prLook) ||
    made.length > 0
  const aside = !phone && work && (
    <WorkAside device={device}>
      {editing ?? (preview.showing ? preview.node : (helperPane ?? panel))}
    </WorkAside>
  )

  // The mode sits on the + button as its badge and moves in the + menu.
  const modeForBox: ModeControl | undefined = !resolved
    ? {
        value: mode,
        saving: savingMode,
        onChange: async (next) => {
          const took = await changeMode(next)
          if (took) tell(`Mode: ${MODE_WORDS[next]}`)
          return took
        },
      }
    : undefined
  const planFile = typeof row.planFile === "string" ? row.planFile : ""
  const planWaits =
    !resolved && row.planPending === true && !snap?.busy && keptPlanning !== (planFile || "plan")
  const start = (next: SessionMode) =>
    void changeMode(next).then((took) => {
      if (!took) return
      tell(`Running the plan ${next === "auto" ? "on Auto" : "with Accept edits"}`)
      void chat.say(planApprovalMessage(planFile))
    })
  // A session the host won't take another turn in (its project or a repository went) says why in
  // the box's place, once it's quiet.
  const blocked = typeof row.blocked === "string" && row.blocked && !snap?.busy ? row.blocked : ""

  // The header pill's ring, line and dot, from the same reads the work panel draws.
  const waiting = Boolean(planWaits || blocked || snap?.thread.waiting)
  const head = sessionProgress({
    resolved,
    busy: Boolean(snap?.busy),
    items,
    waiting,
    prs,
    work,
  })
  const progress: ThreadProgress | null = head && {
    frac: head.frac,
    spin: head.spin,
    line: head.line,
    lineTone: head.tone,
    dot: head.dot,
    label: (() => {
      const parts = [title.replace(/[.!?]+$/, "").trim()]
      if (waiting) parts.push("Waiting for you")
      if (items.length > 0) {
        parts.push(`${done} of ${items.length} steps done`)
        if (done < items.length) {
          const now =
            items.find((item) => item.status === "in_progress")?.content ??
            items.find((item) => item.status !== "completed")?.content
          if (now) parts.push(`Now: ${now}`)
        }
      }
      if (snap?.busy && items.length === 0) parts.push("Working")
      if (pr && prLook) parts.push(`Pull request ${pr.number}, ${prLook.words}`)
      parts.push("Open the work")
      return `${parts.filter(Boolean).join(". ")}.`
    })(),
    open: () => setSheet("work"),
  }

  const slot = blocked ? (
    <ReadOnlyCard reason={blocked} />
  ) : (
    planWaits && (
      <div className="px-4">
        <SlotCard
          title="The plan is ready"
          icon={MapIcon}
          note={`On Auto, ${bot.name} makes changes and runs commands without asking. With Accept edits, it asks before running commands.`}
          acts={[
            { t: "Start on Auto", dark: true, go: () => start("auto") },
            { t: "Start with Accept edits", go: () => start("accept_edits") },
            {
              t: "Keep planning",
              // Set aside here at once, and on the host, so the plan doesn't ask again anywhere.
              go: () => {
                setKeptPlanning(planFile || "plan")
                void changeMode("plan")
              },
            },
          ]}
        />
      </div>
    )
  )

  const over = (
    <>
      <Presence>
        {sheet === "work" && (
          <PageSheet
            key="work"
            title={openedHelper ? openedHelper.goal : "The work"}
            sub={openedHelper ? SUBAGENT_WORDS[openedHelper.state] : where || title}
            subMono={!openedHelper}
            onClose={() => {
              setSheet("")
              setHelperId(undefined)
            }}
            flush
          >
            {openedHelper && connection ? (
              <>
                <button
                  type="button"
                  aria-label="Back to the work"
                  onClick={() => setHelperId(undefined)}
                  className="mx-4 flex min-h-11 items-center gap-1.5 self-start rounded-full px-1 text-sm font-medium text-muted-foreground hover:text-foreground"
                >
                  <ArrowLeftIcon aria-hidden className="size-4" /> Back to the work
                </button>
                <div className="px-4">
                  <SubAgentChat
                    bot={bot}
                    connection={connection}
                    session={openedHelper.id}
                    working={
                      openedHelper.state === "running" || openedHelper.state === "starting"
                    }
                  />
                </div>
              </>
            ) : (
              <div className="overflow-y-auto">{panel}</div>
            )}
          </PageSheet>
        )}
      </Presence>
      <Presence>
        {sheet === "finish" && (
          <PageSheet
            key="finish"
            title="Finish this session"
            sub={title}
            onClose={() => setSheet("")}
          >
            <FinishChoice
              tone="green"
              title="Resolve"
              sub={
                pr
                  ? `It moves to Done. Its branch and #${pr.number} stay as they are.`
                  : "It moves to Done. Its branch stays as it is."
              }
              onClick={() => void resolve()}
            />
            {(has("closes") || has("close")) && (
              <FinishChoice
                tone="danger"
                title="Discard"
                sub={`${pr && (pr.state === "open" || pr.state === "draft") ? `${bot.name} closes #${pr.number}, deletes its branch on GitHub` : `${bot.name} deletes its branch`} and removes its copies of the project. A copy with unpushed work is kept.`}
                disabled={busy}
                onClick={() => void discard()}
              />
            )}
          </PageSheet>
        )}
      </Presence>
      {/* A file the work pane opens is drawn after the sheets, so it rises over the one that opened
          it rather than swapping places with it. */}
      {phone && preview.node}
      {phone && <Presence>{editing}</Presence>}
    </>
  )

  return { on: true, header, progress, aside, mode: modeForBox, slot, over, openAgent }
}

// oxlint-disable-next-line react/only-export-components
function FinishChoice({
  tone,
  title,
  sub,
  disabled,
  onClick,
}: {
  tone: "green" | "danger"
  title: string
  sub: string
  disabled?: boolean
  onClick?: () => void
}) {
  const Icon = tone === "green" ? CheckIcon : Trash2Icon
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onClick}
      className="flex items-start gap-3 rounded-2xl bg-muted p-3.5 text-left hover:bg-accent disabled:opacity-60"
    >
      <span
        aria-hidden
        className={cn(
          "inline-flex size-10 shrink-0 items-center justify-center rounded-xl",
          tone === "green" ? cn(GREEN_SOFT, GREEN_TEXT) : "bg-destructive/12 text-destructive-ink",
        )}
      >
        <Icon className="size-[18px]" />
      </span>
      <span>
        <span className={cn("block font-semibold", tone === "danger" && "text-destructive-ink")}>
          {title}
        </span>
        <span className="block text-sm text-muted-foreground">{sub}</span>
      </span>
    </button>
  )
}
