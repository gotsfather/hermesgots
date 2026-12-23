/**
 * Settings › Dictation's Hold to dictate card, the Mac app's counterpart of the phone's Bubble card:
 * a key held in any app records a take that the Mac's own model hears, an overlay shows it at the
 * bottom of the screen, and the words are pasted where the person was typing. Off, the card lists
 * what macOS has to allow; on, the Key, Overlay, Model and Cleanup rows. Presentational: the screen
 * wires the shell and this draws what it says.
 */
import {
  AudioWaveformIcon,
  CheckIcon,
  ChevronRightIcon,
  ClipboardPasteIcon,
  KeyboardIcon,
} from "lucide-react"

import { BottomSheet } from "@/components/sheets"
import {
  HOLD_KEYS,
  HOLD_LOOKS,
  holdKeyName,
  holdLookName,
  type HoldKey,
  type HoldLook,
  type HoldPermission,
  type HoldPermissions,
  type HoldSettings,
} from "@/lib/desktop-dictation"
import { cn } from "@/lib/utils"

const PERMISSIONS: { id: HoldPermission; title: string; icon: typeof KeyboardIcon }[] = [
  { id: "inputMonitoring", title: "Hear the key in other apps", icon: KeyboardIcon },
  { id: "accessibility", title: "Paste where you type", icon: ClipboardPasteIcon },
]

export interface HoldCardProps {
  settings: HoldSettings
  permissions?: HoldPermissions
  /** Why this Mac can't run the model, where it can't: the card says it and offers nothing else. */
  problem?: string
  modelName?: string
  cleanupName?: string
  /** Whether Developer's Smart Cleanup switch is on; off hides the Cleanup row. */
  smartCleanup?: boolean
  busy?: boolean
  onToggle: (on: boolean) => void
  onAllow: (which: HoldPermission) => void
  onPickKey: () => void
  onPickLook: () => void
  onPickModel: () => void
  onPickCleanup: () => void
}

function Row({
  title,
  sub,
  value,
  label,
  first,
  onClick,
}: {
  title: string
  sub: string
  value: string
  label: string
  first?: boolean
  onClick: () => void
}) {
  return (
    <button
      type="button"
      aria-label={label}
      onClick={onClick}
      className={cn(
        "flex min-h-[60px] items-center gap-3 bg-transparent p-0 text-left",
        first ? "border-0" : "border-t border-border",
      )}
    >
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="text-[15px]">{title}</span>
        <span className="text-[13px] text-muted-foreground">{sub}</span>
      </span>
      <span className="text-[15px] text-muted-foreground">{value}</span>
      <ChevronRightIcon aria-hidden className="size-4 text-muted-foreground" />
    </button>
  )
}

