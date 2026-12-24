/** Shared live/Storybook Continuous Talk surface. The host owns the conversation and jobs. */
import {
  AudioLinesIcon,
  CaptionsIcon,
  ChevronDownIcon,
  ChevronRightIcon,
  CodeXmlIcon,
  Maximize2Icon,
  MessageCircleIcon,
  MicIcon,
  MicOffIcon,
  Minimize2Icon,
  PhoneOffIcon,
  SearchIcon,
  XIcon,
} from "lucide-react"
import { useState, type ReactNode } from "react"
import { useWide } from "@/lib/media"
import { cn } from "@/lib/utils"
import type { Bot } from "./bots"
import { CoinFace } from "./coin-face"
import { Button } from "./ui/button"

export type TalkSignal =
  | "connecting"
  | "listening"
  | "thinking"
  | "speaking"
  | "muted"
  | "reconnecting"
  | "ended"
  | "error"
export type TalkView = "call" | "transcript" | "activity"
export interface TalkJob {
  id: string
  title: string
  kind: "chat" | "code" | "research"
  status: string
  detail?: string
  session_id?: string
}
export interface TalkLine {
  who: "You" | "Bot"
  text: string
}
export interface TalkSurfaceProps {
  bot: Bot
  signal: TalkSignal
  elapsed: string
  compact: boolean
  onCompact: (compact: boolean) => void
  onMute: () => void
  onEnd: () => void
  onRetry: () => void
  onClose: () => void
  onWork: (job: TalkJob) => void
  jobs: TalkJob[]
  lines: TalkLine[]
  caption?: string
  detail?: string
  initialView?: TalkView
  initialCaptions?: boolean
  levels?: number[]
  modeLabel?: string
}

const HEIGHTS = [
  12, 15, 25, 16, 29, 42, 24, 18, 37, 49, 35, 18, 42, 61, 43, 26, 54, 72, 50, 23, 45, 59, 39, 20,
  33, 48, 29, 16, 26, 38, 21, 14, 19, 12, 9,
]
const STATUS: Record<TalkSignal, string> = {
  connecting: "Connecting…",
  listening: "Listening",
  thinking: "Thinking",
  speaking: "Speaking",
  muted: "Microphone muted",
  reconnecting: "Reconnecting…",
  ended: "Call ended",
  error: "Call interrupted",
}
const ACTIVE = new Set([
  "queued",
  "running",
  "working",
  "waiting_for_approval",
  "needs_you",
  "reading",
  "writing",
  "brief",
  "scope",
])
const WAITING = new Set(["waiting_for_approval", "needs_you"])
const LABEL: Record<TalkJob["kind"], string> = { code: "Code", chat: "Chat", research: "Research" }
const statusText = (status: string) =>
  ({
    queued: "Queued",
    running: "Working",
    working: "Working",
    waiting_for_approval: "Needs you",
    needs_you: "Needs you",
    brief: "Brief",
    scope: "Scope",
    reading: "Reading",
    writing: "Writing",
    completed: "Done",
    done: "Done",
    failed: "Failed",
    interrupted: "Interrupted",
    cancelled: "Stopped",
    closed: "Closed",
    unknown: "Unknown",
  })[status] ?? status

