/**
 * Settings › Dictation's Transcription model card: the model this phone recommends, whether it is
 * downloaded, and the controls to download, delete or pick another one. Presentational; the
 * section wiring the phone passes the state and the presses.
 */
import { CheckIcon, ChevronRightIcon, DownloadIcon, Trash2Icon } from "lucide-react"

import { BottomSheet } from "@/components/sheets"
import {
  localModel,
  modelDetail,
  statusOf,
  type LocalModelId,
  type LocalModelStatus,
  type LocalModelsState,
} from "@/lib/local-model"
import { cn } from "@/lib/utils"

function statusLabel(status: LocalModelStatus | undefined): string {
  if (!status) return "Checking…"
  if (status.phase === "ready") return "Downloaded"
  if (status.phase === "downloading") return `Downloading ${status.progress ?? 0}%`
  if (status.phase === "error") return "Download failed"
  return "Not downloaded"
}

export interface LocalModelCardProps {
  state?: LocalModelsState
  busy?: boolean
  onDownload: (id: LocalModelId) => void
  onDelete: (id: LocalModelId) => void
  onOpenPicker: () => void
}

export function LocalModelCard({
  state,
  busy = false,
  onDownload,
  onDelete,
  onOpenPicker,
}: LocalModelCardProps) {
  const selectedId = state?.selected ?? state?.recommended ?? "full"
  const recommendedId = state?.recommended ?? "full"
  const model = localModel(selectedId)
  if (!model) return null
  const status = statusOf(state, selectedId)
  const recommended = selectedId === recommendedId
  const downloading = status?.phase === "downloading"
  return (
    <div className="flex flex-col gap-3 rounded-3xl bg-card p-[18px] ring-1 ring-border">
      <div className="flex items-center gap-3">
        <span className="text-[15px] font-medium">Transcription model</span>
        <span
          className={cn(
            "ml-auto rounded-full px-2.5 py-[5px] text-xs font-semibold whitespace-nowrap",
            status?.phase === "ready"
              ? "bg-success/12 text-success-ink"
              : status?.phase === "error"
                ? "bg-destructive/12 text-destructive-ink"
                : "bg-muted text-muted-foreground",
          )}
        >
          {statusLabel(status)}
        </span>
      </div>
      <div className="flex items-start gap-3">
        <span className="flex min-w-0 flex-1 flex-col gap-0.5">
          <span className="flex items-center gap-2">
            <span className="text-[15px] font-medium">{model.title}</span>
            {recommended && (
              <span className="rounded-full bg-success/12 px-2 py-0.5 text-[11px] font-semibold text-success-ink">
                Recommended
              </span>
            )}
          </span>
          <span className="text-[13px] leading-[1.4] text-muted-foreground">
            {modelDetail(model, recommended)}
          </span>
          {status?.phase === "error" && status.error && (
            <span className="text-[13px] leading-[1.4] text-destructive-ink">{status.error}</span>
          )}
          {downloading && (
            <span
              aria-hidden
              className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-muted"
            >
              <span
                className="block h-full rounded-full bg-success-ink transition-[width] motion-reduce:transition-none"
                style={{ width: `${Math.max(0, Math.min(100, status.progress ?? 0))}%` }}
              />
            </span>
          )}
        </span>
        {status?.phase === "ready" ? (
          <button
            type="button"
            aria-label={`Delete ${model.title}`}
            disabled={busy}
            onClick={() => onDelete(model.id)}
            className="inline-flex h-11 shrink-0 items-center gap-1.5 rounded-full bg-muted px-3.5 text-[14px] font-medium whitespace-nowrap disabled:opacity-60"
          >
            <Trash2Icon aria-hidden className="size-4" />
            Delete
          </button>
        ) : (
          <button
            type="button"
            aria-label={`Download ${model.title}`}
            disabled={busy || downloading}
            onClick={() => onDownload(model.id)}
            className="inline-flex h-11 shrink-0 items-center gap-1.5 rounded-full bg-success-ink px-3.5 text-[14px] font-semibold whitespace-nowrap text-background disabled:opacity-60"
          >
            <DownloadIcon aria-hidden className="size-4" />
            {downloading ? "Downloading" : "Download"}
          </button>
        )}
      </div>
      <button
        type="button"
        aria-label="Choose model"
        onClick={onOpenPicker}
        className="flex min-h-[48px] items-center gap-3 border-t border-border pt-2 text-left"
      >
        <span className="flex-1 text-[15px]">Choose model</span>
        <span className="text-[13px] text-muted-foreground">{model.sizeLabel}</span>
        <ChevronRightIcon aria-hidden className="size-4 text-muted-foreground" />
      </button>
    </div>
  )
}

/** The sheet of every model this phone can download, grouped by the one it recommends. */
export function LocalModelSheet({
  state,
  onPick,
  onClose,
}: {
  state?: LocalModelsState
  onPick: (id: LocalModelId) => void
  onClose: () => void
}) {
  const recommendedId = state?.recommended ?? "full"
  const selectedId = state?.selected ?? recommendedId
  return (
    <BottomSheet label="Transcription model" onClose={onClose}>
      <p className="px-1 text-lg font-semibold">Transcription model</p>
      <p className="px-1 pt-0.5 pb-2 text-sm text-muted-foreground">
        This phone only. Downloads happen over Wi-Fi.
      </p>
      {(["full", "lite"] as LocalModelId[]).map((id) => {
        const model = localModel(id)
        if (!model) return null
        const chosen = id === selectedId
        const status = statusOf(state, id)
        return (
          <button
            key={id}
            type="button"
            aria-pressed={chosen}
            onClick={() => onPick(id)}
            className={cn(
              "flex min-h-[60px] items-center gap-3 rounded-[14px] px-2.5 text-left",
              chosen ? "bg-success/10" : "hover:bg-accent",
            )}
          >
            <span className="flex min-w-0 flex-1 flex-col">
              <span className="text-[15px] font-medium">{model.title}</span>
              <span className="text-[13px] text-muted-foreground">
                {modelDetail(model, id === recommendedId)}
              </span>
            </span>
            {status?.phase === "ready" && (
              <span className="text-[12px] whitespace-nowrap text-muted-foreground">Downloaded</span>
            )}
            {chosen && <CheckIcon aria-label="Chosen" className="size-5 text-success-ink" />}
          </button>
        )
      })}
    </BottomSheet>
  )
}
