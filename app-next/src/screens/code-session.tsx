/**
 * A coding session, as its thread shows it: the header names its project and branch, and its menu
 * holds Finish; the work beside the thread on a wide screen, behind a strip on a phone (its steps, the
 * files its edits changed, its sub-agents, its pull request and what it made); its mode and pull request
 * above the box; and a plan waiting for a go in the box's place. A session is any of the bot's
 * threads in a project, so this adds to the thread rather than replacing it.
 */
import { useLiveQuery } from "dexie-react-hooks"
import { useEffect, useMemo, useState, type ReactNode } from "react"
import {
  CheckIcon,
  GitPullRequestIcon,
  ListChecksIcon,
  MapIcon,
  Trash2Icon,
  UsersIcon,
} from "lucide-react"

import type { Bot } from "@/components/bots"
import { PrPill, SlotCard, WorkAside, WorkSection, type WorkRow } from "@/components/code-parts"
import { PageSheet } from "@/components/page-frame"
import { Presence } from "@/components/presence"
import { useDevice } from "@/components/responsive"
import { ReadOnlyCard } from "@/components/threads-screen"
import { GREEN_SOFT, GREEN_TEXT, LineDiff } from "@/components/work-marks"
import { ChangeSheet } from "@/components/change-sheet"
import type { ChatPlace } from "@/screens/chat-place"
import { db } from "@/lib/db"
import { openLink } from "@/lib/open-link"
import { usePluginInfo, type HostConnection } from "@/lib/plugin-info"
import { prsIn } from "@/lib/project-board"
import { PROJECT_FEATURES as F, mergeSessionPr } from "@/lib/projects-host"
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
  changesOf,
  planApprovalMessage,
  prLine,
  sessionPr,
  shortPath,
  type ModeControl,
  type SessionClose,
  type SessionMode,
} from "@/lib/session-work"
import { tell } from "@/lib/tell"
import { archiveThreads, resolveThreads } from "@/lib/thread-marks"
import { titleOf } from "@/lib/threads"
import { cn } from "@/lib/utils"
import { useHostRead, useProjectList, useSessionPrs } from "@/screens/host-reads"
import { useMinute } from "@/lib/use-minute"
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
  /** The phone's strip under the header, which opens the work. */
  strip: ReactNode
  /** The work beside the thread on a tablet or desktop. */
  aside: ReactNode
  edge: ReactNode
  /** The session's mode, for + badge and + menu switch; absent once resolved. */
  mode?: ModeControl
  slot: ReactNode
  over: ReactNode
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
  )
  const preview = usePreviewer({ host, hostName: bot.host, others: "Same folder" })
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
  const [busy, setBusy] = useState(false)
  /** While a mode change is on its way to the host, so the + menu can spin and refuse taps. */
  const [savingMode, setSavingMode] = useState(false)
  /** The plan set aside with Keep planning, by its file, so a new plan asks again. */
  const [keptPlanning, setKeptPlanning] = useState<string>()

  const items = (snap?.todos?.items ?? []).filter((item) => item.status !== "cancelled")
  const done = items.filter((item) => item.status === "completed").length
  const changes = changesOf(snap?.turns ?? [])
  const [add, rem] = changes.reduce((sum, c) => [sum[0] + c.add, sum[1] + c.rem], [0, 0])
  const helpers = (snap?.thread.agents ?? []).filter((agent) => agent.status === "running")
  /** What any thread has done that the work beside it shows: its steps, changes and sub-agents. */
  const threadWork = (
    <>
      {items.length > 0 && (
        <WorkSection
          name="Steps"
          note={`${done} of ${items.length}`}
          noteTone="green"
          bar={done / items.length}
          rows={items.map((item): WorkRow => ({
            t: item.content,
            kind:
              item.status === "completed"
                ? "done"
                : item.status === "in_progress"
                  ? "doing"
                  : "todo",
          }))}
        />
      )}
      {changes.length > 0 && (
        <WorkSection
          name="Changes"
          note={<LineDiff add={add} rem={rem} />}
          rows={changes.map((c) => ({
            t: shortPath(c.path),
            mono: true,
            kind: "file" as const,
            add: c.add,
            rem: c.rem,
            label: `Open the edits to ${shortPath(c.path)}`,
            go: () => {
              setSheet("")
              setFile(c.path)
            },
          }))}
        />
      )}
      {helpers.length > 0 && (
        <WorkSection
          name="Sub-agents"
          note={`${helpers.length} working`}
          noteTone="info"
          rows={helpers.map((agent) => ({ t: agent.goal, kind: "helper" as const }))}
        />
      )}
    </>
  )
  const changeSheet = file !== "" && (
    <ChangeSheet
      key="file"
      changes={changes}
      path={file}
      onPath={setFile}
      onClose={() => setFile("")}
    />
  )

  // A thread outside a project has no session's work, but on a wide screen its steps, changes and
  // sub-agents still sit beside it, once it has any; a phone keeps the to-do pill on the box.
  if (!on && onScreen && row && !phone && (items.length || changes.length || helpers.length))
    return {
      on: false,
      header: null,
      strip: null,
      aside: (
        <WorkAside device={device}>
          <div className="flex flex-col gap-3">{threadWork}</div>
        </WorkAside>
      ),
      edge: null,
      mode: undefined,
      slot: null,
      over: <Presence>{changeSheet}</Presence>,
    }

  if (!on || !row)
    return {
      on: false,
      header: null,
      strip: null,
      aside: null,
      edge: null,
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

  /** Opens a Made file in the Previewer, beside the other files in its library folder. */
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

  const merge = async () => {
    if (!host || busy || !pr) return
    setBusy(true)
    try {
      await mergeSessionPr(host, session)
      tell(`Merged #${pr.number}`)
      prRead.reread()
    } catch (error) {
      failure(error)
    } finally {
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
  const strip = phone &&
    (items.length > 0 || add + rem > 0 || helpers.length > 0 || pr || made.length > 0) && (
      <button
        type="button"
        aria-label="Open the work"
        onClick={() => setSheet("work")}
        className="mx-auto mb-2 flex h-11 w-full max-w-[672px] items-center gap-3 rounded-2xl bg-muted px-4 text-sm"
      >
        {items.length > 0 && (
          <span
            className={cn(
              "inline-flex items-center gap-1 font-medium whitespace-nowrap",
              GREEN_TEXT,
            )}
          >
            <ListChecksIcon aria-hidden className="size-4" />
            {done} of {items.length}
          </span>
        )}
        {add + rem > 0 && <LineDiff add={add} rem={rem} />}
        {helpers.length > 0 && (
          <span className="inline-flex items-center gap-1 font-medium whitespace-nowrap text-info">
            <UsersIcon aria-hidden className="size-4" />
            {helpers.length} {helpers.length === 1 ? "sub-agent" : "sub-agents"}
          </span>
        )}
        {pr && (
          <span
            className={cn(
              "inline-flex items-center gap-1 font-medium whitespace-nowrap",
              prLook?.tone === "green"
                ? GREEN_TEXT
                : prLook?.tone === "danger"
                  ? "text-destructive-ink"
                  : "text-muted-foreground",
            )}
          >
            <GitPullRequestIcon aria-hidden className="size-4" />#{pr.number}
          </span>
        )}
        {made.length > 0 && items.length === 0 && (
          <span className="text-muted-foreground">{made.length} made</span>
        )}
      </button>
    )

  const panel = (
    <div className="flex flex-col gap-3">
      {threadWork}
      {pr && prLook && (
        <WorkSection
          name="Pull request"
          note={prLook.words[0].toUpperCase() + prLook.words.slice(1)}
          noteTone={prLook.tone}
          rows={[{ t: pr.title || `#${pr.number}`, kind: "file" }]}
          acts={[
            ...(has(F.merge) &&
            pr.state === "open" &&
            pr.checks !== "failure" &&
            pr.checks !== "pending"
              ? [{ t: `Merge #${pr.number}`, dark: true, go: () => void merge() }]
              : []),
            ...(pr.url ? [{ t: "Open on GitHub", go: () => openLink(pr.url!) }] : []),
          ]}
        />
      )}
      {made.length > 0 && (
        <WorkSection
          name="Made"
          note={String(made.length)}
          rows={made.slice(0, 8).map((file) => ({
            t: file.name,
            kind: "file" as const,
            label: `Open ${file.name}`,
            go: () => {
              setSheet("")
              openMade(file.path)
            },
          }))}
        />
      )}
    </div>
  )

  // Nothing is drawn beside the thread until there is work to show: no stand-in while it loads.
  const work =
    items.length > 0 ||
    changes.length > 0 ||
    helpers.length > 0 ||
    Boolean(prLook) ||
    made.length > 0
  const aside = !phone && work && <WorkAside device={device}>{panel}</WorkAside>

  // The mode sits on the + button as its badge and moves in the + menu; the pull request, on a
  // wide screen, rides the box's edge.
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
  const edge = !resolved && pr && prLook && !phone && (
    <div className="flex items-center gap-2">
      <PrPill
        n={pr.number}
        passed={prLook.tone === "green"}
        words={prLook.words}
        tone={prLook.tone}
        onClick={pr.url ? () => openLink(pr.url!) : undefined}
      />
    </div>
  )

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
      {preview.node}
      <Presence>
        {sheet === "work" && (
          <PageSheet key="work" title="The work" sub={title} onClose={() => setSheet("")}>
            <div className="overflow-y-auto">{panel}</div>
          </PageSheet>
        )}
        {changeSheet}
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
                  ? `It moves to Resolved. Its branch and #${pr.number} stay as they are.`
                  : "It moves to Resolved. Its branch stays as it is."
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
    </>
  )

  return { on: true, header, strip, aside, edge, mode: modeForBox, slot, over }
}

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
