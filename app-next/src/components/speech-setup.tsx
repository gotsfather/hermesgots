/** A bot's first dictation setup. This view is shared by the live sheet and interactive story fixtures. */
import { useState, type ReactNode } from "react"
import {
  AudioLinesIcon,
  CheckIcon,
  CloudIcon,
  CpuIcon,
  MicIcon,
  ServerIcon,
  XIcon,
} from "lucide-react"
import { Banner, Retry } from "@/components/banner"
import { BottomSheet } from "@/components/sheets"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Spinner } from "@/components/ui/spinner"
import { modelDetail, type SpeechProvider } from "@/lib/speech-host"
import type { SpeechSetupCatalog, SpeechSetupChoice } from "@/lib/speech-setup"
import { cn } from "@/lib/utils"
import type { Read } from "@/lib/use-read"

export type SpeechSetupStage = "intro" | "choose" | "configure" | "practice" | "done"
export type PracticeMode = "host" | "device"
export const DEVICE = "device"
const EXERCISES = [
  "Help me plan my day.",
  "Make a list: review my notes, reply to emails, and take a break.",
]
const STEPS = ["Welcome", "Options", "Configure", "Practice", "Ready"]

export interface DeviceSpeechOption {
  model?: string
  detail?: string
  ready: boolean
  active: boolean
  choose: () => void
}
interface Props {
  name: string
  read: Read<SpeechSetupCatalog>
  keyWrites: boolean
  device?: DeviceSpeechOption
  onRetry: () => void
  onApply: (choice: SpeechSetupChoice, useHostHere: boolean) => Promise<void>
  onDeviceApply: () => Promise<void>
  onClose: () => void
  renderPractice: (
    mode: PracticeMode,
    index: number,
    onResult: (words: string) => void,
  ) => ReactNode
  /** Storybook fixture seeds, never set by the app. */
  start?: SpeechSetupStage
  initialProvider?: string
  initialWords?: string
}
const headings = {
  intro: "Speak instead of typing",
  choose: "Where should your words be heard?",
  configure: "Make it yours",
  practice: "Try it with your bot",
  done: "You’re ready to dictate",
}
const action = "h-12 flex-1"
function ChoiceRow({
  icon: Icon,
  title,
  sub,
  selected,
  status,
  onClick,
  disabled,
}: {
  icon: typeof MicIcon
  title: string
  sub: string
  selected: boolean
  status?: string
  onClick: () => void
  disabled?: boolean
}) {
  return (
    <button
      type="button"
      aria-pressed={selected}
      disabled={disabled}
      onClick={onClick}
      className={cn(
        "flex min-h-[62px] w-full items-center gap-3 px-3 py-2 text-left disabled:opacity-50",
        selected ? "bg-primary/10" : "hover:bg-muted",
      )}
    >
      <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-muted">
        <Icon className="size-5" />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[15px] font-medium">{title}</span>
        <span className="block truncate text-[13px] text-muted-foreground">{sub}</span>
      </span>
      {status && (
        <span className="shrink-0 text-[11px] font-medium text-muted-foreground">{status}</span>
      )}
      {selected && <CheckIcon aria-hidden className="size-5 shrink-0 text-primary" />}
    </button>
  )
}
function configuredModelDetail(provider: SpeechProvider, name: string) {
  const row = provider.models.find((m) => m.name === name)
  if (!row) return "Configured model"
  return (
    [
      modelDetail(row),
      row.downloading
        ? "Downloads on first take"
        : row.recommended
          ? "Recommended"
          : row.inUse
            ? "Configured"
            : "",
    ]
      .filter(Boolean)
      .join(" · ") || "Speech model"
  )
}
const group =
  "shrink-0 divide-y divide-border overflow-hidden rounded-[20px] bg-card ring-1 ring-border"

