/**
 * Storybook-only proposal. All call data is a fixture; no microphone, audio, generation,
 * background task creation, or network access belongs to this board.
 */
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
  PhoneIcon,
  PhoneOffIcon,
  SearchIcon,
  XIcon,
} from "lucide-react"
import { useState } from "react"
import { cn } from "@/lib/utils"
import { BOTS } from "./bots"
import { CoinFace } from "./coin-face"
import { CodeScreen } from "./code-screen"
import { ResearchScreen } from "./research-screen"
import { ThreadsScreen } from "./threads-screen"
import { useDevice } from "./responsive"
import { Button } from "./ui/button"

export type TalkStart =
  | "listening"
  | "speaking"
  | "compact"
  | "floating"
  | "transcript"
  | "activity"
  | "needs"
  | "reconnecting"
  | "muted"
  | "ended"

type Signal = "listening" | "speaking" | "muted" | "reconnecting" | "ended"
type View = "call" | "transcript" | "activity"
type Destination = "code" | "research" | "chat" | "approval"

const bot = BOTS[0]
const HEIGHTS = [
  12, 15, 25, 16, 29, 42, 24, 18, 37, 49, 35, 18, 42, 61, 43, 26, 54, 72, 50, 23, 45, 59, 39, 20,
  33, 48, 29, 16, 26, 38, 21, 14, 19, 12, 9,
]
const DIALOGUE = [
  ["You", "Start a code session for the Storybook redesign."],
  ["Hermes", "The Storybook session is running. I'll keep you posted."],
  ["You", "While that runs, research local LLMs."],
  ["Hermes", "The home server research mission is running too."],
  ["You", "How is the Storybook redesign going?"],
  ["Hermes", "The foundation is done. I'm writing the Atoms stories now."],
] as const

const WORK = [
  {
    title: "Storybook redesign section",
    description: "Code · Writing stories",
    status: "Working",
    icon: CodeXmlIcon,
    destination: "code",
  },
  {
    title: "Running LLMs on a home server",
    description: "Research · Reading sources",
    status: "Working",
    icon: SearchIcon,
    destination: "research",
  },
  {
    title: "Heat pump quotes",
    description: "Chat · 2 subagents at work",
    status: "Working",
    icon: MessageCircleIcon,
    destination: "chat",
  },
] as const

const STATUS: Record<Signal, string> = {
  listening: "Listening",
  speaking: "Speaking",
  muted: "Microphone muted",
  reconnecting: "Reconnecting…",
  ended: "Call ended",
}

