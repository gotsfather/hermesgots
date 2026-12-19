/**
 * Threads, as Detail 3 draws it: one bot's side chats, rooms and coding sessions. Today groups them
 * by what they need from you and adds the routines still to run; All is today's list by date, with
 * today's pills plus Code and the pins in a band of their own. With nothing for today the list opens on
 * All with no switch. Finding a thread by its words is the header's search, not this list's. Hold a
 * row to select, open one to see a session waiting on you, resolved, or read-only.
 */
import {
  ArchiveIcon,
  ArrowLeftIcon,
  BellOffIcon,
  CheckCheckIcon,
  CodeXmlIcon,
  EllipsisIcon,
  FolderIcon,
  HistoryIcon,
  MessageCircleIcon,
  PencilIcon,
  PinIcon,
  PlusIcon,
  Trash2Icon,
  XIcon,
  type LucideIcon,
} from "lucide-react"
import { useRef, useState, type ReactNode, type Ref } from "react"

import { SearchField } from "@/components/search-field"
import type { Connection } from "@/chat-next/api"
import { stage, type Staged } from "@/chat-next/attach"
import { pickMarks, pickToken, withPick } from "@/chat-next/pick-token"
import type { Mention } from "@/lib/mention-marker"
import { DEFAULT_MODE, MODE_WORDS, type SessionMode } from "@/lib/session-work"
import { PIN_FULL, PIN_LIMIT } from "@/lib/threads"
import { cn } from "@/lib/utils"
import { usePicks } from "@/screens/use-picks"
import { BOTS } from "./bots"
import { AskedCard } from "./asked-card"
import { askedReceipt } from "./chat-seed"
import { QuestionCard } from "./docked-cards"
import { BotText, MyBubble, WorkRow } from "./chat-parts"
import { WorkAside, WorkList } from "./code-parts"
import { Hub, Toast } from "./hub"
import { INPUT, PillButton } from "./page-frame"
import { ModeBadge } from "./mode-badge"
import { OptionsMenu } from "./options-menu"
import { PickMenu } from "./pick-menu"
import { HOME_ORDER, PROJECTS_ON_HOST } from "./projects-data"
import { AskOnce, BottomSheet, PlusSheet, ProjectSheet, SheetRow } from "./sheets"
import { useDevice, type Device } from "./responsive"
import { ThreadSlide, ViewSwitch } from "./sidebar"
import { StartBox, StartSend } from "./start-box"
import { ThinkingChip, ThinkingPicker } from "./thinking-chip"
import type { Thinking } from "@/lib/thinking-level"
import { ThreadRow } from "./thread-row"
import {
  DONE_SHOWN,
  LATER_TODAY,
  PILLS,
  THREADS,
  dateGroup,
  pillFilter,
  todayGroups,
  todayIsEmpty,
  type LaterRow,
  type Pill,
  type Thread,
} from "./threads-data"

export type ThreadsStart =
  | "today"
  | "all"
  | "archived"
  | "search"
  | "select"
  | "menu"
  | "pinfull"
  | "empty"
  | "waiting"
  | "resolved"
  | "readonly"
  | "sending"
  | "code"
  | "work"

const hermes = BOTS[0]

/** What the list does with a reader's marks. Each answers the sentence to say, if any. */
export interface ThreadMarks {
  pin: (t: Thread) => string | void | Promise<string | void>
  mute: (t: Thread) => void | Promise<void>
  rename: (t: Thread, title: string) => string | void | Promise<string | void>
  archive: (ids: string[], archived: boolean) => string | void | Promise<string | void>
  resolve: (ids: string[]) => string | void | Promise<string | void>
  remove: (ids: string[]) => string | void | Promise<string | void>
}

export interface ThreadsListProps {
  botName: string
  /** The bot whose skills and threads the composer's `/` and `@` menus read. */
  botId?: string
  /** The host connection the composer's skill list is read from. */
  connection?: Connection
  rows: Thread[]
  later: LaterRow[]
  /** Today's date, as the Today view heads it. */
  today: string
  marks: ThreadMarks
  onOpen: (t: Thread) => void
  onLater?: (r: LaterRow) => void
  /** The box under the list: its first message starts a thread. */
  onNew: (text: string, extra?: ThreadsSend) => void
  /** The box's mic: a new thread opens with the mic on. */
  onStartWith?: (how: "talk", text: string) => void
  /** Says a sentence in passing; without it the list draws its own toast. */
  say?: (text: string) => void
  /** Threads just deleted, so a screen showing one of them can leave it. */
  onRemoved?: (ids: string[]) => void
  /** Where the host runs code sessions: adds the choice and the project chip. */
  code?: {
    projects?: { id: string; name: string }[]
    failed?: boolean
    project?: { id: string; name: string }
    onProject: (project: { id: string; name: string }) => void
    onProjects?: () => void
    onStart: (text: string, extra?: ThreadsSend) => void
  }
  /** The choice a story opens on. */
  initialChoice?: string
  /** Whether the list is the page open now: opening it again starts on Thread. */
  shown?: boolean
  /** The moment a story opens on. */
  start?: ThreadsStart
  /** Thinking level control beside +; defaults to ThinkingChip when connected to a host. */
  thinking?: ReactNode
}

