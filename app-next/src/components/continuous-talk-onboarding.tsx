/** Learn Continuous Talk with the real controls, without microphone, provider or host requests. */
import { useEffect, useState } from "react"
import { createPortal } from "react-dom"
import {
  AudioLinesIcon,
  CaptionsIcon,
  CheckIcon,
  CodeXmlIcon,
  MessageCircleIcon,
  MicIcon,
  XIcon,
} from "lucide-react"
import { defaultFace } from "@/lib/face"
import { useWide } from "@/lib/media"
import type { TalkCapability } from "@/lib/continuous-talk-api"
import type { TalkJob, TalkLine, TalkSignal, TalkView } from "@/lib/continuous-talk-types"
import { ContinuousTalkSurface } from "./continuous-talk"
import type { Bot } from "./bots"
import { BottomSheet } from "./sheets"
import { Button } from "./ui/button"
import { useOverlayLayer } from "./overlay"

const PRACTICE_BOT: Bot = {
  id: "talk-practice",
  name: "Practice bot",
  host: "Practice",
  presence: "idle",
  face: defaultFace("talk-practice"),
}
const MODE_LABELS = {
  "gpt-live": "GPT-Live",
  "grok-live": "Grok Voice",
  "gemini-live": "Gemini Live",
  "elevenlabs-live": "ElevenLabs Realtime",
  chained: "Voice chat",
}
const EXAMPLE: TalkLine[] = [
  { who: "You", text: "What’s on my agenda today?" },
  { who: "Bot", text: "You have a clear morning and a project review at two." },
]
const WORK_LINES: TalkLine[] = [
  { who: "You", text: "Fix the tests, research caching, and draft a release note." },
  { who: "Bot", text: "I’ve started all three. I’ll keep you posted while we talk." },
]
const WORK: TalkJob[] = [
  {
    id: "practice-code",
    kind: "code",
    title: "Fix the tests",
    status: "working",
    detail: "Running tests",
  },
  {
    id: "practice-research",
    kind: "research",
    title: "Caching options",
    status: "working",
    detail: "Reading sources",
  },
  {
    id: "practice-chat",
    kind: "chat",
    title: "Draft a release note",
    status: "working",
    detail: "Writing draft",
  },
]

export type TourMoment = "welcome" | "practice" | "controls" | "work" | "compact" | "complete"
export type TourAction = "cancel" | "skip" | "done" | "call"
export interface TalkOnboardingProps {
  bot?: Bot
  capability?: TalkCapability
  canStartCall?: boolean
  busy?: boolean
  onAction: (action: TourAction) => void
  /** A story can open any real moment; production always starts at welcome. */
  start?: TourMoment
  /** Storybook renders in its own frame; the app's tour belongs beside the routed app. */
  inline?: boolean
}

function TourSummary({
  bot,
  capability,
  canStartCall,
  busy,
  onAction,
  onPractice,
  done,
}: TalkOnboardingProps & {
  onPractice: () => void
  done: boolean
}) {
  return (
    <BottomSheet
      label={done ? "Continuous Talk tour complete" : "Meet Continuous Talk"}
      onClose={() => onAction("cancel")}
    >
      <div
        className="mx-auto flex w-full flex-col gap-5 px-2 py-2"
        data-talk-tour={done ? "complete" : "welcome"}
      >
        <div className="flex items-start gap-3">
          <span className="flex size-14 shrink-0 items-center justify-center rounded-full bg-primary/10 text-success-ink">
            {done ? <CheckIcon className="size-7" /> : <AudioLinesIcon className="size-7" />}
          </span>
          <div className="min-w-0 flex-1">
            <h2 className="text-[26px] leading-tight font-semibold tracking-tight">
              {done ? "You’re ready to talk" : "Continuous Talk"}
            </h2>
            <p className="mt-1 text-[15px] leading-snug text-muted-foreground">
              {done
                ? "Pick up a call any time, with any ready bot."
                : "Talk naturally with your bot while it gets things done."}
            </p>
          </div>
          {done && (
            <Button
              aria-label="Close tour"
              size="icon-lg"
              variant="ghost"
              className="-mr-2 size-11"
              onClick={() => onAction("cancel")}
              disabled={busy}
            >
              <XIcon />
            </Button>
          )}
        </div>
        {done ? (
          <div className="flex flex-col gap-2 rounded-2xl bg-muted/60 p-4 text-sm">
            <p className="font-medium">A call is independent of your work.</p>
            <p className="text-muted-foreground">
              End the call and your sessions keep going. Open any session when it needs your
              attention.
            </p>
            <p className="text-muted-foreground">Replay this tour from Settings › Learn Gots.</p>
          </div>
        ) : (
          <>
            <ul className="grid list-none gap-3 p-0 text-[15px]">
              {[
                [MicIcon, "Keep talking", "Speak, pause and listen without pressing Send."],
                [
                  CodeXmlIcon,
                  "Work while you talk",
                  "Start, steer or check Chat, Code and Research sessions.",
                ],
                [
                  CaptionsIcon,
                  "Stay in control",
                  "Mute, show captions, read the transcript or minimize.",
                ],
              ].map(([Icon, title, sub]) => {
                const Glyph = Icon as typeof MicIcon
                return (
                  <li key={String(title)} className="flex items-center gap-3">
                    <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-muted text-muted-foreground">
                      <Glyph className="size-5" />
                    </span>
                    <span className="min-w-0">
                      <span className="block font-semibold">{String(title)}</span>
                      <span className="block text-sm text-muted-foreground">{String(sub)}</span>
                    </span>
                  </li>
                )
              })}
            </ul>
            <div className="rounded-2xl bg-muted/60 p-4 text-sm">
              {capability?.ready && bot && (
                <p className="mb-1.5 font-semibold">
                  {bot.name}: {MODE_LABELS[capability.mode] ?? "Ready"}
                </p>
              )}
              <p>
                <span className="font-medium">Live voice</span> uses a direct voice connection.{" "}
                <span className="font-medium">Voice chat</span> hears each turn, asks Hermes, then
                speaks the reply. The mode depends on your bot’s configuration.
              </p>
            </div>
            <p className="text-sm text-muted-foreground">
              Practice uses sample messages. No microphone, provider or real work is started.
            </p>
          </>
        )}
        <div className="flex flex-col gap-1">
          <Button
            className="h-12 text-[15px]"
            disabled={busy}
            onClick={done ? () => onAction(canStartCall ? "call" : "done") : onPractice}
          >
            {done ? (canStartCall ? "Start call" : "Done") : "Try it"}
          </Button>
          {done ? (
            <Button
              variant="ghost"
              className="h-11"
              disabled={busy}
              onClick={canStartCall ? () => onAction("done") : onPractice}
            >
              {canStartCall ? "Done for now" : "Practice again"}
            </Button>
          ) : (
            <div className="grid grid-cols-2 gap-2">
              <Button
                variant="ghost"
                className="h-11"
                disabled={busy}
                onClick={() => onAction("cancel")}
              >
                Not now
              </Button>
              <Button
                variant="ghost"
                className="h-11"
                disabled={busy}
                onClick={() => onAction("skip")}
              >
                Skip tour
              </Button>
            </div>
          )}
        </div>
      </div>
    </BottomSheet>
  )
}

