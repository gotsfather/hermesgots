/**
 * One thread in a bot's list. Its picture says its kind: a bubble for a chat, a code mark for a
 * session, both members' faces for a room. A spinner ring while it works, a blue alert while it waits
 * on you, a green tick when a session is ready. The line under the title is the thread's last line,
 * or the app's own wait text while it waits.
 */
import { BellOffIcon, CheckIcon, PinIcon, TriangleAlertIcon } from "lucide-react"
import { useRef } from "react"

import { Spinner } from "@/components/ui/spinner"
import { cn } from "@/lib/utils"
import { botById, type Bot } from "./bots"
import { useHold } from "./use-hold"
import { CoinFace } from "./coin-face"
import { KIND_ICON, type Thread } from "./threads-data"

interface ThreadRowProps {
  thread: Thread
  selecting?: boolean
  picked?: boolean
  onOpen?: (thread: Thread) => void
  /** A hold (450 ms), a right-click or the menu key: starts selecting with this row. */
  onHold?: (thread: Thread) => void
  /** Whose thread it is, in a list that mixes every bot's. */
  bot?: Bot
  /** How the row says whose it is: its face in place of the kind's mark, or its name on the line. */
  mark?: "face" | "name"
}

const KIND_WORD = { chat: "Chat", room: "Room", session: "Coding session" }

export function ThreadRow({
  thread: t,
  selecting,
  picked,
  onOpen,
  onHold,
  bot,
  mark,
}: ThreadRowProps) {
  // The finger that held is still down: the click its lift makes is no tap. A right-click or the menu
  // key makes no click, so only a finger's hold sets this, and every new press starts clear.
  const held = useRef(false)
  const hold = useHold(
    onHold &&
      ((by) => {
        held.current = by === "touch"
        onHold(t)
      }),
  )
  const waiting = t.state === "waiting"
  const line = waiting && t.reason ? t.reason : t.line
  const named = bot && mark === "name"
  const label = `${bot ? `${bot.name}’s ` : ""}${KIND_WORD[t.kind]}, ${t.title}. ${line}.${t.unread ? " Unread." : ""} Hold to select.`
  return (
    <button
      type="button"
      aria-label={label}
      aria-pressed={selecting ? !!picked : undefined}
      {...hold}
      onPointerDown={(e) => {
        held.current = false
        hold.onPointerDown?.(e)
      }}
      onClick={() => {
        if (held.current) {
          held.current = false
          return
        }
        onOpen?.(t)
      }}
      className={cn(
        "flex min-h-16 w-full items-center gap-3 rounded-[18px] px-2 py-2 text-left hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none",
        picked && "bg-(--hub-soft)",
      )}
    >
      {selecting && (
        <span
          aria-hidden
          className={cn(
            "inline-flex size-6 shrink-0 items-center justify-center rounded-full",
            picked
              ? "bg-(--hub) text-primary-foreground"
              : "ring-2 ring-muted-foreground/40 ring-inset",
          )}
        >
          {picked && <CheckIcon className="size-4" />}
        </span>
      )}
      {bot && mark === "face" ? (
        <span aria-hidden className="relative inline-flex size-11 shrink-0">
          <CoinFace coin={bot} size={44} state={bot.presence === "offline" ? "offline" : undefined} />
          <Cue thread={t} />
        </span>
      ) : (
        <Picture thread={t} />
      )}
      <span className="min-w-0 flex-1">
        <span className="flex items-center gap-1.5">
          <span className={cn("truncate", t.unread ? "font-semibold" : "font-medium")}>
            {t.title}
          </span>
          {t.muted && (
            <BellOffIcon aria-hidden className="size-3.5 shrink-0 text-muted-foreground" />
          )}
          {t.pinned && <PinIcon aria-hidden className="size-3.5 shrink-0 text-muted-foreground" />}
        </span>
        <span
          className={cn(
            "flex min-w-0 items-center gap-1.5 text-sm",
            waiting ? "font-medium text-info" : "text-muted-foreground",
          )}
        >
          {named && (
            <>
              <CoinFace coin={bot} size={16} className="shrink-0" />
              <span className="shrink-0 font-semibold text-foreground">{bot.name}</span>
              <span aria-hidden>·</span>
            </>
          )}
          <span className="truncate">{line}</span>
        </span>
        {(t.project || t.pr) && (
          <span className="block truncate text-xs text-muted-foreground">
            {[t.project, t.pr].filter(Boolean).join(" · ")}
          </span>
        )}
      </span>
      <span className="flex shrink-0 flex-col items-end gap-1.5 self-start pt-1">
        <span className="text-xs text-muted-foreground">{t.when}</span>
        {t.unread && <span aria-hidden className="size-2 rounded-full bg-info" />}
      </span>
    </button>
  )
}

function Picture({ thread: t }: { thread: Thread }) {
  const faces = t.faces ?? (t.faces === undefined ? t.members?.map(botById) : undefined)
  if (t.kind === "room" && faces && faces.length >= 2) {
    const [a, b] = faces
    return (
      <span aria-hidden className="relative size-11 shrink-0">
        <CoinFace coin={a} size={30} className="absolute top-0 left-0" />
        <CoinFace
          coin={b}
          size={30}
          className="absolute right-0 bottom-0 rounded-full ring-2 ring-background"
        />
        <Cue thread={t} />
      </span>
    )
  }
  const Icon = KIND_ICON[t.kind]
  return (
    <span
      aria-hidden
      className="relative inline-flex size-11 shrink-0 items-center justify-center rounded-2xl bg-muted text-muted-foreground"
    >
      <Icon className="size-5" />
      <Cue thread={t} />
    </span>
  )
}

function Cue({ thread: t }: { thread: Thread }) {
  if (t.state === "working")
    return (
      <span className="absolute -right-1 -bottom-1 inline-flex size-5 items-center justify-center rounded-full bg-background ring-2 ring-background">
        <Spinner aria-label="Working" className="text-(--hub)" />
      </span>
    )
  if (t.state === "waiting")
    return (
      <span className="absolute -right-1 -bottom-1 inline-flex size-5 items-center justify-center rounded-full bg-info text-background ring-2 ring-background">
        <TriangleAlertIcon className="size-3" />
      </span>
    )
  if (t.state === "ready")
    return (
      <span className="absolute -right-1 -bottom-1 inline-flex size-5 items-center justify-center rounded-full bg-success text-background ring-2 ring-background">
        <CheckIcon className="size-3" />
      </span>
    )
  return null
}
