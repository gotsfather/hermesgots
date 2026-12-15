/**
 * Projects, with a real bot: the projects on its server as a gallery, and one project as a board of
 * its sessions, their pull requests and the GitHub issues ready for the bot. What the host can't do
 * yet stays hidden: the box that starts a session and To do's Start come with Code, Merge waits on
 * the host offering it, and meeting action items come with Meetings.
 *
 * Its reads are in `lib/projects-host.ts`, the lanes in `lib/project-board.ts`.
 */
import { useLiveQuery } from "dexie-react-hooks"
import { EllipsisIcon, FolderGit2Icon, MenuIcon, PlusIcon, SearchIcon } from "lucide-react"
import { useEffect, useEffectEvent, useMemo, useState } from "react"

import type { Bot } from "@/components/bots"
import { FloatButton } from "@/components/float-button"
import { BackButton, HomeTitle, PageSheet, PillButton } from "@/components/page-frame"
import { Presence } from "@/components/presence"
import {
  LaneCard,
  LaneColumn,
  MadeTile,
  NewProjectCard,
  ProjectCard,
  RepoChip,
} from "@/components/project-parts"
import { DONE_SHOWN, LANES, type Project } from "@/components/projects-data"
import { useDevice } from "@/components/responsive"
import {
  EditProjectSheet,
  FilesSheet,
  NewProjectSheet,
  ProjectMenu,
  UsageSheet,
} from "@/components/project-sheets"
import { EmptyState, FilterChips, LeadLine, LetterCoin } from "@/components/work-marks"
import { db, type Conversation, type Profile } from "@/lib/db"
import { READ_TIMEOUT_MS } from "@/lib/freshness"
import { NO_RUNS, reasonText, useLiveRuns } from "@/lib/live-runs"
import { openLink } from "@/lib/open-link"
import { usePluginInfo, type HostConnection } from "@/lib/plugin-info"
import {
  DONE_WINDOW_MS,
  boardOf,
  cloningOf,
  coinOf,
  dayWords,
  flowOfBoard,
  isImage,
  lastLineOf,
  newestFiles,
  projectOrder,
  prsIn,
  reposOf,
  type Board,
  type BoardCard,
  type BoardSession,
  type CardAct,
  type HostProject,
  type Lane,
  type PullRequest,
  type ReadyIssue,
} from "@/lib/project-board"
import {
  PROJECT_FEATURES as F,
  addProjectRepo,
  createProject,
  deleteProject,
  listProjects,
  mergeSessionPr,
  readProjectLibrary,
  readReadyIssues,
  readSessionPrs,
  removeProjectRepo,
  retryProject,
  signFile,
  updateProject,
} from "@/lib/projects-host"
import { tell } from "@/lib/tell"
import { isThread, titleOf } from "@/lib/threads"
import { cn } from "@/lib/utils"
import { useMinute } from "@/lib/use-minute"

const NO_PROFILES: Profile[] = []
/** How often the list is read again: soon while a project clones, now and then otherwise. */
const CLONING_MS = 3_000
const LIST_MS = 30_000
const PRS_MS = 60_000

type Sheet = "" | "new" | "edit" | "files" | "usage" | "delete"

export interface ProjectsPlaceOptions {
  onScreen: boolean
  /** The project whose board is open, by id. */
  open?: string
  /** Opens a project's board, or the gallery. */
  onOpen: (id?: string) => void
  /** Opens one of the bot's chats: a session on the board. */
  onThread: (chatId: string) => void
  onMenu: () => void
  onSearch: () => void
}