export function ContinuousTalkPreview({ start = "listening" }: { start?: TalkStart }) {
  const device = useDevice()
  const phone = device === "phone"
  const [signal, setSignal] = useState<Signal>(
    start === "speaking" || start === "muted" || start === "reconnecting" || start === "ended"
      ? start
      : "listening",
  )
  const [beforeMute, setBeforeMute] = useState<"listening" | "speaking">("listening")
  const [compact, setCompact] = useState(start === "compact")
  const [floating, setFloating] = useState(start === "floating")
  const full = phone && !floating
  const [view, setView] = useState<View>(
    start === "transcript" || start === "activity" ? start : "call",
  )
  const [captions, setCaptions] = useState(start === "speaking")
  const [hidden, setHidden] = useState(false)
  const [destination, setDestination] = useState<Destination | "home">("home")
  const [needs] = useState(start === "needs")
  const live = signal !== "ended"
  const mute = () => {
    if (signal === "muted") setSignal(beforeMute)
    else if (signal === "listening" || signal === "speaking") {
      setBeforeMute(signal)
      setSignal("muted")
    }
  }
  const end = () => {
    setSignal("ended")
    setCompact(false)
    setView("call")
  }
  const openWork = (next: Destination) => {
    setDestination(next)
    setCompact(true)
    setView("call")
  }
  const reopen = () => {
    setSignal("listening")
    setView("call")
    setCompact(false)
    setHidden(false)
  }

  return (
    <div className="relative size-full overflow-hidden bg-background" data-talk-preview>
      {/* Existing screen boards supply the context, not a bespoke fake sidebar. */}
      <div className="size-full" inert={full && !compact && !hidden}>
        {destination === "research" ? (
          <ResearchScreen key="research" start="reading" />
        ) : destination === "chat" ? (
          <ThreadsScreen key="chat" start="work" />
        ) : (
          <CodeScreen
            key={destination}
            start={
              destination === "approval" ? "approval" : destination === "code" ? "session" : "home"
            }
          />
        )}
      </div>

      {hidden ? (
        <Button
          className="absolute right-4 bottom-20 z-50 h-11 gap-2 shadow-lg lg:bottom-4"
          onClick={reopen}
        >
          <PhoneIcon /> Continuous Talk
        </Button>
      ) : compact && live ? (
        <div
          aria-label="Continuous Talk minimized"
          className="absolute right-3 bottom-[132px] z-50 flex h-[60px] max-w-[calc(100%-24px)] items-center gap-1 rounded-full border border-border bg-popover p-1.5 shadow-xl lg:right-5 lg:bottom-5"
          data-talk-compact
        >
          <button
            type="button"
            className="flex min-h-11 min-w-0 flex-1 items-center gap-2 rounded-full px-1 text-left outline-none focus-visible:ring-2 focus-visible:ring-ring"
            aria-label="Expand call"
            onClick={() => setCompact(false)}
          >
            <CoinFace coin={bot} size={36} cue={false} />
            <span className="min-w-0">
              <span className="block truncate text-[14px] font-semibold">
                {bot.name} <span className="ml-1 font-normal text-muted-foreground">04:32</span>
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
            onClick={mute}
            disabled={signal === "reconnecting"}
          >
            {signal === "muted" ? <MicOffIcon /> : <MicIcon />}
          </CallButton>
          <CallButton end label="End call" onClick={end}>
            <PhoneOffIcon />
          </CallButton>
        </div>
      ) : (
        <section
          aria-label="Continuous Talk"
          data-talk-panel
          className={cn(
            "absolute z-50 flex min-h-0 flex-col overflow-hidden bg-popover text-foreground",
            full
              ? "inset-0"
              : cn(
                  "w-[352px] max-w-[calc(100%-24px)] rounded-[28px] border border-border shadow-2xl",
                  phone
                    ? "right-3 bottom-[80px] max-h-[calc(100%-100px)]"
                    : "right-5 bottom-5 max-h-[calc(100%-40px)]",
                ),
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
                    "size-[7px] rounded-full",
                    live && signal !== "reconnecting" && signal !== "muted"
                      ? "bg-success"
                      : "bg-muted-foreground",
                  )}
                />
                <span className="truncate">
                  {view === "call" ? "Continuous Talk" : STATUS[signal]}
                </span>
                <span className="text-muted-foreground/60">·</span>
                <span className="font-mono tabular-nums">04:32</span>
              </div>
            </div>
            {live && phone && (
              <Button
                variant="ghost"
                size="icon-lg"
                className="-mr-2 size-11"
                aria-label={full ? "Float call" : "Fullscreen call"}
                onClick={() => setFloating(!floating)}
              >
                {full ? <Minimize2Icon className="size-5" /> : <Maximize2Icon className="size-5" />}
              </Button>
            )}
            {live ? (
              <Button
                variant="ghost"
                size="icon-lg"
                className="size-11"
                aria-label="Minimize call"
                onClick={() => setCompact(true)}
              >
                {phone ? (
                  <ChevronDownIcon className="size-5" />
                ) : (
                  <Minimize2Icon className="size-5" />
                )}
              </Button>
            ) : (
              <Button
                variant="ghost"
                size="icon-lg"
                className="size-11"
                aria-label="Back to app"
                onClick={() => setHidden(true)}
              >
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
                      <VoiceSignal signal={signal} large={full} />
                      <div
                        role="status"
                        className={cn(
                          "mt-4 text-center font-semibold",
                          full ? "text-2xl" : "text-lg",
                        )}
                      >
                        {STATUS[signal]}
                      </div>
                      <p className="mt-1 text-center text-sm text-muted-foreground">
                        {signal === "muted"
                          ? "Your mic is off"
                          : signal === "reconnecting"
                            ? "Your other sessions are still running"
                            : signal === "speaking"
                              ? "You can interrupt at any time"
                              : "Go ahead, I'm here"}
                      </p>
                      <div
                        className={cn(
                          "flex w-full items-center justify-center px-1 text-center text-[15px] leading-relaxed",
                          full ? "mt-3 min-h-16" : captions && "mt-3 min-h-12",
                        )}
                      >
                        {captions && signal === "speaking" && (
                          <span>“The foundation is done. I'm writing the Atoms stories now.”</span>
                        )}
                        {captions && signal === "listening" && (
                          <span className="text-muted-foreground">
                            “How is the Storybook redesign going?”
                          </span>
                        )}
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
                          size="icon-lg"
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
                          {DIALOGUE.map(([who, reply], index) => (
                            <li
                              key={index}
                              className={cn(
                                "rounded-2xl px-3 py-2.5",
                                who === "You" ? "ml-8 bg-muted" : "mr-6 bg-accent/70",
                              )}
                            >
                              <div className="mb-0.5 text-xs font-medium text-muted-foreground">
                                {who}
                              </div>
                              <p className="text-sm leading-relaxed">{reply}</p>
                            </li>
                          ))}
                        </ol>
                      ) : (
                        <div className="space-y-1">
                          {WORK.map((work) => (
                            <WorkRow
                              key={work.destination}
                              {...work}
                              onClick={() => openWork(work.destination)}
                            />
                          ))}
                        </div>
                      )}
                    </div>
                  )}
                </div>

                {view === "call" && (
                  <div className="mx-auto mb-2 w-full max-w-[420px] shrink-0">
                    {needs ? (
                      <button
                        type="button"
                        className="flex w-full items-center gap-3 rounded-2xl bg-info/10 p-3 text-left outline-none focus-visible:ring-2 focus-visible:ring-ring"
                        onClick={() => openWork("approval")}
                      >
                        <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-info/15 text-info-ink">
                          <CodeXmlIcon className="size-5" />
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-sm font-semibold">
                            Fix the sync test needs approval
                          </span>
                          <span className="block truncate text-xs text-muted-foreground">
                            Review the request in Code
                          </span>
                        </span>
                        <ChevronRightIcon className="size-4 shrink-0" />
                      </button>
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
                            3 sessions working
                          </span>
                          <span className="block truncate text-xs text-muted-foreground">
                            Storybook · Local LLMs · Heat pump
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
                    onClick={mute}
                    disabled={signal === "reconnecting"}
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
                  <CallButton label="End call" end onClick={end}>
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
              <h2 className="text-xl font-semibold">Call ended</h2>
              <p className="mt-1 text-sm text-muted-foreground">
                Your three sessions are still working.
              </p>
              <div className="mt-6 flex w-full max-w-64 flex-col items-stretch gap-2">
                <Button className="h-11" onClick={reopen}>
                  <PhoneIcon /> Call again
                </Button>
                <Button variant="ghost" className="h-11" onClick={() => setHidden(true)}>
                  Back to app
                </Button>
              </div>
            </div>
          )}
        </section>
      )}
    </div>
  )
}

