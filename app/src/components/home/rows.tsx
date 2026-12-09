/**
 * Home's rows: an agent, a project folder, a chat and a session, all drawn as the tree's own
 * controls rather than as a list's rows.
 *
 * An agent and a folder each answer two presses, so each is a row with a link and a trailing fold
 * button — the shape no single `ItemRow` can be, since a button may not stand inside one. A chat and
 * a session have one press, so they are `ItemRow`s: the title at the start, and at the end either the
 * last activity or, where there is news, the dot in its place.
 */
import { ChevronDownIcon, CodeXmlIcon, FolderKanbanIcon, HomeIcon, MessageCircleIcon } from "lucide-react"
import { Link } from "react-router"

import { ItemRow, RowMark } from "@/components/item-list"
import { UnreadNews } from "@/components/unread-dot"
import { botMainPath } from "@/lib/bot-tabs"
import { chatAge, type BotListRow } from "@/lib/chat-list"
import { sessionNeeds, sessionUnread, threadUnread, type HomeAgent, type HomeFolder } from "@/lib/home-tree"
import { HOME_STATE } from "@/lib/home-open"
import { lastActivityAt, type ReadPoint } from "@/lib/session-work"
import { cn } from "@/lib/utils"

const ROW =
  "-mx-2 flex min-h-14 w-[calc(100%+1rem)] items-center gap-3 rounded-2xl px-2 py-2 text-left outline-none hover:bg-muted/60 focus-visible:ring-2 focus-visible:ring-ring"

const FOLD =
  "flex size-11 shrink-0 items-center justify-center rounded-2xl text-muted-foreground outline-none hover:bg-muted hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring"

/** What a row reads of this device's clocks: how old it is, and how far it has been read. */
export interface RowClocks {
  now: number
  readPoint: ReadPoint
}

/** The row of one agent: a press onto its Main, and an arrow that unfolds its work. */
export function AgentRow({
  agent,
  mainId,
  open,
  onToggle,
  clocks,
  projectOpen,
  onProject,
  selected,
  selectedId,
  replace,
}: {
  agent: HomeAgent
  /** The bot's Main, where this device holds one; its own door where it doesn't. */
  mainId?: string
  open: boolean
  onToggle: () => void
  clocks: RowClocks
  /** Whether a project of this agent's is unfolded, by its key. */
  projectOpen: (key: string) => boolean
  onProject: (key: string) => void
  /** Whether this agent's Main is the row the lane holds open. */
  selected?: boolean
  /** The row the lane holds open among this agent's work, by its id: a chat, a session or a project. */
  selectedId?: string
  /** Whether the press takes the place of the item already beside Home, rather than stepping onto it. */
  replace?: boolean
}) {
  const panel = `home-agent-${agent.bot.id}`
  return (
    <li>
      <div className="flex items-center gap-1">
        <Link
          to={mainId ? `/c/${mainId}` : botMainPath(agent.bot.id)}
          state={HOME_STATE}
          replace={replace}
          aria-current={selected ? "page" : undefined}
          className={ROW}
        >
          <RowMark
            icon={<HomeIcon />}
            botId={agent.bot.botId}
            botName={agent.label}
            className="mt-0"
          />
          <span className="min-w-0 flex-1 truncate font-medium">{agent.label}</span>
          {agent.unread > 0 && <UnreadNews />}
        </Link>
        <button
          type="button"
          className={FOLD}
          aria-expanded={open}
          aria-controls={panel}
          aria-label={`${open ? "Collapse" : "Expand"} ${agent.label}`}
          onClick={onToggle}
        >
          <ChevronDownIcon
            className={cn("size-5 transition-transform", open && "rotate-180")}
            aria-hidden
          />
        </button>
      </div>
      {open && (
        <div id={panel} data-slot="home-agent-body" className="flex flex-col gap-1 pb-2 pl-3">
          <AgentBody
            agent={agent}
            clocks={clocks}
            projectOpen={projectOpen}
            onProject={onProject}
            selectedId={selectedId}
            replace={replace}
          />
        </div>
      )}
    </li>
  )
}