export function SpeechSetupFlow({
  name,
  read,
  keyWrites,
  device,
  onRetry,
  onApply,
  onDeviceApply,
  onClose,
  renderPractice,
  start = "intro",
  initialProvider,
  initialWords = "",
}: Props) {
  const [stage, setStage] = useState(start)
  const catalog = read.state === "read" ? read.value : undefined
  const [provider, setProvider] = useState(initialProvider ?? "")
  const picked = provider || catalog?.preferred || ""
  const chosen = catalog?.speech.providers.find((p) => p.name === picked)
  const credential = catalog?.credentials.find((p) => p.name === picked)
  const defaultModel =
    chosen?.inUse ||
    chosen?.models.find((m) => m.recommended)?.name ||
    chosen?.models[0]?.name ||
    ""
  const [model, setModel] = useState("")
  const [secret, setSecret] = useState("")
  const [address, setAddress] = useState<string>()
  const [useHostHere, setUseHostHere] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState("")
  const [exercise, setExercise] = useState(0)
  const [results, setResults] = useState<string[]>(initialWords ? [initialWords] : [])
  const [transcript, setTranscript] = useState(initialWords)
  const isDevice = picked === DEVICE
  const actualModel = model || defaultModel
  const missingKey = chosen?.keyless === true && !credential?.keySet && !credential?.masked
  const canConfigure = isDevice
    ? Boolean(device?.ready)
    : Boolean(
        chosen && actualModel && (!missingKey || (keyWrites && credential?.env && secret.trim())),
      )
  const index = ["intro", "choose", "configure", "practice", "done"].indexOf(stage)
  const back = () => {
    setError("")
    if (stage === "configure") setStage("choose")
    else if (stage === "choose") setStage("intro")
    else onClose()
  }
  const pick = (name: string) => {
    setProvider(name)
    setModel("")
    setSecret("")
    setAddress(undefined)
    setError("")
  }
  const apply = async () => {
    if (!canConfigure || busy) return
    setBusy(true)
    setError("")
    const suppliedKey = secret
    setSecret("")
    try {
      if (isDevice) await onDeviceApply()
      else
        await onApply(
          { provider: picked, model: actualModel, key: suppliedKey, address },
          useHostHere,
        )
      setStage("practice")
    } catch (e) {
      setError(e instanceof Error && e.message ? e.message : "Couldn’t finish setup. Try again.")
      onRetry()
    } finally {
      setBusy(false)
    }
  }
  const nextExercise = () => {
    setResults((old) => [...old, transcript.trim()])
    if (exercise === EXERCISES.length - 1) setStage("done")
    else {
      setExercise((n) => n + 1)
      setTranscript("")
    }
  }
  const completed = results.filter(Boolean).length
  return (
    <BottomSheet
      label="Set up speech-to-text"
      onClose={onClose}
      className="max-h-[calc(100%-var(--safe-top)-1rem)] overflow-hidden"
    >
      <div className="flex min-h-0 flex-col gap-4 p-2 pb-0">
        <div className="flex shrink-0 items-center justify-between gap-3">
          <div className="min-w-0">
            <div className="text-sm font-semibold">Speech-to-text</div>
            <div className="text-xs text-muted-foreground">
              {name} · Step {index + 1} of {STEPS.length}
            </div>
          </div>
          <Button
            variant="ghost"
            size="icon-lg"
            aria-label="Close setup"
            className="size-11"
            onClick={onClose}
          >
            <XIcon />
          </Button>
        </div>
        <div
          className="flex shrink-0 gap-1"
          role="progressbar"
          aria-label={STEPS[index]}
          aria-valuemin={1}
          aria-valuemax={5}
          aria-valuenow={index + 1}
        >
          {STEPS.map((label, n) => (
            <span
              key={label}
              className={cn("h-1 flex-1 rounded-full", n <= index ? "bg-primary" : "bg-muted")}
            />
          ))}
        </div>
        <section
          key={stage}
          className="flex min-h-0 [scrollbar-width:none] flex-col gap-3 overflow-y-auto overscroll-contain px-1 pb-1 [&>*]:shrink-0"
          aria-labelledby="speech-setup-heading"
        >
          {stage === "intro" && (
            <div className="mx-auto mt-2 flex size-24 items-center justify-center rounded-full bg-primary/10 text-primary">
              <AudioLinesIcon className="size-12" strokeWidth={1.4} />
            </div>
          )}
          {stage === "done" && (
            <div className="mx-auto mt-2 flex size-20 items-center justify-center rounded-full bg-success/10 text-success-ink">
              <CheckIcon className="size-10" />
            </div>
          )}
          <h2
            id="speech-setup-heading"
            className={cn(
              "text-[24px] leading-tight font-semibold tracking-tight",
              (stage === "intro" || stage === "done") && "text-center",
            )}
          >
            {headings[stage]}
          </h2>
          {stage === "intro" && (
            <>
              <p className="text-center text-[14px] leading-relaxed text-muted-foreground">
                Tap the mic, speak naturally, and your words appear in the message box. Review them
                before sending.
              </p>
              <div className={group}>
                <div className="flex items-center gap-3 p-3">
                  <MicIcon className="size-5 shrink-0 text-primary" />
                  <span className="text-sm">Dictate a message or instruction</span>
                </div>
                <div className="flex items-center gap-3 p-3">
                  <CheckIcon className="size-5 shrink-0 text-primary" />
                  <span className="text-sm">Edit what was heard, then send</span>
                </div>
              </div>
            </>
          )}
          {stage === "choose" && (
            <>
              <p className="text-sm text-muted-foreground">
                Pick how speech is transcribed. Existing setup is marked below.
              </p>
              {device && (
                <div className={group}>
                  <ChoiceRow
                    icon={CpuIcon}
                    title="On this device"
                    sub={device.model || "Local models · no audio upload"}
                    selected={isDevice}
                    status={device.ready ? "Ready" : "Set up"}
                    onClick={() => pick(DEVICE)}
                  />
                </div>
              )}
              {read.state === "reading" && (
                <div
                  role="status"
                  className="flex items-center gap-2 py-4 text-sm text-muted-foreground"
                >
                  <Spinner /> Checking {name}’s host…
                </div>
              )}
              {read.state === "failed" && (
                <Banner tone="error" action={<Retry onRetry={async () => onRetry()} />}>
                  {read.said}
                </Banner>
              )}
              {catalog && (
                <div className={group}>
                  {catalog.speech.providers.map((p) => {
                    const c = catalog.credentials.find((one) => one.name === p.name)
                    const available = !!p.inUse || p.models.length > 0
                    const keyed = Boolean(c?.keySet || c?.masked)
                    return (
                      <ChoiceRow
                        key={p.name}
                        icon={
                          p.name === "local" || p.name === "local_command" ? ServerIcon : CloudIcon
                        }
                        title={p.name === "local" ? "On Hermes host" : p.label}
                        sub={
                          p.name === "local"
                            ? "Audio stays on your host"
                            : p.inUse ||
                              (p.name === "local_command"
                                ? "Configure on Hermes host"
                                : "Cloud transcription")
                        }
                        status={
                          !available
                            ? "Advanced setup"
                            : p.name === "local"
                              ? "No key"
                              : keyed
                                ? "Key set"
                                : p.keyless
                                  ? "Needs key"
                                  : "Check setup"
                        }
                        selected={picked === p.name}
                        disabled={!available}
                        onClick={() => pick(p.name)}
                      />
                    )
                  })}
                </div>
              )}
            </>
          )}
          {stage === "configure" &&
            (isDevice ? (
              <>
                <p className="text-sm text-muted-foreground">
                  On-device transcription applies to all bots on this device. Choose or download a
                  model to continue.
                </p>
                <div className={group}>
                  <ChoiceRow
                    icon={CpuIcon}
                    title={device?.model || "Choose local model"}
                    sub={device?.detail || "Download or choose a model"}
                    selected={Boolean(device?.ready)}
                    status={device?.ready ? "Ready" : undefined}
                    onClick={() => device?.choose()}
                  />
                </div>
              </>
            ) : chosen ? (
              <>
                <p className="text-sm text-muted-foreground">
                  {chosen.name === "local"
                    ? "Audio stays on the Hermes host. A model may download on the first take."
                    : `Audio is sent by the host to ${chosen.label} for transcription. Provider usage may incur charges.`}
                </p>
                <div>
                  <div className="mb-2 text-xs font-medium text-muted-foreground">
                    Model · {chosen.label}
                  </div>
                  <div className={group}>
                    {[
                      ...new Set(
                        [defaultModel, ...chosen.models.map((m) => m.name)].filter(Boolean),
                      ),
                    ].map((m) => (
                      <ChoiceRow
                        icon={AudioLinesIcon}
                        title={m}
                        sub={configuredModelDetail(chosen, m)}
                        selected={actualModel === m}
                        key={m}
                        onClick={() => setModel(m)}
                      />
                    ))}
                  </div>
                </div>
                {credential?.env && (
                  <>
                    <label className="flex flex-col gap-1.5 text-sm font-medium">
                      API key{" "}
                      <span className="text-xs font-normal text-muted-foreground">
                        {credential.masked
                          ? `Configured · ${credential.masked}`
                          : credential.keySet
                            ? "Configured on your host"
                            : credential.env}
                      </span>
                      {keyWrites ? (
                        <Input
                          type="password"
                          autoComplete="new-password"
                          value={secret}
                          onChange={(e) => setSecret(e.target.value)}
                          placeholder={
                            credential.keySet || credential.masked
                              ? "Keep existing key"
                              : "Enter API key"
                          }
                          className="h-12"
                        />
                      ) : (
                        <span className="text-xs text-muted-foreground">
                          Manage credentials on the Hermes host.
                        </span>
                      )}
                    </label>
                    {keyWrites && credential.baseUrl !== undefined && (
                      <label className="flex flex-col gap-1.5 text-sm font-medium">
                        Base URL{" "}
                        <span className="text-xs font-normal text-muted-foreground">
                          Optional custom endpoint
                        </span>
                        <Input
                          type="url"
                          value={address ?? credential.baseUrl}
                          onChange={(e) => setAddress(e.target.value)}
                          placeholder="Provider default"
                          className="h-12"
                        />
                      </label>
                    )}
                  </>
                )}
                {device?.active && (
                  <label className="flex min-h-11 items-center gap-3 text-sm">
                    <input
                      type="checkbox"
                      checked={useHostHere}
                      onChange={(e) => setUseHostHere(e.target.checked)}
                    />
                    Use host transcription on this device too (all bots)
                  </label>
                )}
              </>
            ) : (
              <Banner tone="warning">Couldn’t read this option. Go back and choose again.</Banner>
            ))}
          {stage === "practice" && (
            <>
              <div className="flex items-center justify-between text-xs font-medium text-muted-foreground">
                <span>
                  Test {exercise + 1} of {EXERCISES.length}
                </span>
                <span>{isDevice ? device?.model || "On device" : chosen?.label}</span>
              </div>
              <div className="rounded-2xl bg-muted p-4">
                <p className="text-xs font-semibold text-muted-foreground">Try saying</p>
                <p className="mt-1 text-[16px]">“{EXERCISES[exercise]}”</p>
              </div>
              <p className="text-xs text-muted-foreground">
                This is a practice draft. Nothing is sent to {name} as a chat message.
              </p>
              <div>{renderPractice(isDevice ? "device" : "host", exercise, setTranscript)}</div>
            </>
          )}
          {stage === "done" && (
            <>
              <p className="text-center text-sm text-muted-foreground">
                {isDevice
                  ? "On-device transcription is enabled."
                  : `${name} is set up with ${chosen?.label || "your chosen provider"}.`}
              </p>
              <div className={group}>
                <div className="flex items-center gap-3 p-4 text-sm">
                  <CheckIcon className="size-5 shrink-0 text-success-ink" />
                  Speech-to-text enabled
                </div>
                <div className="flex items-center gap-3 p-4 text-sm">
                  <MicIcon className="size-5 shrink-0 text-muted-foreground" />
                  {completed} of {EXERCISES.length} practice takes completed
                </div>
              </div>
              {!isDevice && device?.active && !useHostHere && (
                <p className="text-xs text-muted-foreground">
                  This device still uses its on-device model. Host settings apply when that override
                  is off.
                </p>
              )}
            </>
          )}
          {error && <Banner tone="error">{error}</Banner>}
        </section>
        <div className="flex shrink-0 items-center gap-2">
          {stage === "intro" && (
            <>
              <Button variant="ghost" className={action} onClick={onClose}>
                Not now
              </Button>
              <Button className={action} onClick={() => setStage("choose")}>
                Get started
              </Button>
            </>
          )}
          {stage === "choose" && (
            <>
              <Button variant="ghost" className={action} onClick={back}>
                Back
              </Button>
              <Button
                className={action}
                disabled={isDevice ? !device : !chosen || (!chosen.models.length && !chosen.inUse)}
                onClick={() => setStage("configure")}
              >
                Continue
              </Button>
            </>
          )}
          {stage === "configure" && (
            <>
              <Button variant="ghost" className={action} disabled={busy} onClick={back}>
                Back
              </Button>
              <Button
                className={action}
                disabled={!canConfigure || busy}
                onClick={() => void apply()}
              >
                {busy ? (
                  <>
                    <Spinner /> Setting up…
                  </>
                ) : (
                  "Enable & test"
                )}
              </Button>
            </>
          )}
          {stage === "practice" && (
            <>
              <Button variant="ghost" className={action} onClick={nextExercise}>
                Skip test
              </Button>
              <Button className={action} disabled={!transcript.trim()} onClick={nextExercise}>
                {exercise === EXERCISES.length - 1 ? "Finish" : "Next test"}
              </Button>
            </>
          )}
          {stage === "done" && (
            <Button className={action} onClick={onClose}>
              Done
            </Button>
          )}
        </div>
      </div>
    </BottomSheet>
  )
}