/** Files, mentions and mode sent with the box's first message. */
export interface ThreadsSend {
  files?: File[]
  mentions?: Mention[]
  /** The project a code session starts in, for the new thread's header. */
  projectName?: string
  /** The mode a new code session starts in. */
  mode?: SessionMode
}

/** The list's parts, for a hub to draw: the list, the box or selection bar, and the sheets over it. */
export function useThreadsList({
  botName,
  botId,
  connection,
  rows,
  later,
  today,
  marks,
  onOpen,
  onLater,
  onNew,
  onStartWith,
  code,
  initialChoice,
  say,
  onRemoved,
  shown = true,
  start = "today",
  thinking,
}: ThreadsListProps) {
  const [pickingCode, setPickingCode] = useState(false)
  const projectChip = useRef<HTMLButtonElement>(null)
  const plusAnchor = useRef<HTMLButtonElement>(null)
  const [plus, setPlus] = useState(false)
  const [staged, setStaged] = useState<Staged[]>([])
  const [mentions, setMentions] = useState<Mention[]>([])
  const [mode, setMode] = useState<SessionMode>(DEFAULT_MODE)
  const threadChoices = [
    { id: "thread", label: "Thread", icon: MessageCircleIcon },
    ...(code ? [{ id: "code", label: "Code session", icon: CodeXmlIcon, target: true }] : []),
  ]
  // Threads always opens on Thread: the list stays mounted across pages, so returning to it
  // resets the choice and clears a Code session whose project chip was reset away. A story may
  // open on Code session.
  const [choice, setChoice] = useState(initialChoice ?? "thread")
  const [seenShown, setSeenShown] = useState(shown)
  if (seenShown !== shown) {
    setSeenShown(shown)
    if (shown) {
      setChoice("thread")
      setPlus(false)
      setMode(DEFAULT_MODE)
    }
  }
  const codeOn = choice === "code" && Boolean(code)
  const [asking, setAsking] = useState("")
  const [view, setView] = useState<"today" | "all">(
    start === "today" || start === "empty" || start === "sending" ? "today" : "all",
  )
  const [pill, setPill] = useState<Pill>(start === "archived" ? "Archived" : "All")
  const pickPill = (next: Pill) => setPill(next)
  // Search opens from the header's magnifier, over the list, as the Threads board draws it.
  const [searching, setSearching] = useState(start === "search")
  const [query, setQuery] = useState(start === "search" ? "quote" : "")
  const [picked, setPicked] = useState<string[]>(start === "select" ? ["dent", "school"] : [])
  const [menu, setMenu] = useState(start === "menu" ? "car" : start === "pinfull" ? "budget" : "")
  /** Rows the menu shows above its own, for the screen that opened it: a session's Finish. */
  const [menuExtra, setMenuExtra] = useState<MenuExtra[]>()
  /** The … or Options button the menu opened from, which a desktop's menu hangs from. */
  const menuFrom = useRef<HTMLElement | null>(null)
  const optionsButton = useRef<HTMLButtonElement>(null)
  const [renaming, setRenaming] = useState("")
  const [text, setText] = useState(
    start === "sending"
      ? "Find a plumber for the dripping tap"
      : start === "code"
        ? "Make the drawer slide smoother"
        : "",
  )
  const [toast, setToast] = useState(start === "pinfull" ? PIN_FULL : "")
  const tell = (said: string | void) => {
    if (!said) return
    if (say) say(said)
    else setToast(said)
  }
  const token = pickToken(text)
  const { picks, skillNames } = usePicks(botId ?? "hermes", connection, token)
  const fieldMarks = pickMarks(
    text,
    skillNames,
    mentions.map((one) => one.name),
  )
  const addFiles = (picked: File[]) => {
    setPlus(false)
    const next = stage(staged, picked)
    setStaged(next.staged)
    for (const refusal of next.refusals) tell(refusal)
  }
  const addKey = (sign: "/" | "@") => {
    setPlus(false)
    setText(text && !/\s$/.test(text) ? `${text} ${sign}` : `${text}${sign}`)
  }
  const pickMenu =
    picks && token ? (
      <PickMenu
        label={picks.label}
        items={picks.items}
        note={picks.note}
        onPick={(item) => {
          setText(withPick(text, token, item.name))
          const mention = item.mention
          if (mention)
            setMentions((was) => [...was.filter((one) => one.id !== mention.id), mention])
        }}
      />
    ) : null
  // Rows another device removed leave the selection too.
  const live = picked.filter((id) => rows.some((r) => r.id === id))
  // With nothing for today, the list opens on All and there's nothing to switch to.
  const todayEmpty = todayIsEmpty(rows, later)
  const shownView = todayEmpty ? "all" : view
  const q = query.trim().toLowerCase()
  const found = q
    ? rows.filter(
        (t) =>
          !t.archived && (t.title.toLowerCase().includes(q) || t.line.toLowerCase().includes(q)),
      )
    : []
  const closeSearch = () => {
    setSearching(false)
    setQuery("")
  }
  const selecting = live.length > 0
  const tap = (t: Thread) =>
    selecting
      ? setPicked((p) => (p.includes(t.id) ? p.filter((x) => x !== t.id) : [...p, t.id]))
      : onOpen(t)
  const hold = (t: Thread) => setPicked((p) => (p.includes(t.id) ? p : [...p, t.id]))

  const pickedRows = rows.filter((r) => live.includes(r.id))
  const done = () => setPicked([])
  const dock = selecting ? (
    <div
      role="toolbar"
      aria-label={`${live.length} selected`}
      className="mx-3 flex items-center gap-1 rounded-3xl bg-popover p-2 shadow-lg ring-1 ring-border"
    >
      <button
        type="button"
        aria-label="Stop selecting"
        onClick={done}
        className="inline-flex size-11 items-center justify-center rounded-full hover:bg-accent"
      >
        <XIcon className="size-5" />
      </button>
      <span className="flex-1 text-sm font-semibold whitespace-nowrap">{live.length} selected</span>
      {live.length === 1 && (
        <ActionButton
          ref={optionsButton}
          icon={EllipsisIcon}
          label="Options"
          haspopup
          onClick={() => {
            menuFrom.current = optionsButton.current
            setMenuExtra(undefined)
            setMenu(menu ? "" : live[0])
          }}
        />
      )}
      <ActionButton
        icon={ArchiveIcon}
        label={pickedRows.every((r) => r.archived) ? "Unarchive" : "Archive"}
        onClick={async () => {
          const archived = !pickedRows.every((r) => r.archived)
          done()
          tell(await marks.archive(live, archived))
        }}
      />
      <ActionButton
        icon={CheckCheckIcon}
        label="Resolve"
        disabled={!pickedRows.every((r) => r.kind === "session" && r.state !== "resolved")}
        onClick={async () => {
          done()
          tell(await marks.resolve(live))
        }}
      />
      <ActionButton icon={Trash2Icon} label="Delete" danger onClick={() => setAsking("picked")} />
    </div>
  ) : (
    <StartBox
      choices={threadChoices}
      value={codeOn ? "code" : "thread"}
      onChoice={setChoice}
      text={text}
      onText={setText}
      files={
        staged.length
          ? staged.map(({ id, file }) => ({
              name: file.name,
              onRemove: () => setStaged((now) => now.filter((one) => one.id !== id)),
            }))
          : undefined
      }
      ready={staged.length > 0}
      marks={fieldMarks}
      menu={pickMenu}
      onSend={() => {
        const words = text.trim()
        const files = staged.map((one) => one.file)
        if (!words && !files.length) return
        const named = mentions.filter((one) => words.includes(`@${one.name}`))
        const extra: ThreadsSend = {
          ...(files.length ? { files } : {}),
          ...(named.length ? { mentions: named } : {}),
        }
        if (codeOn) {
          code?.onStart(words, { ...extra, projectName: code?.project?.name, mode })
          setChoice("thread")
          setMode(DEFAULT_MODE)
        } else onNew(words, extra)
        setText("")
        setStaged([])
        setMentions([])
      }}
      placeholder={codeOn ? "What should it do?" : `Start a new thread with ${botName}`}
      label={codeOn ? "Start a code session" : `Start a new thread with ${botName}`}
      target={
        code ? (
          <StartBox.Target
            buttonRef={projectChip}
            icon={FolderIcon}
            name={code.project?.name ?? "Choose a project"}
            label={`Project: ${code.project?.name ?? "Choose a project"}`}
            onClick={() => setPickingCode(true)}
          />
        ) : undefined
      }
      before={
        <>
          <button
            ref={plusAnchor}
            type="button"
            aria-label={
              codeOn
                ? `Add a photo, file or skill. Mode: ${MODE_WORDS[mode]}`
                : "Add a photo, file or skill"
            }
            aria-haspopup="dialog"
            aria-expanded={plus}
            onClick={() => setPlus((open) => !open)}
            className="relative inline-flex size-11 shrink-0 items-center justify-center rounded-full text-muted-foreground hover:bg-accent"
          >
            <PlusIcon className="size-5" />
            {codeOn && <ModeBadge mode={mode} />}
          </button>
          {(thinking ??
            (connection && (
              <ThinkingChip server={connection.server} apiKey={connection.key} />
            ))) && (
            <span className="mr-1 -ml-1.5 flex shrink-0 items-center">
              {thinking ??
                (connection && <ThinkingChip server={connection.server} apiKey={connection.key} />)}
            </span>
          )}
        </>
      }
      onTalk={
        onStartWith
          ? () => {
              onStartWith("talk", text)
              setText("")
            }
          : undefined
      }
      after={(typed) => <StartSend typed={typed} />}
    />
  )
  // A selection of rooms only is disbanded, as one room's Options asks; anything else is deleted.
  const allRooms = pickedRows.length > 0 && pickedRows.every((r) => r.kind === "room")
  const pickedAsk = allRooms
    ? {
        title:
          pickedRows.length === 1 ? "Disband this room?" : `Disband ${pickedRows.length} rooms?`,
        body: "Every bot in it leaves, and its messages go. This can’t be undone.",
        yes: "Disband",
      }
    : {
        title: live.length === 1 ? "Delete 1 thread?" : `Delete ${live.length} threads?`,
        body: pickedRows.some((r) => r.kind === "room")
          ? "Rooms in it are disbanded. This can’t be undone."
          : "This can’t be undone.",
        yes: "Delete",
      }
  const menuRow = rows.find((r) => r.id === menu)
  const renameRow = rows.find((r) => r.id === renaming)
  const askingRow = rows.find((r) => r.id === asking)
  const over = (
    <>
      {plus && (
        <PlusSheet
          botName={botName}
          anchor={plusAnchor}
          onClose={() => setPlus(false)}
          onFiles={addFiles}
          onKey={addKey}
          mode={
            codeOn
              ? {
                  value: mode,
                  saving: false,
                  onChange: async (next) => {
                    setMode(next)
                    return true
                  },
                }
              : undefined
          }
        />
      )}
      {pickingCode && code && (
        <ProjectSheet
          anchor={projectChip}
          projects={code.projects}
          failed={code.failed}
          onPick={(p) => {
            code.onProject(p)
            setPickingCode(false)
          }}
          onProjects={
            code.onProjects
              ? () => {
                  setPickingCode(false)
                  code.onProjects?.()
                }
              : undefined
          }
          onClose={() => setPickingCode(false)}
        />
      )}
      {menuRow && (
        <OptionsMenu
          label="Thread options"
          title={menuRow.title}
          anchor={menuFrom}
          onClose={() => setMenu("")}
        >
          {menuExtra?.map((extra) => (
            <SheetRow
              key={extra.title}
              icon={extra.icon}
              title={extra.title}
              onClick={() => {
                setMenu("")
                extra.onClick()
              }}
            />
          ))}
          <SheetRow
            icon={PinIcon}
            title={menuRow.pinned ? "Unpin" : "Pin"}
            onClick={async () => {
              setMenu("")
              done()
              tell(await marks.pin(menuRow))
            }}
          />
          <SheetRow
            icon={PencilIcon}
            title="Rename"
            onClick={() => {
              setMenu("")
              setRenaming(menuRow.id)
            }}
          />
          <SheetRow
            icon={BellOffIcon}
            title={menuRow.muted ? "Unmute notifications" : "Mute notifications"}
            onClick={async () => {
              setMenu("")
              done()
              await marks.mute(menuRow)
            }}
          />
          <SheetRow
            icon={ArchiveIcon}
            title={menuRow.archived ? "Unarchive" : "Archive"}
            onClick={async () => {
              setMenu("")
              done()
              tell(await marks.archive([menuRow.id], !menuRow.archived))
            }}
          />
          <SheetRow
            icon={Trash2Icon}
            title={menuRow.kind === "room" ? "Disband" : "Delete"}
            danger
            onClick={() => {
              setMenu("")
              setAsking(menuRow.id)
            }}
          />
        </OptionsMenu>
      )}
      {renameRow && (
        <RenameSheet
          title={renameRow.title}
          onClose={() => setRenaming("")}
          onSave={async (title) => {
            setRenaming("")
            done()
            tell(await marks.rename(renameRow, title))
          }}
        />
      )}
      {asking === "picked" && (
        <AskOnce
          title={pickedAsk.title}
          body={pickedAsk.body}
          yes={pickedAsk.yes}
          no="Cancel"
          onYes={async () => {
            const ids = live
            done()
            setAsking("")
            tell(await marks.remove(ids))
            onRemoved?.(ids)
          }}
          onNo={() => setAsking("")}
        />
      )}
      {askingRow && (
        <AskOnce
          title={askingRow.kind === "room" ? "Disband this room?" : `Delete “${askingRow.title}”?`}
          body={
            askingRow.kind === "room"
              ? "Every bot in it leaves, and its messages go. This can’t be undone."
              : "This can’t be undone."
          }
          yes={askingRow.kind === "room" ? "Disband" : "Delete"}
          no="Cancel"
          onYes={async () => {
            setAsking("")
            done()
            tell(await marks.remove([askingRow.id]))
            onRemoved?.([askingRow.id])
          }}
          onNo={() => setAsking("")}
        />
      )}
      {toast && <Toast>{toast}</Toast>}
    </>
  )
  const body = (
    <div className="mx-auto flex max-w-[672px] flex-col gap-3">
      {searching && !selecting && (
        <div className="flex items-center gap-1">
          <SearchField
            value={query}
            onChange={setQuery}
            label={`Search ${botName}’s threads`}
            autoFocus
            onKeyDown={(e) => e.key === "Escape" && closeSearch()}
            className="flex-1"
          />
          <button
            type="button"
            aria-label="Close search"
            onClick={closeSearch}
            className="inline-flex size-11 shrink-0 items-center justify-center rounded-full hover:bg-accent"
          >
            <XIcon className="size-5" />
          </button>
        </div>
      )}
      {searching && q ? (
        found.length ? (
          <Group title="Found" count={found.length}>
            {found.map((t) => (
              <ThreadRow
                key={t.id}
                thread={t}
                onOpen={tap}
                onHold={hold}
                selecting={selecting}
                picked={live.includes(t.id)}
              />
            ))}
          </Group>
        ) : (
          <p className="py-10 text-center text-muted-foreground">
            No threads match “{query.trim()}”
          </p>
        )
      ) : (
        <>
          {!selecting && !todayEmpty && <ViewSwitch view={shownView} onView={setView} />}
          <ThreadSlide
            view={shownView}
            today={
              <div className="flex flex-col gap-3">
                {rows.length === 0 ? (
                  <p className="py-16 text-center text-muted-foreground">
                    No threads with {botName} yet
                  </p>
                ) : (
                  <TodayView
                    rows={rows}
                    later={later}
                    today={today}
                    onOpen={tap}
                    onHold={hold}
                    onLater={onLater}
                    picked={live}
                    selecting={selecting}
                  />
                )}
              </div>
            }
            all={
              <div className="flex flex-col gap-3">
                {rows.length > 0 && <PillTabs pill={pill} onPill={pickPill} />}
                <div className="flex flex-col gap-3">
                  {rows.length === 0 ? (
                    <p className="py-16 text-center text-muted-foreground">
                      No threads with {botName} yet
                    </p>
                  ) : (
                    <AllView
                      rows={rows}
                      pill={pill}
                      picked={live}
                      selecting={selecting}
                      onOpen={tap}
                      onHold={hold}
                    />
                  )}
                </div>
              </div>
            }
          />
        </>
      )}
    </div>
  )
  return {
    body,
    dock,
    over,
    /** The header's search, while this list shows: a field over it for this bot's threads. */
    search: () => {
      setPicked([])
      setSearching(true)
    },
    waiting: rows.filter((r) => r.state === "waiting" && !r.archived).length,
    /** Opens a thread's menu from its own screen, with any rows of that screen's above the list's. */
    openMenu: (id: string, extra?: MenuExtra[], from?: HTMLElement) => {
      menuFrom.current = from ?? null
      setMenuExtra(extra)
      setMenu((m) => (m === id ? "" : id))
    },
  }
}

