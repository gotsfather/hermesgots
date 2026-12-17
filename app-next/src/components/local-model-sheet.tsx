/**
 * The model picker sheet: the transcription models this phone can download, then how a local
 * take's words are cleaned up — Normal as heard, or Smart with its own downloaded model. Only a
 * downloaded row can be chosen; each row owns its download, percent and delete action.
 */
import { CheckIcon, DownloadIcon, Trash2Icon } from "lucide-react"

import { BottomSheet } from "@/components/sheets"
import {
  SMART_MODEL_ID,
  SPEECH_MODELS,
  chosenCleanup,
  chosenModelId,
  localModel,
  pickerDetail,
  selectableModel,
  statusOf,
  type CleanupMode,
  type LocalModelId,
  type LocalModelsState,
} from "@/lib/local-model"
import { cn } from "@/lib/utils"

export function LocalModelSheet({
  state,
  busy = false,
  onPick,
  onCleanup,
  onDownload,
  onDelete,
  onClose,
}: {
  state?: LocalModelsState
  busy?: boolean
  onPick: (id: LocalModelId) => void
  onCleanup: (mode: CleanupMode) => void
  onDownload: (id: LocalModelId) => void
  onDelete: (id: LocalModelId) => void
  onClose: () => void
}) {
  const recommendedId = state?.recommended ?? "full"
  const selectedId = chosenModelId(state)
  const cleanup = chosenCleanup(state)
  const smart = localModel(SMART_MODEL_ID)
  const smartStatus = statusOf(state, SMART_MODEL_ID)
  const smartChosen = cleanup === "smart"
  const anyDownloading = state?.models.some((one) => one.phase === "downloading") ?? false
  return (
    <BottomSheet label="Model" onClose={onClose}>
      <p className="px-1 pb-2 text-lg font-semibold">Model</p>
      {SPEECH_MODELS.map((model) => {
        const id = model.id
        const chosen = id === selectedId
        const status = statusOf(state, id)
        const ready = selectableModel(state, id)
        return (
          <div
            key={id}
            className={cn(
              "flex min-h-[60px] items-center gap-2 rounded-[14px] pr-1",
              chosen ? "bg-success/10" : "hover:bg-accent",
            )}
          >
            <button
              type="button"
              aria-pressed={chosen}
              aria-label={`Choose ${model.title}`}
              disabled={!ready}
              onClick={() => {
                if (ready) onPick(id)
              }}
              className="flex min-h-[60px] min-w-0 flex-1 items-center gap-3 bg-transparent py-0 pr-1 pl-2.5 text-left disabled:opacity-60"
            >
              <span className="flex min-w-0 flex-1 flex-col">
                <span className="text-[15px] font-medium">{model.title}</span>
                <span className="text-[13px] text-muted-foreground">
                  {pickerDetail(model, id === recommendedId)}
                </span>
              </span>
              {chosen && (
                <CheckIcon aria-label="Chosen" className="size-5 shrink-0 text-success-ink" />
              )}
            </button>
            <RowAction
              id={id}
              title={model.title}
              status={status}
              busy={busy}
              anyDownloading={anyDownloading}
              hasState={Boolean(state)}
              onDownload={onDownload}
              onDelete={onDelete}
            />
          </div>
        )
      })}
      <p className="border-t border-border px-1 pt-3 pb-1 text-xs font-semibold text-muted-foreground">
        Cleanup
      </p>
      <div
        className={cn(
          "flex min-h-[60px] items-center gap-2 rounded-[14px] pr-1",
          cleanup === "normal" ? "bg-success/10" : "hover:bg-accent",
        )}
      >
        <button
          type="button"
          aria-pressed={cleanup === "normal"}
          aria-label="Choose Normal"
          onClick={() => onCleanup("normal")}
          className="flex min-h-[60px] min-w-0 flex-1 items-center gap-3 bg-transparent py-0 pr-1 pl-2.5 text-left"
        >
          <span className="flex min-w-0 flex-1 flex-col">
            <span className="text-[15px] font-medium">Normal</span>
            <span className="text-[13px] text-muted-foreground">
              Transcribe your recordings as spoken
            </span>
          </span>
          {cleanup === "normal" && (
            <CheckIcon aria-label="Chosen" className="size-5 shrink-0 text-success-ink" />
          )}
        </button>
      </div>
      {smart && (
        <div
          className={cn(
            "flex min-h-[60px] items-center gap-2 rounded-[14px] pr-1",
            smartChosen ? "bg-success/10" : "hover:bg-accent",
          )}
        >
          <button
            type="button"
            aria-pressed={smartChosen}
            aria-label="Choose Smart"
            disabled={!selectableModel(state, SMART_MODEL_ID)}
            onClick={() => {
              if (selectableModel(state, SMART_MODEL_ID)) onCleanup("smart")
            }}
            className="flex min-h-[60px] min-w-0 flex-1 items-center gap-3 bg-transparent py-0 pr-1 pl-2.5 text-left disabled:opacity-60"
          >
            <span className="flex min-w-0 flex-1 flex-col">
              <span className="text-[15px] font-medium">{smart.title}</span>
              <span className="text-[13px] text-muted-foreground">
                {pickerDetail(smart, false)}
              </span>
            </span>
            {smartChosen && (
              <CheckIcon aria-label="Chosen" className="size-5 shrink-0 text-success-ink" />
            )}
          </button>
          <RowAction
            id={SMART_MODEL_ID}
            title={smart.title}
            status={smartStatus}
            busy={busy}
            anyDownloading={anyDownloading}
            hasState={Boolean(state)}
            onDownload={onDownload}
            onDelete={onDelete}
          />
        </div>
      )}
    </BottomSheet>
  )
}

/** A model row's action at its end: Delete once ready, percent while downloading, else Download. */
function RowAction({
  id,
  title,
  status,
  busy,
  anyDownloading,
  hasState,
  onDownload,
  onDelete,
}: {
  id: LocalModelId
  title: string
  status?: { phase: string; progress?: number }
  busy: boolean
  anyDownloading: boolean
  hasState: boolean
  onDownload: (id: LocalModelId) => void
  onDelete: (id: LocalModelId) => void
}) {
  if (status?.phase === "ready")
    return (
      <button
        type="button"
        aria-label={`Delete ${title}`}
        disabled={busy}
        onClick={() => onDelete(id)}
        className="inline-flex size-11 shrink-0 items-center justify-center rounded-full bg-muted p-0 disabled:opacity-60"
      >
        <Trash2Icon aria-hidden className="size-4" />
      </button>
    )
  if (status?.phase === "downloading")
    return (
      <span className="shrink-0 pr-2 text-[12px] whitespace-nowrap text-muted-foreground">
        {status.progress ?? 0}%
      </span>
    )
  return (
    <button
      type="button"
      aria-label={`Download ${title}`}
      disabled={busy || anyDownloading || !hasState}
      onClick={() => onDownload(id)}
      className="inline-flex size-11 shrink-0 items-center justify-center rounded-full bg-success-ink p-0 text-background disabled:opacity-60"
    >
      <DownloadIcon aria-hidden className="size-4" />
    </button>
  )
}
