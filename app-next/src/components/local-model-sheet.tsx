/**
 * The model picker sheet: the transcription models this phone can download, then how a local
 * take's words are cleaned up — Normal as heard, or Smart with its own downloaded model. Only a
 * downloaded row can be chosen; each row owns its download, percent and delete action.
 */
import { CheckIcon, DownloadIcon, Trash2Icon } from "lucide-react"

import { BottomSheet } from "@/components/sheets"
import {
  APPLE_MODEL,
  SMART_MODEL_ID,
  chosenCleanup,
  chosenModelId,
  localModel,
  pickerDetail,
  selectableModel,
  speechModelsFor,
  statusOf,
  type CleanupMode,
  type LocalModelId,
  type LocalModelsState,
} from "@/lib/local-model"
import { cn } from "@/lib/utils"

export function LocalModelSheet({
  state,
  smartCleanup = false,
  busy = false,
  onPick,
  onCleanup,
  onDownload,
  onDelete,
  onClose,
}: {
  state?: LocalModelsState
  /** Whether Developer's Smart Cleanup switch is on; off hides the Cleanup section. */
  smartCleanup?: boolean
  busy?: boolean
  onPick: (id: LocalModelId) => void
  onCleanup: (mode: CleanupMode) => void
  onDownload: (id: LocalModelId) => void
  onDelete: (id: LocalModelId) => void
  onClose: () => void
}) {
  const selectedId = chosenModelId(state)
  const cleanup = chosenCleanup(state, smartCleanup)
  const smart = localModel(SMART_MODEL_ID)
  const smartStatus = statusOf(state, SMART_MODEL_ID)
  const smartChosen = cleanup === "smart"
  const anyDownloading = state?.models.some((one) => one.phase === "downloading") ?? false
  return (
    <BottomSheet label="Model" onClose={onClose}>
      <p className="px-1 pb-2 text-lg font-semibold">Model</p>
      {speechModelsFor(state).map((model) => {
        const id = model.id
        const chosen = id === selectedId
        const status = statusOf(state, id)
        const downloading = status?.phase === "downloading"
        const ready = selectableModel(state, id)
        const words = (
          <span className="flex min-w-0 flex-1 flex-col">
            <span className="text-[15px] font-medium">{model.title}</span>
            <span className="text-[13px] text-muted-foreground">{pickerDetail(model)}</span>
          </span>
        )
        return (
          <div
            key={id}
            className={cn(
              "flex min-h-[60px] items-center gap-2 rounded-[14px] pr-1",
              chosen ? "bg-success/10" : "hover:bg-accent",
            )}
          >
            {ready ? (
              <>
                <button
                  type="button"
                  aria-pressed={chosen}
                  aria-label={`Choose ${model.title}`}
                  onClick={() => onPick(id)}
                  className="flex min-h-[60px] min-w-0 flex-1 items-center gap-3 bg-transparent py-0 pr-1 pl-2.5 text-left"
                >
                  {words}
                  {chosen && (
                    <CheckIcon aria-label="Chosen" className="size-5 shrink-0 text-success-ink" />
                  )}
                </button>
                {/* macOS keeps Apple's model, so there is nothing of ours to delete. */}
                {id !== APPLE_MODEL.id && (
                  <button
                    type="button"
                    aria-label={`Delete ${model.title}`}
                    disabled={busy}
                    onClick={() => onDelete(id)}
                    className="inline-flex size-11 shrink-0 items-center justify-center rounded-full bg-muted p-0 disabled:opacity-60"
                  >
                    <Trash2Icon aria-hidden className="size-4" />
                  </button>
                )}
              </>
            ) : (
              <button
                type="button"
                aria-label={`Download ${model.title}`}
                disabled={busy || downloading || anyDownloading || !state}
                onClick={() => onDownload(id)}
                className="group flex min-h-[60px] min-w-0 flex-1 items-center gap-3 rounded-[14px] bg-transparent py-0 pr-1 pl-2.5 text-left disabled:opacity-60"
              >
                {words}
                {downloading ? (
                  <span className="shrink-0 pr-2 text-[12px] whitespace-nowrap text-muted-foreground">
                    {status?.progress ?? 0}%
                  </span>
                ) : (
                  <span
                    aria-hidden
                    className="inline-flex size-11 shrink-0 items-center justify-center rounded-full p-0 text-muted-foreground group-hover:bg-muted group-hover:text-foreground dark:group-hover:bg-muted/50"
                  >
                    <DownloadIcon className="size-4" />
                  </span>
                )}
              </button>
            )}
          </div>
        )
      })}
      {smartCleanup && (
        <>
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
              {selectableModel(state, SMART_MODEL_ID) ? (
                <>
                  <button
                    type="button"
                    aria-pressed={smartChosen}
                    aria-label="Choose Smart"
                    onClick={() => onCleanup("smart")}
                    className="flex min-h-[60px] min-w-0 flex-1 items-center gap-3 bg-transparent py-0 pr-1 pl-2.5 text-left"
                  >
                    <span className="flex min-w-0 flex-1 flex-col">
                      <span className="text-[15px] font-medium">{smart.title}</span>
                      <span className="text-[13px] text-muted-foreground">
                        {pickerDetail(smart)}
                      </span>
                    </span>
                    {smartChosen && (
                      <CheckIcon aria-label="Chosen" className="size-5 shrink-0 text-success-ink" />
                    )}
                  </button>
                  <button
                    type="button"
                    aria-label={`Delete ${smart.title}`}
                    disabled={busy}
                    onClick={() => onDelete(SMART_MODEL_ID)}
                    className="inline-flex size-11 shrink-0 items-center justify-center rounded-full bg-muted p-0 disabled:opacity-60"
                  >
                    <Trash2Icon aria-hidden className="size-4" />
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  aria-label={`Download ${smart.title}`}
                  disabled={
                    busy || smartStatus?.phase === "downloading" || anyDownloading || !state
                  }
                  onClick={() => onDownload(SMART_MODEL_ID)}
                  className="group flex min-h-[60px] min-w-0 flex-1 items-center gap-3 rounded-[14px] bg-transparent py-0 pr-1 pl-2.5 text-left disabled:opacity-60"
                >
                  <span className="flex min-w-0 flex-1 flex-col">
                    <span className="text-[15px] font-medium">{smart.title}</span>
                    <span className="text-[13px] text-muted-foreground">{pickerDetail(smart)}</span>
                  </span>
                  {smartStatus?.phase === "downloading" ? (
                    <span className="shrink-0 pr-2 text-[12px] whitespace-nowrap text-muted-foreground">
                      {smartStatus.progress ?? 0}%
                    </span>
                  ) : (
                    <span
                      aria-hidden
                      className="inline-flex size-11 shrink-0 items-center justify-center rounded-full p-0 text-muted-foreground group-hover:bg-muted group-hover:text-foreground dark:group-hover:bg-muted/50"
                    >
                      <DownloadIcon className="size-4" />
                    </span>
                  )}
                </button>
              )}
            </div>
          )}
        </>
      )}
    </BottomSheet>
  )
}