/** A row a screen adds to a thread's menu. */
export interface MenuExtra {
  icon: LucideIcon
  title: string
  onClick: () => void
}

/** The live prototype: Hermes's threads on the canvas's day, every mark kept in the page. */
export function ThreadsScreen({ start = "today" }: { start?: ThreadsStart }) {
  const [rows, setRows] = useState<Thread[]>(() =>
    start === "empty"
      ? []
      : THREADS.map((t) =>
          start === "pinfull" && ["dent", "school", "gift"].includes(t.id)
            ? { ...t, pinned: true }
            : t,
        ),
  )
  const [open, setOpen] = useState<string>(
    ["waiting"].includes(start)
      ? "login"
      : ["resolved", "readonly"].includes(start)
        ? "router"
        : start === "work"
          ? "heat"
          : "",
  )
  const [thinking, setThinking] = useState<Thinking>("medium")
  // The code session choice works in a ready project on the host; the code story opens on it.
  const mockProjects = HOME_ORDER.map((id) => ({ id, name: PROJECTS_ON_HOST[id].name }))
  const change = (ids: string[], o: Partial<Thread>) =>
    setRows((rs) => rs.map((r) => (ids.includes(r.id) ? { ...r, ...o } : r)))
  const list = useThreadsList({
    botName: hermes.name,
    rows,
    later: LATER_TODAY,
    today: "Tuesday, 15 December",
    start,
    shown: !open,
    initialChoice: start === "code" ? "code" : undefined,
    thinking: <ThinkingPicker level={thinking} onPick={setThinking} />,
    code: {
      projects: mockProjects,
      project: mockProjects[0],
      onProject: () => {},
      onStart: (title) =>
        setRows((rs) => [
          {
            id: `new-${rs.length}`,
            kind: "session",
            title,
            line: "Starting",
            when: "Now",
            day: 0,
            state: "working",
          },
          ...rs,
        ]),
    },
    onStartWith: () => {},
    onOpen: (t) => setOpen(t.id),
    onNew: (title) =>
      setRows((rs) => [
        {
          id: `new-${rs.length}`,
          kind: "chat",
          title,
          line: "Thinking",
          when: "Now",
          day: 0,
          state: "working",
        },
        ...rs,
      ]),
    marks: {
      pin: (t) => {
        if (t.pinned) return change([t.id], { pinned: false })
        if (rows.filter((r) => r.pinned).length >= PIN_LIMIT) return PIN_FULL
        change([t.id], { pinned: true })
      },
      mute: (t) => change([t.id], { muted: !t.muted }),
      rename: (t, title) => change([t.id], { title }),
      archive: (ids, archived) => {
        change(
          ids,
          archived
            ? { archived, pinned: false, closedDay: 0, closedAt: Date.now() }
            : { archived, closedDay: undefined, closedAt: undefined },
        )
        if (archived) return ids.length === 1 ? "Archived" : `Archived ${ids.length}`
      },
      resolve: (ids) => change(ids, { state: "resolved", closedDay: 0, closedAt: Date.now() }),
      remove: (ids) => setRows((rs) => rs.filter((r) => !ids.includes(r.id))),
    },
  })

  if (open) {
    const t = rows.find((r) => r.id === open) ?? THREADS[0]
    return (
      <ThreadPage
        thread={t}
        mode={
          start === "resolved"
            ? "resolved"
            : start === "readonly"
              ? "readonly"
              : start === "work"
                ? "work"
                : "waiting"
        }
        onBack={() => setOpen("")}
      />
    )
  }
  return (
    <Hub
      bot={{ ...hermes, presence: "busy" }}
      others={1}
      place="threads"
      waiting={list.waiting}
      dock={list.dock}
      over={list.over}
      onSearch={list.search}
    >
      {list.body}
    </Hub>
  )
}