export function ContinuousTalkSurface({
  bot,
  signal,
  elapsed,
  compact,
  onCompact,
  onMute,
  onEnd,
  onRetry,
  onClose,
  onWork,
  jobs,
  lines,
  caption,
  detail,
  initialView = "call",
  initialCaptions = false,
  levels,
  modeLabel,
}: TalkSurfaceProps) {
  const full = !useWide()
  const [view, setView] = useState<TalkView>(initialView)
  const [captions, setCaptions] = useState(initialCaptions)
  const live = signal !== "ended" && signal !== "error"
  const waiting = jobs.find((job) => WAITING.has(job.status))
  const active = jobs.filter((job) => ACTIVE.has(job.status)).length
  const working = `${active} session${active === 1 ? "" : "s"} working`
  const open = (job: TalkJob) => {
    onCompact(true)
    setView("call")
    onWork(job)
  }

  if (compact && live)
    return (
      <div
        aria-label="Continuous Talk minimized"
        data-talk-compact
        className="absolute right-3 bottom-[132px] z-50 flex h-[60px] max-w-[calc(100%-24px)] items-center gap-1 rounded-full border border-border bg-popover p-1.5 shadow-xl lg:right-5 lg:bottom-5"
      >
        <button
          type="button"
          className="flex min-h-11 min-w-0 flex-1 items-center gap-2 rounded-full px-1 text-left outline-none focus-visible:ring-2 focus-visible:ring-ring"
          aria-label="Expand call"
          onClick={() => onCompact(false)}
        >
          <CoinFace coin={bot} size={36} cue={false} />
          <span className="min-w-0">
            <span className="block truncate text-[14px] font-semibold">
              {bot.name} <span className="ml-1 font-normal text-muted-foreground">{elapsed}</span>
            </span>
            <span
              className={cn(
                "block truncate text-xs",
                signal === "muted" || signal === "reconnecting"
                  ? "text-muted-foreground"
                  : "text-success-ink",
              )}
            >
              {STATUS[signal]}
            </span>
          </span>
          <Maximize2Icon className="ml-1 size-4 shrink-0 text-muted-foreground" />
        </button>
        <CallButton
          label={signal === "muted" ? "Unmute microphone" : "Mute microphone"}
          pressed={signal === "muted"}
          onClick={onMute}
          disabled={signal === "connecting" || signal === "reconnecting"}
        >
          {signal === "muted" ? <MicOffIcon /> : <MicIcon />}
        </CallButton>
        <CallButton end label="End call" onClick={onEnd}>
          <PhoneOffIcon />
        </CallButton>
      </div>
    )
  return (
    <section
      aria-label="Continuous Talk"
      data-talk-panel={full ? "fullscreen" : "medium"}
      className={cn(
        "absolute z-50 flex min-h-0 flex-col overflow-hidden bg-popover text-foreground",
        full
          ? "inset-0"
          : "right-3 bottom-[132px] max-h-[calc(100%-152px)] w-[352px] max-w-[calc(100%-24px)] rounded-[28px] border border-border shadow-2xl lg:right-5 lg:bottom-5 lg:max-h-[calc(100%-40px)]",
      )}
    >
      <div
        className={cn(
          "flex shrink-0 items-center gap-3 px-4 pt-3 pb-2",
          full && "pt-[max(16px,env(safe-area-inset-top))]",
        )}
      >
        <CoinFace coin={bot} size={40} cue={false} />
        <div className="min-w-0 flex-1">
          <div className="truncate text-[17px] font-semibold">{bot.name}</div>
          <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
            <span
              className={cn(
                "size-[7px] shrink-0 rounded-full",
                live && signal !== "muted" && signal !== "reconnecting" && signal !== "connecting"
                  ? "bg-success"
                  : "bg-muted-foreground",
              )}
            />
            <span className="truncate">
              {view === "call" ? (modeLabel ?? "Continuous Talk") : STATUS[signal]}
            </span>
            <span>·</span>
            <span className="font-mono tabular-nums">{elapsed}</span>
          </div>
        </div>
        {live ? (
          <Button
            variant="ghost"
            size="icon-lg"
            className="size-11"
            aria-label="Minimize call"
            onClick={() => onCompact(true)}
          >
            {full ? <ChevronDownIcon className="size-5" /> : <Minimize2Icon className="size-5" />}
          </Button>
        ) : (
          <Button variant="ghost" className="size-11" aria-label="Back to app" onClick={onClose}>
            <XIcon />
          </Button>
        )}
      </div>
      {live ? (
        <>
          <div
            className={cn(
              "flex min-h-0 flex-1 flex-col items-center overflow-y-auto overscroll-contain px-4",
              full && view === "call" ? "justify-center" : "pt-1",
            )}
            data-talk-content
          >
            <div
              className={cn(
                "mx-auto flex w-full max-w-[420px] shrink-0 flex-col items-center",
                full && view === "call" ? "grow justify-center py-4" : "py-2",
              )}
            >
              {view === "call" ? (
                <>
                  <VoiceSignal signal={signal} large={full} levels={levels} />
                  <div
                    role="status"
                    className={cn("mt-4 text-center font-semibold", full ? "text-2xl" : "text-lg")}
                  >
                    {STATUS[signal]}
                  </div>
                  <p className="mt-1 text-center text-sm text-muted-foreground">
                    {detail ??
                      (signal === "muted"
                        ? "Your mic is off"
                        : signal === "reconnecting"
                          ? "Your other sessions are still running"
                          : signal === "speaking"
                            ? "You can interrupt at any time"
                            : signal === "thinking"
                              ? "Working on your request"
                              : signal === "connecting"
                                ? "Getting your bot ready"
                                : "Go ahead, I'm here")}
                  </p>
                  <div
                    className={cn(
                      "flex w-full items-center justify-center px-1 text-center text-[15px] leading-relaxed",
                      full ? "mt-3 min-h-16" : captions && "mt-3 min-h-12",
                    )}
                  >
                    {captions && caption && <span>“{caption}”</span>}
                  </div>
                </>
              ) : (
                <div className="w-full">
                  <div className="mb-2 flex items-center justify-between">
                    <h2 className="text-[17px] font-semibold">
                      {view === "transcript" ? "Transcript" : "Background work"}
                    </h2>
                    <Button
                      variant="ghost"
                      className="size-11"
                      aria-label="Back to call"
                      onClick={() => setView("call")}
                    >
                      <XIcon />
                    </Button>
                  </div>
                  {view === "transcript" ? (
                    <ol
                      className={cn(
                        "space-y-3 pb-2",
                        !full && "max-h-[min(48dvh,350px)] overflow-y-auto",
                      )}
                    >
                      {lines.map((line, i) => (
                        <li
                          key={i}
                          className={cn(
                            "rounded-2xl px-3 py-2.5",
                            line.who === "You" ? "ml-8 bg-muted" : "mr-6 bg-accent/70",
                          )}
                        >
                          <div className="mb-0.5 text-xs font-medium text-muted-foreground">
                            {line.who === "You" ? "You" : bot.name}
                          </div>
                          <p className="text-sm leading-relaxed whitespace-pre-wrap">{line.text}</p>
                        </li>
                      ))}
                      {!lines.length && (
                        <li className="py-6 text-center text-sm text-muted-foreground">
                          Your conversation will appear here.
                        </li>
                      )}
                    </ol>
                  ) : (
                    <div className="space-y-1">
                      {jobs.map((job) => (
                        <WorkRow key={job.id} job={job} onClick={() => open(job)} />
                      ))}
                      {!jobs.length && (
                        <p className="py-6 text-center text-sm text-muted-foreground">
                          No background work yet.
                        </p>
                      )}
                    </div>
                  )}
                </div>
              )}
            </div>
            {view === "call" && jobs.length > 0 && (
              <div className="mx-auto mb-2 w-full max-w-[420px] shrink-0">
                {waiting ? (
                  <WorkRow job={waiting} attention onClick={() => open(waiting)} />
                ) : (
                  <button
                    type="button"
                    className="flex w-full items-center gap-3 rounded-2xl border border-border/70 bg-muted/40 p-3 text-left outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring"
                    onClick={() => setView("activity")}
                  >
                    <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-background">
                      <CodeXmlIcon className="size-4 text-muted-foreground" />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-semibold">
                        {active ? working : "Background work"}
                      </span>
                      <span className="block truncate text-xs text-muted-foreground">
                        {jobs.map((job) => job.title).join(" · ")}
                      </span>
                    </span>
                    <ChevronRightIcon className="size-4 shrink-0 text-muted-foreground" />
                  </button>
                )}
              </div>
            )}
          </div>
          <div
            className={cn(
              "mx-auto flex w-full max-w-[420px] shrink-0 items-start justify-center gap-4 px-4 pt-3 pb-4",
              full && "pb-[max(24px,env(safe-area-inset-bottom))]",
            )}
          >
            <Control label={signal === "muted" ? "Unmute" : "Mute"}>
              <CallButton
                label={signal === "muted" ? "Unmute microphone" : "Mute microphone"}
                pressed={signal === "muted"}
                onClick={onMute}
                disabled={signal === "connecting" || signal === "reconnecting"}
              >
                {signal === "muted" ? <MicOffIcon /> : <MicIcon />}
              </CallButton>
            </Control>
            <Control label="Captions">
              <CallButton
                label="Toggle captions"
                pressed={captions}
                onClick={() => {
                  setCaptions(!captions)
                  setView("call")
                }}
              >
                <CaptionsIcon />
              </CallButton>
            </Control>
            <Control label="Transcript">
              <CallButton
                label="Show transcript"
                pressed={view === "transcript"}
                onClick={() => setView(view === "transcript" ? "call" : "transcript")}
              >
                <MessageCircleIcon />
              </CallButton>
            </Control>
            <Control label="End">
              <CallButton end label="End call" onClick={onEnd}>
                <PhoneOffIcon />
              </CallButton>
            </Control>
          </div>
        </>
      ) : (
        <div className="flex min-h-0 flex-1 flex-col items-center justify-center overflow-y-auto px-6 py-6 text-center">
          <span className="mb-4 flex size-16 items-center justify-center rounded-full bg-muted text-muted-foreground">
            <PhoneOffIcon className="size-7" />
          </span>
          <h2 className="text-xl font-semibold">{STATUS[signal]}</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            {detail ??
              (active
                ? `${active === 3 ? "Your three" : active === 1 ? "Your" : `Your ${active}`} session${active === 1 ? " is" : "s are"} still working.`
                : "Your background sessions were not stopped.")}
          </p>
          <div className="mt-6 flex w-full max-w-64 flex-col items-stretch gap-2">
            <Button className="h-11" onClick={onRetry}>
              <AudioLinesIcon aria-hidden /> Call again
            </Button>
            <Button variant="ghost" className="h-11" onClick={onClose}>
              Back to app
            </Button>
          </div>
        </div>
      )}
    </section>
  )
}