function VoiceSignal({ signal, large }: { signal: Signal; large: boolean }) {
  const active = signal === "listening" || signal === "speaking"
  return (
    <div
      aria-hidden="true"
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
        ) : signal === "reconnecting" ? (
          <AudioLinesIcon className="size-8 text-muted-foreground motion-safe:animate-pulse" />
        ) : (
          HEIGHTS.map((height, i) => (
            <span
              key={i}
              className={cn(
                "min-w-[2px] flex-1 rounded-full",
                signal === "speaking" ? "bg-primary" : "bg-primary/70",
                active && "motion-safe:animate-pulse",
              )}
              style={{
                height: `${signal === "speaking" ? height : Math.max(8, height * 0.46)}%`,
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
  children: React.ReactNode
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

function Control({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex min-w-0 flex-1 flex-col items-center gap-1.5">
      <span>{children}</span>
      <span className="text-xs whitespace-nowrap text-muted-foreground">{label}</span>
    </div>
  )
}

function WorkRow({
  title,
  description,
  status,
  icon: Icon,
  onClick,
}: {
  title: string
  description: string
  status: string
  icon: typeof CodeXmlIcon
  onClick: () => void
}) {
  return (
    <button
      type="button"
      className="flex min-h-[60px] w-full items-center gap-2.5 rounded-2xl bg-muted/60 px-3 py-2 text-left outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring"
      onClick={onClick}
    >
      <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-background">
        <Icon className="size-5 text-muted-foreground" />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-sm font-medium">{title}</span>
        <span className="block truncate text-xs text-muted-foreground">{description}</span>
      </span>
      <span
        className={cn(
          "shrink-0 text-xs",
          status === "Working" ? "text-success-ink" : "text-muted-foreground",
        )}
      >
        {status}
      </span>
      <ChevronRightIcon className="size-4 shrink-0 text-muted-foreground" />
    </button>
  )
}