export function useProjectsPlace(bot: Bot, bots: Bot[], options: ProjectsPlaceOptions) {
  const { onScreen, open, onOpen, onThread, onMenu, onSearch } = options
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

  const list = useProjectList(host, has(F.list), bot.id)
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
  const prs = prRead.held

  const [filter, setFilter] = useState<"all" | "archived">("all")
  const [lane, setLane] = useState<Lane | "all">("all")
  const [allDone, setAllDone] = useState(false)
  const [menu, setMenu] = useState(false)
  const [sheet, setSheet] = useState<Sheet>("")
  const [busy, setBusy] = useState(false)

  const when = (at: number) => dayWords(at, now)
  const others = bots.filter((b) => b.id !== bot.id && b.host === bot.host)
  const seeToo = others.length
    ? `${namesOf(others)} ${others.length === 1 ? "sees" : "see"} these too`
    : ""

  const sessionsIn = (projectId: string): BoardSession[] =>
    sessions
      .filter((c) => c.projectId === projectId)
      .map((c) => {
        const id = c.hermesSessionId
        const wait = runs.waiting[id]
        const helpers = runs.subagents[id] ?? 0
        return {
          id: c.id,
          title: titleOf(c),
          at: c.updatedAt,
          resolvedAt: typeof c.resolvedAt === "number" ? c.resolvedAt : undefined,
          wait: wait ? { kind: wait.kind, text: reasonText(wait) } : undefined,
          running: runs.running.has(id) || helpers > 0,
          helpers,
          prs: prs[id] ?? prsIn(c.prs),
        }
      })

  const projects = list.projects
  const shown = (projects ?? [])
    .filter((p) => p.archived === (filter === "archived"))
    .sort(projectOrder)
  const archivedCount = (projects ?? []).filter((p) => p.archived).length
  const current = open ? projects?.find((p) => p.id === open) : undefined

  // A project gone from the host, deleted on another device, closes its board.
  const lost = Boolean(open && projects && !current)
  const close = useEffectEvent(() => onOpen(undefined))
  useEffect(() => {
    if (lost) close()
  }, [lost])

  const issues = useHostRead(
    host,
    has(F.issues) && Boolean(current) && current?.status === "ready",
    (h, signal) => readReadyIssues(h, current!.id, signal),
    `issues:${bot.id}:${current?.id}`,
  )
  const library = useHostRead(
    host,
    has(F.library) && Boolean(current) && current?.status === "ready",
    (h, signal) => readProjectLibrary(h, current!.id, signal),
    `library:${bot.id}:${current?.id}`,
  )

  const boardFor = (p: HostProject, withIssues?: { ready: ReadyIssue[]; blocked: ReadyIssue[] }) =>
    boardOf({
      sessions: sessionsIn(p.id),
      issues: withIssues,
      now,
      when,
      canMerge: has(F.merge),
      botName: bot.name,
    })

  const cardOf = (p: HostProject, board: Board): Project => {
    const coin = coinOf(p.id)
    return {
      id: p.id,
      name: p.name,
      goal: p.description ?? "",
      ...coin,
      repos: reposOf(p),
      who: bot.id,
      needs: board.needs.length > 0,
      archived: p.archived,
      flow: flowOfBoard(board),
      last: lastLineOf(p, board, when),
    }
  }

  /** A write to the host, said back in a toast; its refusal in the host's own words. */
  const write = async (run: () => Promise<unknown>, done: string) => {
    if (!host || busy) return false
    setBusy(true)
    try {
      await run()
      tell(done)
      return true
    } catch (error) {
      tell(error instanceof Error && error.message ? error.message : `Couldn’t reach ${bot.host}`)
      return false
    } finally {
      setBusy(false)
      list.reread()
    }
  }

  const openCard = (p: HostProject) => {
    if (p.status === "cloning") return tell("Still cloning. It opens once its repositories are in.")
    if (p.status === "failed")
      return void write(() => retryProject(host!, p.id), `Trying ${p.name} again`)
    setLane("all")
    setAllDone(false)
    onOpen(p.id)
  }

  // The gallery.
  const needing = (projects ?? []).filter((p) => !p.archived && boardFor(p).needs.length > 0).length
  const working = (projects ?? [])
    .filter((p) => !p.archived)
    .reduce((n, p) => n + boardFor(p).working.filter((c) => !c.faded).length, 0)
  const lead: { t: string; tone?: "info" | "green" }[] = []
  if (needing)
    lead.push({
      t: `${needing} ${needing === 1 ? "project needs" : "projects need"} you`,
      tone: "info",
    })
  if (working) {
    if (lead.length) lead.push({ t: ", " })
    lead.push({ t: `${working} ${working === 1 ? "session" : "sessions"} working`, tone: "green" })
  }
  const canMake = has(F.list)
  const empty = projects !== undefined && projects.length === 0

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

  const gallery = (
    <div
      className={cn(
        "flex flex-col gap-5",
        phone ? "pb-6" : "mx-auto w-full max-w-[1120px] px-7 pt-7 pb-8",
      )}
    >
      {top}
      <HomeTitle title="Projects">
        {info && !has(F.list) ? (
          <p className="text-[15px] text-muted-foreground">
            The Gots plugin on {bot.host} has no projects yet. Update it to use them.
          </p>
        ) : list.failed && !projects ? (
          <p className="text-[15px] text-muted-foreground">Couldn’t reach {bot.host}</p>
        ) : projects ? (
          <>
            <LeadLine
              parts={
                empty
                  ? [{ t: "Nothing here yet" }]
                  : filter === "archived"
                    ? [{ t: `${archivedCount} archived. Open one to bring it back.` }]
                    : lead.length
                      ? lead
                      : [{ t: "Nothing needs you" }]
              }
            />
            {!empty && (
              <p className="text-sm text-muted-foreground">
                On {bot.host}
                {seeToo && ` · ${seeToo}`}
              </p>
            )}
          </>
        ) : null}
      </HomeTitle>
      {list.failed && !projects && (
        <div>
          <PillButton size={44} onClick={list.reread}>
            Try again
          </PillButton>
        </div>
      )}
      {projects && !empty && archivedCount > 0 && (
        <FilterChips
          label="Which projects"
          value={filter}
          onChange={setFilter}
          items={[
            { key: "all" as const, name: "All", count: projects.length - archivedCount },
            { key: "archived" as const, name: "Archived", count: archivedCount },
          ]}
        />
      )}
      {empty ? (
        <EmptyState
          icon={<FolderGit2Icon />}
          className="pt-16"
          action={
            canMake && (
              <PillButton dark size={48} className="px-6 text-base" onClick={() => setSheet("new")}>
                New project
              </PillButton>
            )
          }
        >
          Give {bot.name} something to build. A project is a folder or GitHub repository that{" "}
          {bot.name} works in.
        </EmptyState>
      ) : (
        projects && (
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
            {shown.map((p) => {
              const cloning = cloningOf(p)
              return (
                <ProjectCard
                  key={p.id}
                  project={cardOf(p, boardFor(p))}
                  pinned={Boolean(p.pinnedAt)}
                  cloning={
                    cloning && { ...cloning, last: `Made ${when(p.createdAt).on} on ${bot.host}` }
                  }
                  onOpen={() => openCard(p)}
                  onCancel={() =>
                    void write(() => deleteProject(host!, p.id), `Stopped making ${p.name}`)
                  }
                />
              )
            })}
            {!phone && canMake && filter === "all" && (
              <NewProjectCard onClick={() => setSheet("new")} />
            )}
          </div>
        )
      )}
    </div>
  )

  // The board.
  const board = current && boardFor(current, issues.value)
  const files = library.value ?? []
  const fileCount = files.reduce((n, f) => n + f.files.length, 0)
  const chatOf = (id?: string) => sessions.find((c) => c.id === id)

  const act = (card: BoardCard, a: CardAct) => {
    switch (a) {
      case "plan":
      case "open":
        if (card.session) onThread(card.session)
        return
      case "failed":
      case "github":
        if (card.url) openLink(card.url)
        return
      case "merge": {
        const chat = chatOf(card.session)
        if (!chat || !card.pr) return
        const number = card.pr.number
        void write(
          () => mergeSessionPr(host!, chat.hermesSessionId),
          `Merged #${number}. The session closes by itself.`,
        ).then((merged) => merged && prRead.reread())
      }
    }
  }

  const lanes: {
    key: Lane
    name: string
    dot: string
    tone?: (typeof LANES)[number]["tone"]
    empty: string
  }[] = LANES.map((l) => ({
    ...l,
    empty:
      l.key === "working"
        ? "Nothing is running"
        : l.key === "todo"
          ? has(F.issues)
            ? `GitHub issues ready for ${bot.name} show here`
            : "To-dos need a newer Gots plugin"
          : l.empty,
  }))

  const boardBody = current && board && (
    <div
      className={cn(
        "relative flex flex-col",
        phone ? "gap-4 pb-4" : "min-h-0 flex-1 gap-5 px-7 pt-5",
      )}
    >
      <div className={cn("flex items-center", phone && "pt-1")}>
        <BackButton to="Projects" wide={!phone} onClick={() => onOpen(undefined)} />
        <span className="flex-1" />
        <button
          type="button"
          aria-label="Project options"
          aria-expanded={menu}
          onClick={() => setMenu(!menu)}
          className="inline-flex size-11 items-center justify-center rounded-full bg-muted hover:bg-accent"
        >
          <EllipsisIcon aria-hidden className="size-5" />
        </button>
      </div>
      {menu && (
        <ProjectMenu
          pinned={Boolean(current.pinnedAt)}
          archived={current.archived}
          usage={has(F.usage)}
          onClose={() => setMenu(false)}
          onPick={(id) => {
            setMenu(false)
            switch (id) {
              case "usage":
              case "edit":
              case "delete":
                setSheet(id)
                return
              case "pin":
                void write(
                  () => updateProject(host!, current.id, { pinned: !current.pinnedAt }),
                  current.pinnedAt ? "Unpinned" : "Pinned",
                )
                return
              case "archive":
                void write(
                  () => updateProject(host!, current.id, { archived: !current.archived }),
                  current.archived ? `${current.name} is back in Projects` : "Moved to Archived",
                )
            }
          }}
        />
      )}
      <div className={cn("flex gap-4", phone ? "flex-col" : "items-end justify-between")}>
        <div className="flex min-w-0 flex-col gap-3">
          <button
            type="button"
            aria-label={`Edit ${current.name}`}
            onClick={() => setSheet("edit")}
            className="-m-1 flex items-center gap-3 rounded-2xl p-1 text-left hover:bg-accent"
          >
            <LetterCoin {...coinOf(current.id)} letter={current.name[0]} size={phone ? 48 : 52} />
            <span className="min-w-0">
              <span
                className={cn(
                  "block truncate font-semibold",
                  phone ? "text-[28px]" : "text-[30px]",
                )}
              >
                {current.name}
              </span>
              {current.description && (
                <span className="block text-muted-foreground">{current.description}</span>
              )}
            </span>
          </button>
          {reposOf(current).length > 0 && (
            <div className="flex flex-wrap gap-2">
              {reposOf(current).map(([repo, branch]) => (
                <RepoChip key={repo} repo={repo} branch={branch || undefined} />
              ))}
            </div>
          )}
        </div>
        {fileCount > 0 && (
          <div className="flex flex-col gap-2">
            <span className="flex items-center justify-between gap-6 text-sm">
              <span className="font-semibold">Made lately</span>
              <button
                type="button"
                onClick={() => setSheet("files")}
                className="-mr-2 inline-flex min-h-11 items-center px-2 font-medium whitespace-nowrap text-info-ink hover:underline"
              >
                All {fileCount} {fileCount === 1 ? "file" : "files"}
              </button>
            </span>
            <div className="flex gap-2.5">
              {newestFiles(files, 3).map((f) => (
                <MadeTile
                  key={f.path}
                  name={f.name}
                  image={isImage(f.name)}
                  width={phone ? 114 : 100}
                  onOpen={has(F.media) ? () => void openFile(f.path) : undefined}
                />
              ))}
            </div>
          </div>
        )}
      </div>
      {phone && (
        <FilterChips
          label="Lanes"
          value={lane}
          onChange={setLane}
          items={[
            { key: "all" as const, name: "All" },
            ...lanes.map((l) => ({
              key: l.key,
              name: l.name,
              count: board[l.key].length,
              dot: l.dot,
            })),
          ]}
        />
      )}
      <div
        className={cn(phone ? "flex flex-col gap-3" : "grid min-h-0 flex-1 grid-cols-4 gap-3 pb-4")}
      >
        {lanes
          .filter((l) => !phone || lane === "all" || l.key === lane)
          .map((l) => {
            const cards =
              l.key === "done" && !allDone ? board.done.slice(0, DONE_SHOWN) : board[l.key]
            return (
              <LaneColumn
                key={l.key}
                name={l.name}
                dot={l.dot}
                tone={l.tone}
                count={board[l.key].length}
                scroll={!phone}
                empty={board[l.key].length ? undefined : l.empty}
                more={
                  l.key === "done" && board.done.length > DONE_SHOWN ? (
                    <button
                      type="button"
                      aria-expanded={allDone}
                      onClick={() => setAllDone(!allDone)}
                      className="h-11 rounded-full text-sm font-medium whitespace-nowrap text-muted-foreground hover:bg-accent"
                    >
                      {allDone ? "Show less" : "Show more"}
                    </button>
                  ) : undefined
                }
              >
                {cards.map((c) => (
                  <LaneCard
                    key={c.id}
                    card={c}
                    onAct={(a) => act(c, a)}
                    onOpen={
                      c.session
                        ? () => onThread(c.session!)
                        : c.url
                          ? () => openLink(c.url!)
                          : undefined
                    }
                  />
                ))}
              </LaneColumn>
            )
          })}
      </div>
    </div>
  )

  async function openFile(path: string) {
    if (!host) return
    try {
      openLink(await signFile(host, path))
    } catch (error) {
      tell(error instanceof Error && error.message ? error.message : `Couldn’t reach ${bot.host}`)
    }
  }

  // A board opened by its address before the projects are read: the way back, and while the read
  // fails, what failed and Try again, as the gallery says it.
  const boardWait = (
    <div className={cn("flex flex-col", phone ? "gap-4 pb-4" : "gap-5 px-7 pt-5")}>
      <div className={cn("flex items-center", phone && "pt-1")}>
        <BackButton to="Projects" wide={!phone} onClick={() => onOpen(undefined)} />
      </div>
      {list.failed && !projects && (
        <>
          <p className="text-[15px] text-muted-foreground">Couldn’t reach {bot.host}</p>
          <div>
            <PillButton size={44} onClick={list.reread}>
              Try again
            </PillButton>
          </div>
        </>
      )}
    </div>
  )

  const body = <>{open ? (boardBody ?? boardWait) : gallery}</>

  const dock =
    phone && !open && canMake && projects && !empty ? (
      <div className="flex justify-end">
        <PillButton
          dark
          size={48}
          className="px-5 text-base shadow-lg"
          onClick={() => setSheet("new")}
        >
          <PlusIcon aria-hidden className="size-5" />
          New project
        </PillButton>
      </div>
    ) : undefined

  const closeSheet = () => setSheet("")
  const over = (
    <Presence>
      {sheet === "new" && host && (
        <NewProjectSheet
          key="new"
          bot={bot}
          seeToo={others.length ? `${namesOf(others)} will see it too` : ""}
          host={host}
          github={has(F.github)}
          onClose={closeSheet}
          onCreate={async (fields) => {
            const made = await write(
              () => createProject(host, fields),
              fields.repos.length
                ? `Making ${fields.name}. It opens once its repositories are in.`
                : `Made ${fields.name}`,
            )
            if (made) {
              setFilter("all")
              closeSheet()
            }
          }}
        />
      )}
      {sheet === "edit" && current && host && (
        <EditProjectSheet
          key="edit"
          bot={bot}
          project={current}
          host={host}
          canRepos={has(F.repos) && has(F.github)}
          onClose={closeSheet}
          onSave={async (fields, add, remove) => {
            const saved = await write(async () => {
              if (
                fields.name !== current.name ||
                fields.description !== (current.description ?? "")
              )
                await updateProject(host, current.id, fields)
              for (const repo of remove) await removeProjectRepo(host, current.id, repo)
              for (const repo of add) await addProjectRepo(host, current.id, repo)
            }, `Saved ${fields.name}`)
            if (saved) closeSheet()
          }}
        />
      )}
      {sheet === "delete" && current && (
        <PageSheet key="delete" title={`Delete “${current.name}”?`} onClose={closeSheet}>
          <p className="text-muted-foreground">
            {bot.name} forgets the project. Its folders stay on {bot.host}, and its repositories on
            GitHub stay as they are.
          </p>
          <div className="flex gap-2">
            <PillButton
              size={44}
              danger
              className="flex-1"
              disabled={busy}
              onClick={() =>
                void write(() => deleteProject(host!, current.id), `Deleted ${current.name}`).then(
                  (gone) => {
                    if (!gone) return
                    closeSheet()
                    onOpen(undefined)
                  },
                )
              }
            >
              Delete
            </PillButton>
            <PillButton size={44} className="flex-1" onClick={closeSheet}>
              Keep it
            </PillButton>
          </div>
        </PageSheet>
      )}
      {sheet === "files" && current && (
        <FilesSheet
          key="files"
          name={current.name}
          folders={files}
          now={now}
          onOpen={has(F.media) ? (path) => void openFile(path) : undefined}
          onClose={closeSheet}
        />
      )}
      {sheet === "usage" && current && host && (
        <UsageSheet key="usage" project={current} host={host} onClose={closeSheet} />
      )}
    </Presence>
  )

  return { body, over, dock, wide: (open ? "fill" : "scroll") as "fill" | "scroll" }
}