/** What an open agent holds: its projects first, alphabetical, then its chats by recent activity. */
function AgentBody({
  agent,
  clocks,
  projectOpen,
  onProject,
  selectedId,
  replace,
}: {
  agent: HomeAgent
  clocks: RowClocks
  projectOpen: (key: string) => boolean
  onProject: (key: string) => void
  selectedId?: string
  replace?: boolean
}) {
  if (!agent.projects.length && !agent.threads.length)
    return <p className="px-1 py-2 text-sm text-muted-foreground">Nothing here yet.</p>
  return (
    <>
      {agent.projects.length > 0 && (
        <ul data-slot="home-folders" className="flex flex-col">
          {agent.projects.map((folder) => (
            <FolderRow
              key={folder.key}
              agent={agent}
              folder={folder}
              open={projectOpen(folder.key)}
              onToggle={() => onProject(folder.key)}
              clocks={clocks}
              selected={selectedId === `${agent.bot.id}/${folder.project.id}`}
              selectedId={selectedId}
              replace={replace}
            />
          ))}
        </ul>
      )}
      {agent.threads.length > 0 && (
        <ul data-slot="home-threads" className="flex flex-col">
          {agent.threads.map((row) => (
            <li key={row.id}>
              <ChatRow
                row={row}
                clocks={clocks}
                selected={selectedId === row.id}
                replace={replace}
              />
            </li>
          ))}
        </ul>
      )}
    </>
  )
}

/**
 * One project: the row opens the project's page, and the arrow at its end unfolds the open sessions
 * it holds. A project with none still stands — the folder is the project, not a filter over work.
 */
function FolderRow({
  agent,
  folder,
  open,
  onToggle,
  clocks,
  selected,
  selectedId,
  replace,
}: {
  agent: HomeAgent
  folder: HomeFolder
  open: boolean
  onToggle: () => void
  clocks: RowClocks
  selected?: boolean
  selectedId?: string
  replace?: boolean
}) {
  // The panel's id is a DOM name, so it is built from the two local ids that name a folder: the key
  // itself carries the connection (and its API key), which has no place in an attribute.
  const panel = `home-folder-${agent.bot.id}-${folder.project.id}`
  return (
    <li>
      <div className="flex items-center gap-1">
        <Link
          to={`/projects/${agent.bot.id}/${folder.project.id}`}
          state={HOME_STATE}
          replace={replace}
          aria-current={selected ? "page" : undefined}
          className={ROW}
        >
          <RowMark icon={<FolderKanbanIcon />} className="mt-0" />
          <span className="min-w-0 flex-1 truncate">{folder.project.name}</span>
        </Link>
        <button
          type="button"
          className={FOLD}
          aria-expanded={open}
          aria-controls={panel}
          aria-label={`${open ? "Collapse" : "Expand"} ${folder.project.name}`}
          onClick={onToggle}
        >
          <ChevronDownIcon
            className={cn("size-5 transition-transform", open && "rotate-180")}
            aria-hidden
          />
        </button>
      </div>
      {open && (
        <div id={panel} className="pl-6">
          {folder.sessions.length ? (
            <ul data-slot="home-sessions" className="flex flex-col">
              {folder.sessions.map((row) => (
                <li key={row.c.id}>
                  <SessionRow
                    row={row}
                    clocks={clocks}
                    selected={selectedId === row.c.id}
                    replace={replace}
                  />
                </li>
              ))}
            </ul>
          ) : (
            <p className="px-1 py-2 text-sm text-muted-foreground">No open sessions.</p>
          )}
        </div>
      )}
    </li>
  )
}

/** A chat's row: its title, and the last activity — or the dot, when there is news at the end. */
function ChatRow({
  row,
  clocks,
  selected,
  replace,
}: {
  row: BotListRow
  clocks: RowClocks
  selected?: boolean
  replace?: boolean
}) {
  const unread = threadUnread(row, clocks.readPoint)
  return (
    <ItemRow
      icon={<MessageCircleIcon />}
      title={row.title}
      unread={unread}
      when={unread ? undefined : chatAge(row.latest ?? row.at, clocks.now)}
      selected={selected}
      link={{ to: `/c/${row.id}`, state: HOME_STATE, replace }}
    />
  )
}

/** A session's row, drawn as a chat's: the same title, the same end, a code mark in the disc. */
function SessionRow({
  row,
  clocks,
  selected,
  replace,
}: {
  row: HomeFolder["sessions"][number]
  clocks: RowClocks
  selected?: boolean
  replace?: boolean
}) {
  const unread = sessionUnread(row, clocks.readPoint)
  return (
    <ItemRow
      icon={<CodeXmlIcon />}
      title={row.c.title}
      unread={unread}
      when={unread ? undefined : chatAge(lastActivityAt(row.c), clocks.now)}
      unreadTone={sessionNeeds(row) ? "warning" : undefined}
      selected={selected}
      link={{ to: `/c/${row.c.id}`, state: HOME_STATE, replace }}
    />
  )
}
