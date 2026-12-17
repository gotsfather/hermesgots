/**
 * The model picker sheet: every model this phone can download, the one it has chosen marked with a
 * tick, and the action that fits its state — Download when missing, percent while downloading, or a
 * Delete icon once it is ready. Only a downloaded model can be chosen.
 */
import { CheckIcon, DownloadIcon, Trash2Icon } from "lucide-react"

import { BottomSheet } from "@/components/sheets"
import {
  chosenModelId,
  localModel,
  pickerDetail,
  selectableModel,
  statusOf,
  type LocalModelId,
  type LocalModelsState,
} from "@/lib/local-model"
import { cn } from "@/lib/utils"

export function LocalModelSheet({
  state,
  busy = false,
  onPick,
  onDownload,
  onDelete,
  onClose,
}: {
  state?: LocalModelsState
  busy?: boolean
  onPick: (id: LocalModelId) => void
  onDownload: (id: LocalModelId) => void
  onDelete: (id: LocalModelId) => void
  onClose: () => void
}) {
  const selectedId = chosenModelId(state)
  const anyDownloading = state?.models.some((one) => one.phase === "downloading") ?? false
  return (
    <BottomSheet label="Model" onClose={onClose}>
      <p className="px-1 pb-2 text-lg font-semibold">Model</p>
      {(["full", "lite"] as LocalModelId[]).map((id) => {
        const model = localModel(id)
        if (!model) return null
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
                <button
                  type="button"
                  aria-label={`Delete ${model.title}`}
                  disabled={busy}
                  onClick={() => onDelete(id)}
                  className="inline-flex size-11 shrink-0 items-center justify-center rounded-full bg-muted p-0 disabled:opacity-60"
                >
                  <Trash2Icon aria-hidden className="size-4" />
                </button>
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
    </BottomSheet>
  )
}