/** Private practice state is ephemeral. The only persisted state is deliberate completion/skip. */
export function TalkOnboarding({ start = "welcome", inline, ...props }: TalkOnboardingProps) {
  const [phase, setPhase] = useState<TourMoment>(start)
  const [attempt, setAttempt] = useState(0)
  const practice = phase !== "welcome" && phase !== "complete"
  const content = practice ? (
    <PracticeCall
      key={attempt}
      start={phase}
      bot={props.bot ?? PRACTICE_BOT}
      inline={inline}
      onCancel={() => props.onAction("cancel")}
      onSkip={() => props.onAction("skip")}
      onEnd={() => setPhase("complete")}
    />
  ) : (
    <TourSummary
      {...props}
      done={phase === "complete"}
      onPractice={() => {
        setAttempt((n) => n + 1)
        setPhase("practice")
      }}
    />
  )
  const layer = (
    <div
      className={`${inline ? "absolute" : "fixed"} inset-0 z-50 ${practice ? "pointer-events-none" : ""}`}
      data-talk-tour-layer
    >
      {content}
    </div>
  )
  // The actual call is a sibling of the app; the tour uses the same placement. The practice layer
  // itself is transparent to clicks outside its panel except on a fullscreen phone.
  return inline ? layer : createPortal(layer, document.body)
}

