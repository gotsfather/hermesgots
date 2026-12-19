/**
 * The picker the profile's Models card opens for the model a bot's takes are heard on: every
 * provider its host offers, `Local` first, each with the models that provider's catalogue names.
 *
 * A local row carries what the host says of it — the download it costs, this machine's own timing,
 * and whether it is still downloading — since that is what the pick is really between (ADR 0075).
 * A provider whose key the host doesn't hold says so and takes no press; a provider the host lists
 * no catalogue for is chosen whole, its model left to Hermes.
 */
import { CheckIcon } from "lucide-react"
import type { ReactNode } from "react"

import { BottomSheet } from "@/components/sheets"
import type { Read } from "@/lib/use-read"
import {
  modelChosen,
  modelDetail,
  modelMark,
  type SpeechModelRow,
  type SpeechProvider,
  type SpeechRead,
} from "@/lib/speech-host"
import { cn } from "@/lib/utils"

export function SpeechPicker({
  name,
  read,
  saving = false,
  onPick,
  onClose,
}: {
  /** The bot, as the sheet's sentences name it. */
  name: string
  /** The host's speech read, as the profile took it. */
  read: Read<SpeechRead>
  /** A write is out: no second press lands until it does. */
  saving?: boolean
  onPick: (provider: string, model: string) => void
  onClose: () => void
}) {
  const groups = read.state === "read" ? read.value.providers : []
  return (
    <BottomSheet label="Speech to text" onClose={onClose} className="max-h-[min(640px,85dvh)]">
      <p className="px-1 pb-2 text-lg font-semibold">Speech to text</p>
      <div className="flex min-h-0 flex-auto flex-col overflow-y-auto overscroll-contain pb-2">
        {read.state === "reading" ? (
          <Note>Reading {name}’s speech models…</Note>
        ) : read.state === "failed" ? (
          <Note>{read.said}</Note>
        ) : !groups.length ? (
          <Note>This host hears no speech.</Note>
        ) : (
          groups.map((provider) => (
            <Group key={provider.name} provider={provider} saving={saving} onPick={onPick} />
          ))
        )}
      </div>
    </BottomSheet>
  )
}

/** One provider's models: its name over them where a choice of providers exists, then its rows. */
function Group({
  provider,
  saving,
  onPick,
}: {
  provider: SpeechProvider
  saving: boolean
  onPick: (provider: string, model: string) => void
}) {
  // A provider the host lists no catalogue for is still a pick: Hermes hears it on its own model.
  const rows = provider.models.length
    ? provider.models
    : [
        {
          name: "",
          sizeMb: null,
          inUse: Boolean(provider.inUse),
          downloading: false,
          realtime: null,
          keepsUp: null,
          recommended: false,
        },
      ]
  return (
    <>
      <p className="px-2.5 pt-3 pb-1 text-[13px] font-semibold text-muted-foreground">
        {provider.label}
      </p>
      {provider.keyless && (
        <p className="px-2.5 pb-1 text-[13px] text-muted-foreground">
          This host holds no key for it.
        </p>
      )}
      {rows.map((row) => (
        <Row
          key={`${provider.name}/${row.name}`}
          provider={provider}
          row={row}
          saving={saving}
          onPick={() => onPick(provider.name, row.name)}
        />
      ))}
    </>
  )
}

function Row({
  provider,
  row,
  saving,
  onPick,
}: {
  provider: SpeechProvider
  row: SpeechModelRow
  saving: boolean
  onPick: () => void
}) {
  const chosen = row.name ? modelChosen(provider, row) : provider.chosen && provider.inUse === ""
  const mark = row.name ? modelMark(row) : provider.chosen ? "In use" : null
  const title = row.name || "Its default model"
  const detail = [row.name ? modelDetail(row) : "", mark ?? ""].filter(Boolean).join(" · ")
  return (
    <button
      type="button"
      aria-pressed={chosen}
      aria-label={`Choose ${title} on ${provider.label}`}
      disabled={provider.keyless || saving}
      onClick={onPick}
      className={cn(
        "flex min-h-[60px] items-center gap-3 rounded-2xl px-2.5 py-2 text-left disabled:opacity-60",
        chosen ? "bg-success/10" : "hover:bg-accent",
      )}
    >
      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="truncate text-[15px] font-medium">{title}</span>
        {detail && <span className="text-[13px] text-muted-foreground">{detail}</span>}
      </span>
      {chosen && <CheckIcon aria-label="Chosen" className="size-5 shrink-0 text-success-ink" />}
    </button>
  )
}

function Note({ children }: { children: ReactNode }) {
  return <p className="px-2.5 py-6 text-center text-[15px] text-muted-foreground">{children}</p>
}