/** "Scout", "Scout and Atlas", "Scout, Atlas and Kit". */
function namesOf(bots: Bot[]) {
  const names = bots.map((b) => b.name)
  return names.length > 1 ? `${names.slice(0, -1).join(", ")} and ${names.at(-1)}` : names[0]
}

/** The server's projects, read again soon while one clones and now and then otherwise. */
function useProjectList(host: HostConnection | undefined, offered: boolean, key: string) {
  const [held, setHeld] = useState<{ key: string; projects?: HostProject[]; failed?: boolean }>()
  const [round, setRound] = useState(0)
  const mine = held?.key === key ? held : undefined
  const cloning = Boolean(mine?.projects?.some((p) => p.status === "cloning"))
  useEffect(() => {
    if (!host || !offered) return
    const controller = new AbortController()
    listProjects(
      host,
      AbortSignal.any([controller.signal, AbortSignal.timeout(READ_TIMEOUT_MS)]),
    ).then(
      (projects) => !controller.signal.aborted && setHeld({ key, projects }),
      // A failed read keeps what the screen already shows.
      () =>
        !controller.signal.aborted &&
        setHeld((was) => ({
          key,
          projects: was?.key === key ? was.projects : undefined,
          failed: true,
        })),
    )
    return () => controller.abort()
  }, [host, offered, key, round])
  useEffect(() => {
    if (!host || !offered) return
    const timer = setTimeout(() => setRound((n) => n + 1), cloning ? CLONING_MS : LIST_MS)
    return () => clearTimeout(timer)
  }, [host, offered, cloning, round])
  return {
    projects: mine?.projects,
    failed: Boolean(mine?.failed),
    reread: () => setRound((n) => n + 1),
  }
}

