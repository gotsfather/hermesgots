/**
 * A canvas's marks, drawn once for every head that carries them (ADR 0130): Export where the host
 * saves one, Pin and Archive over a rule, Delete under it, the question the delete opens, and the
 * sentence its answer leaves (ADR 0233).
 *
 * The title beside it stays the canvas's options door, so a head holds one door to the sheet and one
 * to the actions rather than two of either. Both of the canvas's screens draw this — the page's head
 * and the edit chat's — since a canvas is saved, put away or deleted from wherever the reader is, and
 * the question and the toast travel with the row that opens them so neither screen can word them its
 * own.
 *
 * What a press writes is the caller's: `onUpdate` writes the mark and `onRemove` deletes the canvas
 * and leaves for the list. A mark the host refuses leaves the record it holds, and the delete's
 * sentence is said only once the write landed. Export is offered only where the host advertises
 * `canvas_transfer` and the canvas has a page to save, since a file of nothing is no file.
 */
import { DownloadIcon, Trash2Icon } from "lucide-react"
import { useState } from "react"

import { CanvasExport } from "@/components/canvas-export"
import { BarMenu, archiveItem, pinItem, type BarMenuItem } from "@/components/chat/bar-menu"
import { ConfirmDestructive } from "@/components/confirm-destructive"
import type { Canvas, CanvasChanges } from "@/lib/canvases"
import { quietly } from "@/lib/report"
import { tell } from "@/lib/tell"

export function CanvasMenu({
  canvas,
  exportable = false,
  onUpdate,
  onRemove,
}: {
  canvas: Canvas
  /** Whether this bot's host saves a canvas as a file (`canvas_transfer`), which offers Export. */
  exportable?: boolean
  /** Writes the canvas's record; the host's answer is what the screens redraw from. */
  onUpdate: (changes: CanvasChanges) => Promise<void>
  /** Deletes the canvas and takes the reader to the list. */
  onRemove: () => Promise<unknown>
}) {
  const [deleting, setDeleting] = useState(false)
  const [exporting, setExporting] = useState(false)
  const mark = (changes: CanvasChanges) => void onUpdate(changes).catch(quietly("Marking a canvas"))
  const remove = async () => {
    await onRemove()
    tell.success("Canvas deleted.")
  }
  const above: BarMenuItem[] =
    exportable && canvas.version > 0
      ? [
          {
            id: "export",
            label: "Export",
            icon: DownloadIcon,
            onSelect: () => setExporting(true),
          },
        ]
      : []
  return (
    <>
      <BarMenu
        label="Canvas options"
        above={above}
        marks={[
          pinItem(canvas.pinned, () => mark({ pinned: !canvas.pinned })),
          archiveItem(canvas.archived, () => mark({ archived: !canvas.archived })),
        ]}
        danger={[
          {
            id: "delete",
            label: "Delete",
            icon: Trash2Icon,
            onSelect: () => setDeleting(true),
          },
        ]}
      />
      {exporting && (
        <CanvasExport
          onClose={() => setExporting(false)}
          canvasId={canvas.id}
          title={canvas.title}
        />
      )}
      <ConfirmDestructive
        open={deleting}
        onOpenChange={setDeleting}
        title={`Delete ${canvas.title}?`}
        description="Its page, its data and its chat go with it. This can't be undone."
        confirmLabel="Delete"
        cancelLabel="Keep it"
        onConfirm={remove}
      />
    </>
  )
}