function VoiceSignal({
  signal,
  large,
  levels,
}: {
  signal: TalkSignal
  large: boolean
  levels?: number[]
}) {
  const active = signal === "listening" || signal === "speaking"
  return (
    <div
      aria-hidden
      className={cn(
        "relative flex shrink-0 items-center justify-center",
        large ? "size-[190px]" : "size-[120px]",
      )}
    >
      <span
        className={cn(
          "absolute inset-0 rounded-full border",
          active ? "border-primary/20 bg-primary/5" : "border-border bg-muted/40",
        )}
      />
      <span
        className={cn(
          "absolute inset-[10%] rounded-full border",
          active ? "border-primary/15 bg-primary/5" : "border-border/60",
        )}
      />
      <div className="relative flex h-[56%] w-[78%] items-center justify-center gap-[2px] overflow-hidden">
        {signal === "muted" ? (
          <MicOffIcon className="size-8 text-muted-foreground" />
        ) : !active ? (
          <AudioLinesIcon className="size-8 text-muted-foreground motion-safe:animate-pulse" />
        ) : (
          HEIGHTS.map((height, i) => (
            <span
              key={i}
              className={cn(
                "min-w-[2px] flex-1 rounded-full",
                signal === "speaking" ? "bg-primary" : "bg-primary/70",
                !levels && "motion-safe:animate-pulse",
              )}
              style={{
                height: `${levels ? 8 + Math.max(0, Math.min(1, levels[i % levels.length] ?? 0)) * 84 : signal === "speaking" ? height : Math.max(8, height * 0.46)}%`,
                animationDelay: `${i * 43}ms`,
                animationDuration: `${700 + (i % 5) * 160}ms`,
              }}
            />
          ))
        )}
      </div>
    </div>
  )
}
function CallButton({
  label,
  pressed,
  disabled,
  end,
  onClick,
  children,
}: {
  label: string
  pressed?: boolean
  disabled?: boolean
  end?: boolean
  onClick: () => void
  children: ReactNode
}) {
  return (
    <Button
      variant={end ? "destructive" : "secondary"}
      size="icon-lg"
      className={cn(
        "size-12 rounded-full [&_svg]:size-5",
        pressed && "bg-foreground text-background hover:bg-foreground/90 hover:text-background",
        end &&
          "bg-destructive text-white hover:bg-destructive/85 dark:bg-destructive dark:text-background dark:hover:bg-destructive/85",
      )}
      aria-label={label}
      aria-pressed={pressed}
      disabled={disabled}
      onClick={onClick}
    >
      {children}
    </Button>
  )
}
function Control({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex min-w-0 flex-1 flex-col items-center gap-1.5">
      <span>{children}</span>
      <span className="text-xs whitespace-nowrap text-muted-foreground">{label}</span>
    </div>
  )
}
function WorkRow({
  job,
  attention,
  onClick,
}: {
  job: TalkJob
  attention?: boolean
  onClick: () => void
}) {
  const Icon =
    job.kind === "code" ? CodeXmlIcon : job.kind === "research" ? SearchIcon : MessageCircleIcon
  return (
    <button
      type="button"
      className={cn(
        "flex min-h-[60px] w-full items-center gap-2.5 rounded-2xl px-3 py-2 text-left outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring",
        attention ? "bg-info/10" : "bg-muted/60",
      )}
      onClick={onClick}
    >
      <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-background">
        <Icon className="size-5 text-muted-foreground" />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-sm font-medium">
          {attention ? `${job.title} needs you` : job.title}
        </span>
        <span className="block truncate text-xs text-muted-foreground">
          {attention
            ? `Open in ${LABEL[job.kind]}`
            : `${LABEL[job.kind]} · ${job.detail || statusText(job.status)}`}
        </span>
      </span>
      {!attention && (
        <span className="shrink-0 text-xs text-muted-foreground">{statusText(job.status)}</span>
      )}
      <ChevronRightIcon className="size-4 shrink-0 text-muted-foreground" />
    </button>
  )
}
