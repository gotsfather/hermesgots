/** The bot/host setup has no on-device option or capability reads. */
import { useState } from "react"
import { AudioLinesIcon, CheckIcon, CloudIcon, MicIcon, ServerIcon } from "lucide-react"
import { Banner, Retry } from "@/components/banner"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Spinner } from "@/components/ui/spinner"
import { modelDetail, type SpeechProvider } from "@/lib/speech-host"
import type { SpeechSetupCatalog, SpeechSetupChoice } from "@/lib/speech-setup"
import { cn } from "@/lib/utils"
import type { Read } from "@/lib/use-read"
import {
  DictationSetupFrame,
  SETUP_ACTION as action,
  SETUP_GROUP as group,
  SetupPractice,
  SetupPracticeActions,
  SetupReady,
  SetupReadyArt,
  useSetupPractice,
  type PracticeRenderer,
} from "./dictation-setup-frame"

export type SpeechSetupStage = "intro" | "choose" | "configure" | "practice" | "done"
const STAGES: SpeechSetupStage[] = ["intro", "choose", "configure", "practice", "done"]
const STEPS = ["Welcome", "Options", "Configure", "Practice", "Ready"]
const HEADINGS = {
  intro: "Speech-to-text for your bot",
  choose: "Choose a transcription provider",
  configure: "Make it yours",
  practice: "Try it with your bot",
  done: "Host STT is ready",
}
interface Props {
  name: string
  read: Read<SpeechSetupCatalog>
  keyWrites: boolean
  onRetry: () => void
  onApply: (choice: SpeechSetupChoice) => Promise<void>
  onClose: () => void
  renderPractice: PracticeRenderer
  start?: SpeechSetupStage
  initialProvider?: string
  initialWords?: string
}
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

export function SpeechSetupFlow({
  name,
  read,
  keyWrites,
  onRetry,
  onApply,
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
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState("")
  const practice = useSetupPractice(() => setStage("done"), initialWords, start === "done")
  const actualModel = model || defaultModel
  const missingKey = chosen?.keyless === true && !credential?.keySet && !credential?.masked
  const canConfigure = Boolean(
    chosen && actualModel && (!missingKey || (keyWrites && credential?.env && secret.trim())),
  )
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
      await onApply({ provider: picked, model: actualModel, key: suppliedKey, address })
      setStage("practice")
    } catch (e) {
      setError(e instanceof Error && e.message ? e.message : "Couldn’t finish setup. Try again.")
      onRetry()
    } finally {
      setBusy(false)
    }
  }
  const back = () => {
    setError("")
    setStage(stage === "configure" ? "choose" : "intro")
  }
  return (
    <DictationSetupFrame
      title="Host STT"
      context={name}
      step={STAGES.indexOf(stage)}
      steps={STEPS}
      heading={HEADINGS[stage]}
      centered={stage === "intro" || stage === "done"}
      onClose={onClose}
      art={
        stage === "intro" ? (
          <div className="mx-auto mt-2 flex size-24 items-center justify-center rounded-full bg-primary/10 text-primary">
            <ServerIcon className="size-12" strokeWidth={1.4} />
          </div>
        ) : stage === "done" ? (
          <SetupReadyArt />
        ) : undefined
      }
      actions={
        stage === "intro" ? (
          <>
            <Button variant="ghost" className={action} onClick={onClose}>
              Not now
            </Button>
            <Button className={action} onClick={() => setStage("choose")}>
              Get started
            </Button>
          </>
        ) : stage === "choose" ? (
          <>
            <Button variant="ghost" className={action} onClick={back}>
              Back
            </Button>
            <Button
              className={action}
              disabled={!chosen || (!chosen.models.length && !chosen.inUse)}
              onClick={() => setStage("configure")}
            >
              Continue
            </Button>
          </>
        ) : stage === "configure" ? (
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
        ) : stage === "practice" ? (
          <SetupPracticeActions practice={practice} />
        ) : (
          <Button className={action} onClick={onClose}>
            Done
          </Button>
        )
      }
    >
      {stage === "intro" && (
        <>
          <p className="text-center text-[14px] leading-relaxed text-muted-foreground">
            Your bot’s Hermes host turns a recording into editable text. Choose a model on the host
            or a cloud provider.
          </p>
          <div className={group}>
            <div className="flex items-center gap-3 p-3">
              <ServerIcon className="size-5 shrink-0 text-primary" />
              <span className="text-sm">On Hermes: audio stays on your host</span>
            </div>
            <div className="flex items-center gap-3 p-3">
              <CloudIcon className="size-5 shrink-0 text-primary" />
              <span className="text-sm">Cloud: use a provider through Hermes</span>
            </div>
          </div>
          <p className="text-xs text-muted-foreground">
            This configures only {name}. AI Dictation is a separate device setting; when on, it
            takes precedence in the composer.
          </p>
        </>
      )}
      {stage === "choose" && (
        <>
          <p className="text-sm text-muted-foreground">
            These are the providers your Hermes host offers. Existing keys are marked below.
          </p>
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
                    icon={p.name === "local" || p.name === "local_command" ? ServerIcon : CloudIcon}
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
        (chosen ? (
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
                  ...new Set([defaultModel, ...chosen.models.map((m) => m.name)].filter(Boolean)),
                ].map((m) => (
                  <ChoiceRow
                    key={m}
                    icon={AudioLinesIcon}
                    title={m}
                    sub={configuredModelDetail(chosen, m)}
                    selected={actualModel === m}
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
          </>
        ) : (
          <Banner tone="warning">Couldn’t read this option. Go back and choose again.</Banner>
        ))}
      {stage === "practice" && (
        <SetupPractice
          practice={practice}
          route={chosen?.label || "Host STT"}
          note={`This tests ${name}’s host, even if AI Dictation is on. Nothing is sent as a chat message.`}
          render={renderPractice}
        />
      )}
      {stage === "done" && (
        <>
          <p className="text-center text-sm text-muted-foreground">
            {name} is set up with{" "}
            {chosen?.name === "local"
              ? "its Hermes host model"
              : chosen?.label || "your chosen provider"}
            .
          </p>
          <SetupReady label="Host STT" completed={practice.completed} />
        </>
      )}
      {error && <Banner tone="error">{error}</Banner>}
    </DictationSetupFrame>
  )
}