/** A thread's new name, in a sheet with its box. */
function RenameSheet({
  title,
  onClose,
  onSave,
}: {
  title: string
  onClose: () => void
  onSave: (title: string) => void
}) {
  const [value, setValue] = useState(title)
  const save = () => {
    const next = value.trim()
    if (next && next !== title) onSave(next)
    else onClose()
  }
  return (
    <BottomSheet label="Rename" onClose={onClose}>
      <form
        className="flex flex-col gap-3 px-1"
        onSubmit={(e) => {
          e.preventDefault()
          save()
        }}
      >
        <p className="px-1 font-semibold">Rename</p>
        <input
          aria-label="Thread name"
          autoFocus
          value={value}
          onChange={(e) => setValue(e.target.value)}
          className={INPUT}
        />
        <div className="flex justify-end gap-2">
          <PillButton size={44} onClick={onClose}>
            Cancel
          </PillButton>
          <PillButton size={44} dark onClick={save}>
            Save
          </PillButton>
        </div>
      </form>
    </BottomSheet>
  )
}

function ActionButton({
  ref,
  icon: Icon,
  label,
  disabled,
  danger,
  haspopup,
  onClick,
}: {
  ref?: Ref<HTMLButtonElement>
  icon: typeof ArchiveIcon
  label: string
  disabled?: boolean
  danger?: boolean
  /** Opens a menu, which a screen reader hears. */
  haspopup?: boolean
  onClick?: () => void
}) {
  return (
    <button
      ref={ref}
      type="button"
      aria-label={label}
      aria-haspopup={haspopup ? "menu" : undefined}
      disabled={disabled}
      onClick={onClick}
      className={cn(
        "inline-flex size-11 items-center justify-center rounded-full hover:bg-accent disabled:opacity-40",
        danger && "text-destructive-ink",
      )}
    >
      <Icon className="size-5" />
    </button>
  )
}

