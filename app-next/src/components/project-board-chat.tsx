/**
 * A project's chat: you say what you want, and it becomes tasks on the board. It opens over the
 * board from the box at the foot, or stands beside it.
 */
import { ChevronDownIcon, LinkIcon, MessagesSquareIcon } from "lucide-react"
import { useLayoutEffect, useRef, useState, type ReactNode } from "react"

import { cn } from "@/lib/utils"
import { BotText, MyBubble } from "./chat-parts"
import { AskBox, PillButton } from "./page-frame"
import { TonePill, WhoFace } from "./project-board-parts"
import { TASKS, laneOf, type Task } from "./project-board-data"
import { useDevice } from "./responsive"

const pick = (...ids: string[]) =>
  ids.map((id) => TASKS.find((t) => t.id === id)).filter((t): t is Task => !!t)

const MADE = pick("keep", "order", "waiting", "read")
const LINKED = pick("uploads")

/** The tasks a message became: each with its lane and who took it, and one way to take them back. */
function MadeTasks({
  title,
  made,
  linked = [],
  start,
  onOpen,
}: {
  title: string
  made: Task[]
  linked?: Task[]
  /** As they stood when made, before any moved on. */
  start?: boolean
  onOpen?: (t: Task) => void
}) {
  const [undone, setUndone] = useState(false)
  if (undone)
    return (
      <p className="rounded-3xl bg-muted/60 px-4 py-3 text-sm text-muted-foreground">
        Took {made.length} tasks back
      </p>
    )
  const row = (t: Task, was?: boolean) => {
    const lane = laneOf(start && !was ? "todo" : t.lane)
    return (
      <li key={t.id}>
        <button
          type="button"
          onClick={() => onOpen?.(t)}
          className="flex min-h-12 w-full items-center gap-3 rounded-xl px-2 py-1.5 text-left hover:bg-accent"
        >
          <WhoFace id={t.who} size={26} />
          <span className="min-w-0 flex-1">
            <span className="block text-[15px] leading-snug font-medium text-pretty">
              {t.title}
            </span>
            {was && (
              <span className="flex items-center gap-1 text-xs text-muted-foreground">
                <LinkIcon aria-hidden className="size-3" />
                Already there as {t.no}
              </span>
            )}
          </span>
          <TonePill
            tone={lane.id === "progress" ? "green" : lane.id === "done" ? "merged" : "muted"}
          >
            {lane.name}
          </TonePill>
        </button>
      </li>
    )
  }
  return (
    <section
      aria-label={title}
      className="flex flex-col gap-1 rounded-3xl bg-card p-2.5 ring-1 ring-border"
    >
      <div className="flex items-center justify-between gap-2 pl-2">
        <h3 className="min-w-0 truncate text-[15px] font-semibold">{title}</h3>
        <PillButton size={34} onClick={() => setUndone(true)}>
          Undo
        </PillButton>
      </div>
      <ul className="flex flex-col">
        {made.map((t) => row(t))}
        {linked.map((t) => row(t, true))}
      </ul>
    </section>
  )
}

/** Something a bot needs to know, with the answers as buttons. */
export function AskCard({ q, options }: { q: string; options: string[] }) {
  const [said, setSaid] = useState("")
  return (
    <section
      aria-label={q}
      className="flex flex-col gap-3 rounded-3xl bg-info/8 p-4 ring-[1.5px] ring-info/40"
    >
      <h3 className="text-[15px] font-semibold text-pretty">{q}</h3>
      {said ? (
        <p className="text-sm text-muted-foreground">You said: {said}</p>
      ) : (
        <span className="flex flex-wrap gap-2">
          {options.map((o, i) => (
            <PillButton key={o} size={44} dark={i === 0} onClick={() => setSaid(o)}>
              {o}
            </PillButton>
          ))}
        </span>
      )}
    </section>
  )
}

