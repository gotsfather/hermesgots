import { MapIcon, PencilLineIcon, ZapIcon } from "lucide-react"

import { PickGroup, PickRow } from "@/components/pick-row"
import { MODES, type SessionMode } from "@/lib/db"
import { MODE_LABELS } from "@/lib/workspace"

/** Each mode's icon, typed by the mode union so a mode the app adds must bring one. */
const ICONS: Record<SessionMode, typeof ZapIcon> = {
  accept_edits: PencilLineIcon,
  auto: ZapIcon,
  plan: MapIcon,
}

/** A mode's icon, as the options list shows it. */
export function ModeIcon({ mode, className }: { mode: SessionMode; className?: string }) {
  const Icon = ICONS[mode]
  return <Icon className={className} aria-hidden />
}

export interface ModeSettings {
  /** The mode the session's record holds; one that names none reads as the default, in the sheet. */
  mode?: SessionMode
  onMode: (mode: SessionMode) => void
  /** Auto is answered by the plugin on the server, so it needs the plugin. */
  autoAvailable: boolean
}

/** The session's permission modes, as rows in the Add context sheet. The caller passes the mode the
 * screen shows — the one the session is actually in — so a bot that cannot run Auto ticks Accept
 * edits instead. */
export function ModeOptions({
  mode,
  autoAvailable,
  disabled,
  onPick,
}: Omit<ModeSettings, "onMode"> & { disabled?: boolean; onPick: (mode: SessionMode) => void }) {
  const off = (option: SessionMode) => Boolean(disabled) || (option === "auto" && !autoAvailable)
  return (
    <PickGroup mode="choose" surface="plate" label="Mode">
      {MODES.map((option) => {
        const Icon = ICONS[option]
        return (
          <PickRow
            key={option}
            leading={<Icon className="size-4 text-muted-foreground" aria-hidden />}
            title={MODE_LABELS[option]}
            selected={option === mode}
            disabled={off(option)}
            onPick={() => onPick(option)}
          />
        )
      })}
    </PickGroup>
  )
}