function Group({
  title,
  count,
  urgent,
  children,
}: {
  title: string
  count?: number
  urgent?: boolean
  children: React.ReactNode
}) {
  // An empty group says nothing the summary line doesn't: it is left out.
  if (count === 0) return null
  return (
    <section aria-label={title} className="flex flex-col gap-1">
      <h3
        className={cn(
          "px-2 pt-2 pb-1 text-[13px] font-semibold",
          urgent ? "text-info" : "text-muted-foreground",
        )}
      >
        {title}
        {count !== undefined && <span className="ml-1.5 font-normal">{count}</span>}
      </h3>
      {children}
    </section>
  )
}

function TodayView({
  rows,
  later,
  today,
  onOpen,
  onHold,
  onLater,
  picked = [],
  selecting,
}: {
  rows: Thread[]
  later: LaterRow[]
  today: string
  onOpen: (t: Thread) => void
  onHold: (t: Thread) => void
  onLater?: (r: LaterRow) => void
  picked?: string[]
  selecting?: boolean
}) {
  const row = (t: Thread) => (
    <ThreadRow
      key={t.id}
      thread={t}
      onOpen={onOpen}
      onHold={onHold}
      selecting={selecting}
      picked={picked.includes(t.id)}
    />
  )
  const { need, working, idle, done } = todayGroups(rows)
  const [allDone, setAllDone] = useState(false)
  return (
    <>
      <div className="px-2">
        <p className="text-lg font-semibold">{today}</p>
        <p className="text-sm text-muted-foreground">
          {need.length} {need.length === 1 ? "needs" : "need"} you · {working.length} working ·{" "}
          {later.length} later
        </p>
      </div>
      <Group title="Needs you" count={need.length} urgent>
        {need.map(row)}
      </Group>
      <Group title="Working" count={working.length}>
        {working.map(row)}
      </Group>
      <Group title="Idle" count={idle.length}>
        {idle.map(row)}
      </Group>
      <Group title="Later" count={later.length}>
        {later.map((r) => (
          <button
            key={r.id}
            type="button"
            onClick={() => onLater?.(r)}
            className="flex min-h-14 items-center gap-3 rounded-[18px] px-2 text-left hover:bg-accent"
          >
            <span className="inline-flex size-11 items-center justify-center rounded-2xl bg-muted text-muted-foreground">
              <HistoryIcon className="size-5" aria-hidden />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block font-medium">{r.title}</span>
              <span className="block text-sm text-muted-foreground">{r.line}</span>
            </span>
            <span className="text-sm font-medium text-muted-foreground">{r.time}</span>
          </button>
        ))}
      </Group>
      <Group title="Done" count={done.length}>
        {(allDone ? done : done.slice(0, DONE_SHOWN)).map(row)}
        {done.length > DONE_SHOWN && (
          <button
            type="button"
            aria-expanded={allDone}
            onClick={() => setAllDone(!allDone)}
            className="mx-2 h-11 rounded-full text-sm font-medium whitespace-nowrap text-muted-foreground hover:bg-accent"
          >
            {allDone ? "Show less" : "Show more"}
          </button>
        )}
      </Group>
    </>
  )
}