/**
 * The pull requests of the sessions a board draws, in one read: those still open, and those that
 * changed within Done's week. A session the host couldn't answer for keeps what this device holds.
 */
function useSessionPrs(
  host: HostConnection | undefined,
  offered: boolean,
  sessions: Conversation[],
  now: number,
) {
  const ids = sessions
    .filter((c) => !c.resolvedAt || now - c.updatedAt < DONE_WINDOW_MS)
    .map((c) => c.hermesSessionId)
    .sort()
  const asked = ids.join("\n")
  const [held, setHeld] = useState<Record<string, PullRequest[]>>({})
  const [round, setRound] = useState(0)
  useEffect(() => {
    if (!host || !offered || !asked) return
    const controller = new AbortController()
    const read = () =>
      readSessionPrs(
        host,
        asked.split("\n"),
        AbortSignal.any([controller.signal, AbortSignal.timeout(READ_TIMEOUT_MS)]),
      ).then(
        (prs) => !controller.signal.aborted && setHeld((was) => ({ ...was, ...prs })),
        () => {},
      )
    void read()
    const timer = setInterval(() => void read(), PRS_MS)
    return () => {
      controller.abort()
      clearInterval(timer)
    }
  }, [host, offered, asked, round])
  return { held, reread: () => setRound((n) => n + 1) }
}

/** A read of the host's, asked once per key while its feature is offered. */
function useHostRead<T>(
  host: HostConnection | undefined,
  offered: boolean,
  read: (host: HostConnection, signal: AbortSignal) => Promise<T>,
  key: string,
) {
  const [held, setHeld] = useState<{ key: string; value?: T; failed?: boolean }>()
  const ask = useEffectEvent((h: HostConnection, signal: AbortSignal) => read(h, signal))
  useEffect(() => {
    if (!host || !offered) return
    const controller = new AbortController()
    ask(host, AbortSignal.any([controller.signal, AbortSignal.timeout(READ_TIMEOUT_MS)])).then(
      (value) => !controller.signal.aborted && setHeld({ key, value }),
      () => !controller.signal.aborted && setHeld({ key, failed: true }),
    )
    return () => controller.abort()
  }, [host, offered, key])
  const mine = held?.key === key ? held : undefined
  return { value: mine?.value, failed: Boolean(mine?.failed) }
}