function PracticeCall({
  start,
  bot,
  inline,
  onCancel,
  onSkip,
  onEnd,
}: {
  start: TourMoment
  bot: Bot
  inline?: boolean
  onCancel: () => void
  onSkip: () => void
  onEnd: () => void
}) {
  const [sample, setSample] = useState(start !== "practice")
  const [signal, setSignal] = useState<TalkSignal>(start === "controls" ? "speaking" : "listening")
  const [muted, setMuted] = useState(start === "work" || start === "compact")
  const [captions, setCaptions] = useState(start === "work" || start === "compact")
  const [transcript, setTranscript] = useState(start === "work" || start === "compact")
  const [work, setWork] = useState(start === "compact")
  const [opened, setOpened] = useState(start === "compact")
  const [compact, setCompact] = useState(start === "compact")
  const [restored, setRestored] = useState(false)
  const [shownView, setShownView] = useState<TalkView>("call")
  const [picked, setPicked] = useState<TalkJob | undefined>(
    start === "compact" ? WORK[0] : undefined,
  )
  const full = !useWide()
  useOverlayLayer(true, onCancel)
  useEffect(() => {
    if (inline || !full || compact) return
    const root = document.getElementById("root")
    if (!root) return
    const previous = root.inert
    root.inert = true
    return () => {
      root.inert = previous
    }
  }, [inline, full, compact])
  const onView = (view: TalkView) => {
    setShownView(view)
    if (view === "transcript") setTranscript(true)
  }
  const shrink = (next: boolean) => {
    if (!next && compact) setRestored(true)
    setCompact(next)
  }
  const mute = () => {
    if (signal === "muted") {
      setMuted(true)
      setSignal("listening")
    } else setSignal("muted")
  }
  const request = () => {
    setSample(true)
    if (signal !== "muted") setSignal("speaking")
  }
  const delegate = () => {
    setWork(true)
    if (signal !== "muted") setSignal("speaking")
  }
  const pick = (job: TalkJob) => {
    setPicked(job)
    setOpened(true)
    setCompact(true)
  }
  let step = 1,
    title = "Try a conversation",
    hint = "Play a sample request to see how a call feels.",
    action: { label: string; run: () => void } | undefined = {
      label: "Try a request",
      run: request,
    }
  if (compact) {
    step = 4
    title = picked ? picked.title : "Keep the call with you"
    hint = picked
      ? "This is a sample session, not real work. Tap the call to return. Real approvals stay in their session."
      : "You can use the app while a call is minimized. Tap the call to expand it."
    action = undefined
  } else if (sample && !muted) {
    step = 2
    title = signal === "muted" ? "Unmute when ready" : "Try mute"
    hint =
      signal === "muted"
        ? "The call stays open. Tap Unmute to continue."
        : "Tap Mute, then Unmute. Your call stays open."
    action = undefined
  } else if (sample && (!captions || !transcript)) {
    step = 2
    title = !captions ? "Turn on captions" : "Open your transcript"
    hint = !captions
      ? "Tap Captions to see the sample reply as words."
      : "Tap Transcript to see both sides of the conversation."
    action = undefined
  } else if (sample && !work && shownView !== "call") {
    step = 2
    title = "Return to the call"
    hint = "Close the transcript to continue practicing."
    action = undefined
  } else if (sample && !work) {
    step = 3
    title = "Start background work"
    hint = "Try asking for a Code, Research and Chat session while the call stays open."
    action = { label: "Try a work request", run: delegate }
  } else if (work && !opened) {
    step = 3
    title = "Follow your work"
    hint =
      shownView === "transcript"
        ? "Close the transcript to see the working sessions."
        : "Open the working sessions, then tap a sample session to minimize the call."
    action = undefined
  } else if (work && opened && !restored) {
    step = 4
    title = "Keep talking anywhere"
    hint = "Minimize, then expand. You don’t have to restart the call."
    action = undefined
  } else if (work && opened && restored) {
    step = 5
    title = "End the practice call"
    hint = "Ending the call doesn’t cancel background sessions. Tap End when you’re ready."
    action = undefined
  }
  return (
    <div className="pointer-events-none absolute inset-0" data-talk-tour="practice">
      <ContinuousTalkSurface
        bot={bot}
        signal={signal}
        elapsed="00:42"
        jobs={work ? WORK : []}
        lines={sample ? (work ? [...EXAMPLE, ...WORK_LINES] : EXAMPLE) : []}
        caption={sample ? (work ? WORK_LINES[1].text : EXAMPLE[1].text) : undefined}
        compact={compact}
        onCompact={shrink}
        onMute={mute}
        onEnd={onEnd}
        onRetry={() => undefined}
        onClose={onCancel}
        onWork={pick}
        levels={[0.2, 0.32, 0.18, 0.42, 0.64, 0.32, 0.22, 0.45, 0.62, 0.32, 0.17]}
        practice={{
          onView,
          onCaptions: (on) => {
            if (on) setCaptions(true)
          },
          coach: (
            <div className="p-3" data-talk-tour-step={step}>
              <div className="flex items-center gap-2">
                <div
                  role="progressbar"
                  aria-label="Tour progress"
                  aria-valuemin={1}
                  aria-valuemax={5}
                  aria-valuenow={step}
                  className="flex flex-1 items-center gap-1"
                >
                  {Array.from({ length: 5 }, (_, i) => (
                    <span
                      key={i}
                      className={
                        i < step
                          ? "h-1 flex-1 rounded-full bg-primary"
                          : "h-1 flex-1 rounded-full bg-border"
                      }
                    />
                  ))}
                </div>
                <span className="text-xs text-muted-foreground tabular-nums">{step}/5</span>
                <Button
                  className="-my-1 size-11"
                  size="icon-lg"
                  variant="ghost"
                  aria-label="Exit practice"
                  onClick={onCancel}
                >
                  <XIcon />
                </Button>
              </div>
              <h3 className="text-sm font-semibold" aria-live="polite">
                {title}
              </h3>
              <p className="mt-1 text-xs leading-relaxed text-muted-foreground">{hint}</p>
              <div className="mt-2 flex items-center justify-end gap-1">
                <Button variant="ghost" className="h-11 px-2 text-xs" onClick={onSkip}>
                  Skip tour
                </Button>
                {action && (
                  <Button className="h-11 px-3 text-xs" onClick={action.run}>
                    <MessageCircleIcon />
                    {action.label}
                  </Button>
                )}
              </div>
            </div>
          ),
        }}
      />
    </div>
  )
}