interface AllViewProps {
  rows: Thread[]
  pill: Pill
  picked: string[]
  selecting: boolean
  onOpen: (t: Thread) => void
  onHold: (t: Thread) => void
}

function PillTabs({ pill, onPill }: { pill: Pill; onPill: (p: Pill) => void }) {
  return (
    <div
      role="tablist"
      aria-label="Filter threads"
      className="-mx-4 flex gap-2 overflow-x-auto px-4"
    >
      {PILLS.map((p) => (
        <button
          key={p}
          type="button"
          role="tab"
          aria-selected={pill === p}
          onClick={() => onPill(p)}
          className={cn(
            "h-11 shrink-0 rounded-full px-3.5 text-sm",
            pill === p
              ? "bg-foreground font-semibold text-background"
              : "bg-muted font-medium text-muted-foreground",
          )}
        >
          {p}
        </button>
      ))}
    </div>
  )
}

function AllView({ rows, pill, picked, selecting, onOpen, onHold }: AllViewProps) {
  const shown = rows.filter(pillFilter(pill))
  const pins = pill !== "All" ? [] : shown.filter((t) => t.pinned)
  const rest = shown.filter((t) => !pins.includes(t))
  const groupOf = (t: Thread) => t.group ?? dateGroup(t.day)
  const groups = [...new Set(rest.map(groupOf))]
  const row = (t: Thread) => (
    <ThreadRow
      key={t.id}
      thread={t}
      onOpen={onOpen}
      onHold={onHold}
      selecting={selecting}
      picked={picked.includes(t.id)}
    />
  )
  return (
    <>
      {pins.length > 0 && (
        <section aria-label="Pinned" className="rounded-[22px] bg-muted/50 p-1">
          <h3 className="flex items-center gap-1.5 px-2 pt-1.5 text-[13px] font-semibold text-muted-foreground">
            <PinIcon className="size-3.5" aria-hidden /> Pinned{" "}
            <span className="font-normal">
              {pins.length} of {PIN_LIMIT}
            </span>
          </h3>
          {pins.map(row)}
        </section>
      )}
      {shown.length === 0 && (
        <p className="py-10 text-center text-muted-foreground">Nothing under {pill}</p>
      )}
      {groups.map((g) => (
        <Group key={g} title={g}>
          {rest.filter((t) => groupOf(t) === g).map(row)}
        </Group>
      ))}
    </>
  )
}

