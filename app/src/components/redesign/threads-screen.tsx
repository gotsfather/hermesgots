/**
 * Threads, as Detail 3 draws it: one bot's side chats, rooms and coding sessions. Today groups them
 * by what they need from you and adds the routines still to run; All is today's list by date, with
 * today's pills plus Code and the pins in a band of their own. Hold a row to select, open one to see
 * a session waiting on you, resolved, or read-only.
 */
import {
  ArchiveIcon,
  ArrowLeftIcon,
  BellOffIcon,
  CheckCheckIcon,
  HistoryIcon,
  PencilIcon,
  PinIcon,
  Trash2Icon,
  XIcon,
} from "lucide-react"
import { useState } from "react"

import { SearchField } from "@/components/search-field"
import { cn } from "@/lib/utils"
import { BOTS } from "./bots"
import { Composer } from "./composer"
import { QuestionCard } from "./docked-cards"
import { BotText, MyBubble, WorkRow } from "./chat-parts"
import { Hub, Toast } from "./hub"
import { AskOnce, BottomSheet, SheetRow } from "./sheets"
import { ThreadRow } from "./thread-row"
import {
  LATER_TODAY,
  PILLS,
  THREADS,
  dateGroup,
  pillFilter,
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

const hermes = BOTS[0]

/** The most threads All pins, as today. */
const PIN_MOST = 5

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
  const [asking, setAsking] = useState("")
  const [view, setView] = useState<"today" | "all">(
    start === "today" || start === "empty" || start === "sending" ? "today" : "all",
  )
  const [pill, setPill] = useState<Pill>(start === "archived" ? "Archived" : "All")
  const [query, setQuery] = useState(start === "search" ? "quote" : "")
  const [picked, setPicked] = useState<string[]>(start === "select" ? ["dent", "school"] : [])
  const [menu, setMenu] = useState(start === "menu" ? "car" : start === "pinfull" ? "budget" : "")
  const [open, setOpen] = useState<string>(
    ["waiting"].includes(start)
      ? "login"
      : ["resolved", "readonly"].includes(start)
        ? "router"
        : "",
  )
  const [text, setText] = useState(start === "sending" ? "Find a plumber for the dripping tap" : "")
  const [toast, setToast] = useState(
    start === "pinfull" ? "Five pins is the most the app holds. Unpin one to make room." : "",
  )
  const selecting = picked.length > 0
  const tap = (t: Thread) =>
    selecting
      ? setPicked((p) => (p.includes(t.id) ? p.filter((x) => x !== t.id) : [...p, t.id]))
      : setOpen(t.id)

  if (open) {
    const t = rows.find((r) => r.id === open) ?? THREADS[0]
    return (
      <ThreadPage
        thread={t}
        mode={start === "resolved" ? "resolved" : start === "readonly" ? "readonly" : "waiting"}
        onBack={() => setOpen("")}
      />
    )
  }

  const pickedRows = rows.filter((r) => picked.includes(r.id))
  const dock = selecting ? (
    <div
      role="toolbar"
      aria-label={`${picked.length} selected`}
      className="mx-3 flex items-center gap-1 rounded-3xl bg-popover p-2 shadow-lg ring-1 ring-border"
    >
      <button
        type="button"
        aria-label="Stop selecting"
        onClick={() => setPicked([])}
        className="inline-flex size-11 items-center justify-center rounded-full hover:bg-accent"
      >
        <XIcon className="size-5" />
      </button>
      <span className="flex-1 text-sm font-semibold">{picked.length} selected</span>
      <ActionButton
        icon={ArchiveIcon}
        label="Archive"
        onClick={() => {
          setRows((rs) =>
            rs.map((r) => (picked.includes(r.id) ? { ...r, archived: true, pinned: false } : r)),
          )
          setPicked([])
          setToast(`Archived ${picked.length}`)
        }}
      />
      <ActionButton
        icon={CheckCheckIcon}
        label="Resolve"
        disabled={!pickedRows.every((r) => r.kind === "session")}
        onClick={() => {
          setRows((rs) => rs.map((r) => (picked.includes(r.id) ? { ...r, state: "resolved" } : r)))
          setPicked([])
        }}
      />
      <ActionButton icon={Trash2Icon} label="Delete" danger onClick={() => setAsking("picked")} />
    </div>
  ) : (
    <Composer
      botName={hermes.name}
      value={text}
      onChange={setText}
      onSend={() => {
        const thread: Thread = {
          id: `new-${rows.length}`,
          kind: "chat",
          title: text.trim(),
          line: "Thinking",
          when: "Now",
          day: 0,
          state: "working",
        }
        setRows((rs) => [thread, ...rs])
        setText("")
      }}
      placeholder="Start a new thread with Hermes"
    />
  )
  const menuRow = rows.find((r) => r.id === menu)
  const change = (id: string, o: Partial<Thread>) =>
    setRows((rs) => rs.map((r) => (r.id === id ? { ...r, ...o } : r)))
  const pin = (t: Thread) => {
    setMenu("")
    if (t.pinned) return change(t.id, { pinned: false })
    if (rows.filter((r) => r.pinned).length >= PIN_MOST)
      return setToast("Five pins is the most the app holds. Unpin one to make room.")
    change(t.id, { pinned: true })
  }
  const askingRow = rows.find((r) => r.id === asking)
  return (
    <Hub
      bot={{ ...hermes, presence: "busy" }}
      others={1}
      place="threads"
      waiting={rows.filter((r) => r.state === "waiting").length}
      dock={dock}
      over={
        <>
          {menuRow && (
            <BottomSheet label={menuRow.title} onClose={() => setMenu("")}>
              <p className="px-2 pb-1 font-semibold">{menuRow.title}</p>
              <SheetRow
                icon={PinIcon}
                title={menuRow.pinned ? "Unpin" : "Pin"}
                onClick={() => pin(menuRow)}
              />
              <SheetRow icon={PencilIcon} title="Rename" />
              <SheetRow
                icon={BellOffIcon}
                title={menuRow.muted ? "Unmute notifications" : "Mute notifications"}
                onClick={() => {
                  change(menuRow.id, { muted: !menuRow.muted })
                  setMenu("")
                }}
              />
              <SheetRow
                icon={ArchiveIcon}
                title="Archive"
                onClick={() => {
                  change(menuRow.id, { archived: true, pinned: false })
                  setMenu("")
                  setToast("Archived")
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
            </BottomSheet>
          )}
          {asking === "picked" && (
            <AskOnce
              title={`Delete ${picked.length} threads?`}
              body="This can’t be undone."
              yes="Delete"
              no="Cancel"
              onYes={() => {
                setRows((rs) => rs.filter((r) => !picked.includes(r.id)))
                setPicked([])
                setAsking("")
              }}
              onNo={() => setAsking("")}
            />
          )}
          {askingRow && (
            <AskOnce
              title={
                askingRow.kind === "room" ? "Disband this room?" : `Delete “${askingRow.title}”?`
              }
              body={
                askingRow.kind === "room"
                  ? "Every bot in it leaves, and its messages go. This can’t be undone."
                  : "This can’t be undone."
              }
              yes={askingRow.kind === "room" ? "Disband" : "Delete"}
              no="Cancel"
              onYes={() => {
                setRows((rs) => rs.filter((r) => r.id !== askingRow.id))
                setAsking("")
              }}
              onNo={() => setAsking("")}
            />
          )}
          {toast && <Toast>{toast}</Toast>}
        </>
      }
    >
      <div className="mx-auto flex max-w-[672px] flex-col gap-3">
        {!selecting && (
          <div
            role="tablist"
            aria-label="Which threads"
            className="relative grid h-13 grid-cols-2 rounded-full bg-muted p-1"
          >
            <span
              aria-hidden
              className="absolute inset-y-1 left-1 w-[calc((100%-8px)/2)] rounded-full bg-background shadow-sm transition-transform motion-reduce:transition-none"
              style={{ transform: view === "all" ? "translateX(100%)" : undefined }}
            />
            {(["today", "all"] as const).map((v) => (
              <button
                key={v}
                type="button"
                role="tab"
                aria-selected={view === v}
                onClick={() => setView(v)}
                className={cn(
                  "relative rounded-full text-sm",
                  view === v ? "font-semibold" : "font-medium text-muted-foreground",
                )}
              >
                {v === "today" ? "Today" : "All"}
              </button>
            ))}
          </div>
        )}
        {rows.length === 0 ? (
          <p className="py-16 text-center text-muted-foreground">No threads with Hermes yet</p>
        ) : view === "today" ? (
          <TodayView rows={rows} onOpen={tap} />
        ) : (
          <AllView
            rows={rows}
            pill={pill}
            onPill={setPill}
            query={query}
            onQuery={setQuery}
            picked={picked}
            selecting={selecting}
            onOpen={tap}
          />
        )}
      </div>
    </Hub>
  )
}

function ActionButton({
  icon: Icon,
  label,
  disabled,
  danger,
  onClick,
}: {
  icon: typeof ArchiveIcon
  label: string
  disabled?: boolean
  danger?: boolean
  onClick?: () => void
}) {
  return (
    <button
      type="button"
      aria-label={label}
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
  return (
    <section aria-label={title} className="flex flex-col">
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

function TodayView({ rows, onOpen }: { rows: Thread[]; onOpen: (t: Thread) => void }) {
  const live = rows.filter((r) => !r.archived)
  const need = live.filter((r) => r.state === "waiting")
  const working = live.filter((r) => r.state === "working")
  const done = live
    .filter((r) => r.day === 0 && !need.includes(r) && !working.includes(r))
    .sort((a, b) => Number(!!b.unread) - Number(!!a.unread))
  return (
    <>
      <div className="px-2">
        <p className="text-lg font-semibold">Tuesday, 15 December</p>
        <p className="text-sm text-muted-foreground">
          {need.length} {need.length === 1 ? "needs" : "need"} you · {working.length} working ·{" "}
          {LATER_TODAY.length} later today
        </p>
      </div>
      <Group title="Needs you" count={need.length} urgent>
        {need.map((t) => (
          <ThreadRow key={t.id} thread={t} onOpen={onOpen} />
        ))}
      </Group>
      <Group title="Working now" count={working.length}>
        {working.map((t) => (
          <ThreadRow key={t.id} thread={t} onOpen={onOpen} />
        ))}
      </Group>
      <Group title="Later today" count={LATER_TODAY.length}>
        {LATER_TODAY.map((r) => (
          <button
            key={r.id}
            type="button"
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
      <Group title="Done today" count={done.length}>
        {done.map((t) => (
          <ThreadRow key={t.id} thread={t} onOpen={onOpen} />
        ))}
      </Group>
    </>
  )
}

interface AllViewProps {
  rows: Thread[]
  pill: Pill
  onPill: (p: Pill) => void
  query: string
  onQuery: (q: string) => void
  picked: string[]
  selecting: boolean
  onOpen: (t: Thread) => void
}

function AllView({ rows, pill, onPill, query, onQuery, picked, selecting, onOpen }: AllViewProps) {
  const q = query.trim().toLowerCase()
  const shown = rows
    .filter(pillFilter(pill))
    .filter((t) => !q || t.title.toLowerCase().includes(q) || t.line.toLowerCase().includes(q))
  const pins = q || pill !== "All" ? [] : shown.filter((t) => t.pinned)
  const rest = shown.filter((t) => !pins.includes(t))
  const groups = [...new Set(rest.map((t) => dateGroup(t.day)))]
  const row = (t: Thread) => (
    <ThreadRow
      key={t.id}
      thread={t}
      onOpen={onOpen}
      selecting={selecting}
      picked={picked.includes(t.id)}
    />
  )
  return (
    <>
      <SearchField value={query} onChange={onQuery} label="Search Hermes’s threads" />
      {!q && (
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
      )}
      {pins.length > 0 && (
        <section aria-label="Pinned" className="rounded-[22px] bg-muted/50 p-1">
          <h3 className="flex items-center gap-1.5 px-2 pt-1.5 text-[13px] font-semibold text-muted-foreground">
            <PinIcon className="size-3.5" aria-hidden /> Pinned{" "}
            <span className="font-normal">{pins.length} of 5</span>
          </h3>
          {pins.map(row)}
        </section>
      )}
      {shown.length === 0 && (
        <p className="py-10 text-center text-muted-foreground">No threads match “{query}”</p>
      )}
      {groups.map((g) => (
        <Group key={g} title={g}>
          {rest.filter((t) => dateGroup(t.day) === g).map(row)}
        </Group>
      ))}
    </>
  )
}

/** One thread opened: a session waiting on you, or today's resolved and read-only cards. */
function ThreadPage({
  thread,
  mode,
  onBack,
}: {
  thread: Thread
  mode: "waiting" | "resolved" | "readonly"
  onBack: () => void
}) {
  const [page, setPage] = useState(1)
  const [picks, setPicks] = useState(["Lint", "Tests"])
  const [answer, setAnswer] = useState("")
  const card =
    mode === "resolved" ? (
      <div className="mx-3 flex items-center justify-between gap-3 rounded-3xl bg-muted p-4">
        <p className="text-sm">This session is resolved.</p>
        <button
          type="button"
          className="h-11 rounded-full bg-background px-4 font-semibold shadow-sm"
        >
          Reopen
        </button>
      </div>
    ) : mode === "readonly" ? (
      <div className="mx-3 rounded-3xl bg-muted p-4 text-sm">
        <p className="font-medium">This session is read-only.</p>
        <p className="text-muted-foreground">
          It was closed on Hermes’s host, so it can’t take another turn.
        </p>
      </div>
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
          setAnswer(
            `You picked ${picks.join(" and ").toLowerCase() || "no checks"}, ${c.startsWith("Yes") ? "as a draft" : "ready for review"}`,
          )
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
        <MyBubble
          text={
            mode === "waiting"
              ? "Fix the login bug and open a pull request"
              : "Check the router for a firmware update"
          }
          botName="Hermes"
        />
        <WorkRow
          title={mode === "waiting" ? "Getting the pull request ready" : "Checked the router"}
          done={mode !== "waiting"}
          steps={
            mode === "waiting"
              ? [
                  { t: "Made a branch from main", d: "git switch -c fix/login" },
                  { t: "Wrote the fix in 2 files" },
                ]
              : [{ t: "Read the firmware version" }, { t: "Compared it with the latest release" }]
          }
        />
        <BotText
          text={mode === "waiting" ? thread.line : "Nothing to update. Closed with no changes."}
        />
        {answer && (
          <>
            <MyBubble text={answer} botName="Hermes" />
            <BotText text="Done. The pull request is open, and the checks you picked are running." />
          </>
        )}
      </div>
    </Hub>
  )
}