/** The project's conversation so far. */
export function ProjectTalk({
  sent = [],
  short,
  onOpen,
}: {
  /** What you sent since. */
  sent?: string[]
  /** Only the latest, where there is little room. */
  short?: boolean
  onOpen?: (t: Task) => void
}) {
  return (
    <div className="flex flex-col gap-4">
      {!short && (
        <>
          <MyBubble botName="Hermes" text="Fix the sync test, it fails every second run." />
          <BotText text="On the board as #209. Scout has it." />
        </>
      )}
      <MyBubble
        botName="Hermes"
        text="People should be able to use Gots offline. What they write waits, and sends itself when they’re back."
      />
      <BotText text="That’s 4 new tasks. One more was already an issue, so I linked it." />
      <MadeTasks title="Use Gots offline" made={MADE} linked={LINKED} start onOpen={onOpen} />
      <AskCard q="Should photos wait offline too?" options={["Text only", "Photos too"]} />
      {sent.map((text, i) => (
        <div key={i} className="flex flex-col gap-4">
          <MyBubble botName="Hermes" text={text} />
          <MadeTasks
            title="1 new task"
            made={[
              {
                id: `sent-${i}`,
                no: `T-${60 + i}`,
                source: "chat",
                title: text,
                lane: "todo",
                who: "hermes",
                line: "Next up",
              },
            ]}
          />
        </div>
      ))}
    </div>
  )
}

/** The box every project page ends on. */
export function ProjectBox({
  label = "Tell Hermes what you need",
  onSend,
  className,
}: {
  label?: string
  onSend?: (text: string) => void
  className?: string
}) {
  const [text, setText] = useState("")
  return (
    <AskBox
      label={label}
      value={text}
      onChange={setText}
      onSend={() => {
        if (!text.trim()) return
        onSend?.(text.trim())
        setText("")
      }}
      className={className}
    />
  )
}

/**
 * The box at the board's foot, with the project's chat folded behind it. Open, the chat floats over
 * the lanes, so the cards it makes show up behind it.
 */
export function ChatDock({
  open,
  onOpen,
  onSend,
  quiet,
  children,
}: {
  open: boolean
  /** No task came from a chat yet, so there is none to unfold. */
  quiet?: boolean
  onOpen: (open: boolean) => void
  onSend: (text: string) => void
  children: ReactNode
}) {
  const phone = useDevice() === "phone"
  const talk = useRef<HTMLDivElement>(null)
  // A chat opens on its latest words, and stays there as you add to it.
  useLayoutEffect(() => {
    if (open && talk.current) talk.current.scrollTop = talk.current.scrollHeight
  }, [open, children])
  return (
    <div className="relative">
      <div
        className={cn(
          "pointer-events-auto absolute inset-x-0 bottom-full mx-auto flex max-w-[776px] flex-col",
          phone ? "px-3" : "px-7",
        )}
      >
        {open ? (
          <section
            aria-label="Project chat"
            className={cn(
              "flex flex-col overflow-hidden rounded-[28px] bg-background shadow-2xl ring-1 ring-border",
              // Half the board stays in view behind it on anything wider than a phone.
              phone ? "max-h-[64dvh]" : "max-h-[min(50dvh,460px)]",
            )}
          >
            <header className="flex h-14 shrink-0 items-center gap-2 pr-1.5 pl-5">
              <h2 className="flex-1 text-[15px] font-semibold">Gots app chat</h2>
              <button
                type="button"
                aria-label="Fold the chat"
                onClick={() => onOpen(false)}
                className="inline-flex size-11 items-center justify-center rounded-full hover:bg-accent"
              >
                <ChevronDownIcon aria-hidden className="size-5" />
              </button>
            </header>
            <div ref={talk} className="min-h-0 overflow-y-auto overscroll-contain px-4 pb-4">
              {children}
            </div>
          </section>
        ) : quiet ? null : (
          <button
            type="button"
            onClick={() => onOpen(true)}
            className="mx-auto inline-flex h-11 items-center gap-2 rounded-full bg-background px-4 text-sm font-semibold whitespace-nowrap shadow-lg ring-1 ring-border hover:bg-accent"
          >
            <MessagesSquareIcon aria-hidden className="size-4" />
            Chat
            <span className="font-medium text-muted-foreground">4 tasks made</span>
          </button>
        )}
      </div>
      <ProjectBox onSend={onSend} />
    </div>
  )
}

/** A line in a task's story: something that happened, not something said. */
export function EventLine({
  t,
  tone,
  at,
}: {
  t: string
  tone?: "green" | "danger" | "merged"
  at: string
}) {
  return (
    <p className="flex items-center gap-2.5 text-[13px] text-muted-foreground">
      <span
        aria-hidden
        className={cn(
          "size-2 shrink-0 rounded-full",
          tone === "green"
            ? "bg-success"
            : tone === "danger"
              ? "bg-destructive"
              : tone === "merged"
                ? "bg-merged"
                : "bg-muted-foreground/50",
        )}
      />
      <span className="min-w-0 flex-1">{t}</span>
      <span className="shrink-0 tabular-nums">{at}</span>
    </p>
  )
}