/** A resolved session's card where the box was: today's words, and Reopen. */
export function ResolvedCard({ onReopen }: { onReopen?: () => void }) {
  return (
    <div className="mx-3 flex items-center justify-between gap-3 rounded-3xl bg-muted p-4">
      <p className="text-sm">This session is resolved.</p>
      <button
        type="button"
        onClick={onReopen}
        className="h-11 shrink-0 rounded-full bg-background px-4 font-semibold whitespace-nowrap shadow-sm"
      >
        Reopen
      </button>
    </div>
  )
}

/** In the box's place while a session can't take another turn, with the host's reason. */
export function ReadOnlyCard({ reason }: { reason: string }) {
  return (
    <div className="mx-3 rounded-3xl bg-muted p-4 text-sm">
      <p className="font-medium">This session is read-only.</p>
      <p className="text-muted-foreground">{reason}</p>
    </div>
  )
}

/**
 * One thread opened: a session waiting on you, today's resolved and read-only cards, or a thread at
 * work with its steps and sub-agents beside it on a tablet or desktop.
 */
function ThreadPage({
  thread,
  mode,
  onBack,
}: {
  thread: Thread
  mode: "waiting" | "resolved" | "readonly" | "work"
  onBack: () => void
}) {
  const device = useDevice()
  const [page, setPage] = useState(1)
  const [picks, setPicks] = useState(["Lint", "Tests"])
  const [answer, setAnswer] = useState<ReturnType<typeof askedReceipt> | null>(null)
  const card =
    mode === "resolved" ? (
      <ResolvedCard />
    ) : mode === "readonly" ? (
      <ReadOnlyCard reason="It was closed on Hermes’s host, so it can’t take another turn." />
    ) : page === 1 ? (
      <QuestionCard
        botName="Hermes"
        page={1}
        pages={2}
        question="Which checks should run on it?"
        choices={["Lint", "Tests", "Build"]}
        multi
        picked={picks}
        onPick={(c) => setPicks((p) => (p.includes(c) ? p.filter((x) => x !== c) : [...p, c]))}
        onNext={() => setPage(2)}
      />
    ) : page === 2 ? (
      <QuestionCard
        botName="Hermes"
        page={2}
        pages={2}
        question="Open it as a draft?"
        choices={["Yes, as a draft", "No, ready for review"]}
        onPick={(c) => {
          setAnswer(askedReceipt(picks, c))
          setPage(3)
        }}
      />
    ) : null
  return (
    <Hub
      bot={{ ...hermes, presence: mode === "waiting" ? "waiting" : "idle" }}
      place="threads"
      bare
      dock={card}
      aside={mode === "work" && device !== "phone" && <HeatWork device={device} />}
    >
      <div className="mx-auto flex max-w-[672px] flex-col gap-4">
        <div className="flex items-center gap-2">
          <button
            type="button"
            aria-label="Back to threads"
            onClick={onBack}
            className="inline-flex size-11 items-center justify-center rounded-full hover:bg-accent"
          >
            <ArrowLeftIcon className="size-5" />
          </button>
          <div className="min-w-0">
            <h2 className="truncate font-semibold">{thread.title}</h2>
            <p className="truncate text-xs text-muted-foreground">
              {[thread.project, mode === "waiting" ? thread.reason : null]
                .filter(Boolean)
                .join(" · ")}
            </p>
          </div>
        </div>
        {mode === "work" ? (
          <>
            <MyBubble text="Get three quotes for a heat pump for the house" botName="Hermes" />
            <WorkRow
              title="Working"
              steps={[
                { kind: "web", t: "Searched the web", input: "heat pump installers near me" },
                { kind: "other", t: "Started 2 sub-agents" },
              ]}
            />
            <BotText text="Two sub-agents are asking installers. I’ll put the quotes side by side." />
          </>
        ) : (
          <>
            <MyBubble
              text={
                mode === "waiting"
                  ? "Fix the login bug and open a pull request"
                  : "Check the router for a firmware update"
              }
              botName="Hermes"
            />
            <WorkRow
              title={mode === "waiting" ? "Ran a command, editing 2 files" : "Worked for 6s"}
              sub={mode === "waiting" ? undefined : "2 steps"}
              done={mode !== "waiting"}
              steps={
                mode === "waiting"
                  ? [
                      {
                        kind: "command",
                        t: "Ran a command",
                        input: "git switch -c fix/login",
                        output: ["Switched to a new branch 'fix/login'"],
                        exit: 0,
                      },
                      {
                        kind: "edit",
                        t: "Editing 2 files",
                        input: "src/server/cookies.ts",
                        added: 9,
                        removed: 0,
                        running: true,
                      },
                    ]
                  : [
                      {
                        kind: "command",
                        t: "Ran a command",
                        input: "ssh router cat /etc/version",
                        output: ["3.4.12"],
                        exit: 0,
                      },
                      {
                        kind: "web",
                        t: "Searched the web",
                        input: "router firmware 3.4 latest release",
                      },
                    ]
              }
            />
            <BotText
              text={mode === "waiting" ? thread.line : "Nothing to update. Closed with no changes."}
            />
          </>
        )}
        {answer && (
          <>
            <AskedCard bot={hermes} model={answer} />
            <BotText text="Done. The pull request is open, and the checks you picked are running." />
          </>
        )}
      </div>
    </Hub>
  )
}

/** The work beside the heat pump thread: its steps and the sub-agents asking installers. */
function HeatWork({ device }: { device: Device }) {
  return (
    <WorkAside device={device}>
      <WorkList
        steps={[
          { t: "Find installers near the house", kind: "done" },
          { t: "Ask three for a quote", kind: "doing" },
          { t: "Put the quotes side by side", kind: "todo" },
        ]}
        helpers={["Ask Warmte Direct for a quote", "Ask Klimaat Plus for a quote"]}
      />
    </WorkAside>
  )
}