export function HoldCard({
  settings,
  permissions,
  problem,
  modelName = "Not selected",
  cleanupName = "Normal",
  smartCleanup = false,
  busy = false,
  onToggle,
  onAllow,
  onPickKey,
  onPickLook,
  onPickModel,
  onPickCleanup,
}: HoldCardProps) {
  const on = settings.enabled && !problem
  const missing = PERMISSIONS.filter((one) => permissions && !permissions[one.id])
  return (
    <div className="flex flex-col gap-4 rounded-3xl bg-card p-[18px] ring-1 ring-border">
      <div className="flex items-center gap-3.5">
        <span
          aria-hidden
          className="inline-flex size-14 shrink-0 items-center justify-center rounded-full bg-black/80"
        >
          <AudioWaveformIcon className="size-6 text-white" />
        </span>
        <span className="flex min-w-0 flex-1 flex-col gap-0.5">
          <span className="text-lg font-semibold">Hold to dictate</span>
          <span className="text-sm leading-[1.4] text-muted-foreground">
            {problem ?? "Hold a key and talk into any app."}
          </span>
        </span>
        {!problem && (
          <button
            type="button"
            role="switch"
            aria-checked={on}
            aria-label="Hold to dictate"
            disabled={busy}
            onClick={() => onToggle(!on)}
            className={cn(
              "relative h-8 w-[52px] shrink-0 rounded-full border-0 p-0 transition-colors disabled:opacity-60",
              on ? "bg-success-ink" : "bg-border",
            )}
          >
            <span
              aria-hidden
              className="absolute top-1 size-6 rounded-full bg-white shadow-sm transition-[left] duration-150 motion-reduce:transition-none"
              style={{ left: on ? 24 : 4 }}
            />
          </button>
        )}
      </div>

      {!problem && (
        <div className="flex flex-col border-t border-border">
          <Row
            first
            title="Model"
            sub="Local model for transcription"
            value={modelName}
            label={`Model, ${modelName}. Change model`}
            onClick={onPickModel}
          />
          {smartCleanup && (
            <Row
              title="Cleanup"
              sub="How your recordings are cleaned up"
              value={cleanupName}
              label={`Cleanup, ${cleanupName}. Change cleanup`}
              onClick={onPickCleanup}
            />
          )}
          {on && (
            <>
              <Row
                title="Key"
                sub="Hold it to talk"
                value={holdKeyName(settings.key)}
                label={`Key, ${holdKeyName(settings.key)}. Change key`}
                onClick={onPickKey}
              />
              <Row
                title="Overlay"
                sub="What shows while you talk"
                value={holdLookName(settings.look)}
                label={`Overlay, ${holdLookName(settings.look)}. Change overlay`}
                onClick={onPickLook}
              />
            </>
          )}
          {on &&
            missing.map((one) => {
              const Icon = one.icon
              return (
                <div
                  key={one.id}
                  className="flex min-h-[60px] items-center gap-3 border-t border-border"
                >
                  <span
                    aria-hidden
                    className="inline-flex size-8 shrink-0 items-center justify-center rounded-[10px] bg-muted text-muted-foreground"
                  >
                    <Icon className="size-[18px]" />
                  </span>
                  <span className="flex-1 text-[15px]">{one.title}</span>
                  <button
                    type="button"
                    onClick={() => onAllow(one.id)}
                    className="h-9 rounded-full bg-success-ink px-4 text-sm font-semibold whitespace-nowrap text-background"
                  >
                    Allow
                  </button>
                </div>
              )
            })}
          {on && (
            <span className="border-t border-border pt-2.5 text-[13px] leading-[1.45] text-muted-foreground">
              Works while Gots is open, even with its window closed.
            </span>
          )}
        </div>
      )}
    </div>
  )
}

/** One pick of a short list: its title, an optional line under it, and a tick on the chosen one. */
function PickSheet<T extends string>({
  label,
  options,
  chosen,
  onPick,
  onClose,
}: {
  label: string
  options: { id: T; title: string; detail?: string }[]
  chosen: T
  onPick: (id: T) => void
  onClose: () => void
}) {
  return (
    <BottomSheet label={label} onClose={onClose}>
      <p className="px-1 pb-2 text-lg font-semibold">{label}</p>
      {options.map((option) => {
        const picked = option.id === chosen
        return (
          <button
            key={option.id}
            type="button"
            aria-pressed={picked}
            onClick={() => onPick(option.id)}
            className={cn(
              "flex min-h-[60px] items-center gap-3 rounded-[14px] px-2.5 text-left",
              picked ? "bg-success/10" : "hover:bg-accent",
            )}
          >
            <span className="flex min-w-0 flex-1 flex-col">
              <span className="text-[15px] font-medium">{option.title}</span>
              {option.detail && (
                <span className="text-[13px] text-muted-foreground">{option.detail}</span>
              )}
            </span>
            {picked && <CheckIcon aria-label="Chosen" className="size-5 text-success-ink" />}
          </button>
        )
      })}
    </BottomSheet>
  )
}

export function HoldKeySheet(props: {
  chosen: HoldKey
  onPick: (key: HoldKey) => void
  onClose: () => void
}) {
  return <PickSheet label="Key" options={HOLD_KEYS} {...props} />
}

export function HoldLookSheet(props: {
  chosen: HoldLook
  onPick: (look: HoldLook) => void
  onClose: () => void
}) {
  return <PickSheet label="Overlay" options={HOLD_LOOKS} {...props} />
}
