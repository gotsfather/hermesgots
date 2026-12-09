/**
 * A canvas's marks, drawn once for every head that carries them (ADR 0130): Pin, Archive and Delete,
 * the question the delete opens, and the sentence its answer leaves.
 *
 * The title beside it stays the canvas's options door, so a head holds one door to the sheet and one
 * to the actions rather than two of either. Both of the canvas's screens draw this — the page's head
 * and the edit chat's — since a canvas is put away or deleted from wherever the reader is, and the
 * question and the toast travel with the row that opens them so neither screen can word them its own.
 *
 * What a press writes is the caller's: `onUpdate` writes the mark and `onRemove` deletes the canvas
 * and leaves for the list. A mark the host refuses leaves the record it holds, and the delete's
 * sentence is said only once the write landed.
 */
import { HousePlusIcon, Trash2Icon } from "lucide-react"
import { useState } from "react"

import { BarMenu, archiveItem, pinItem } from "@/components/chat/bar-menu"
import { ConfirmDestructive } from "@/components/confirm-destructive"
import type { Canvas, CanvasChanges } from "@/lib/canvases"
import { canPinCanvas, pinCanvasShortcut } from "@/lib/canvas-shortcut"
import { quietly } from "@/lib/report"
import { tell } from "@/lib/tell"

export function CanvasMenu({
  canvas,
  onUpdate,
  onRemove,
}: {
  canvas: Canvas
  /** Writes the canvas's record; the host's answer is what the screens redraw from. */
  onUpdate: (changes: CanvasChanges) => Promise<void>
  /** Deletes the canvas and takes the reader to the list. */
  onRemove: () => Promise<unknown>
}) {
  const [deleting, setDeleting] = useState(false)
  const [pinning, setPinning] = useState(false)
  const mark = (changes: CanvasChanges) => void onUpdate(changes).catch(quietly("Marking a canvas"))
  const remove = async () => {
    await onRemove()
    tell.success("Canvas deleted.")
  }
  // The phone's own dialog is the confirmation, so the app says nothing when the request is sent; a
  // launcher that won't pin, or a build too old to, is what it can honestly report.
  const pin = async () => {
    if (pinning) return
    setPinning(true)
    try {
      await pinCanvasShortcut(canvas)
    } catch (error) {
      const reason = error instanceof Error ? error.message : ""
      tell.error(reason || "Couldn't add this canvas to your home screen.")
    } finally {
      setPinning(false)
    }
  }
  return (
    <>
      <BarMenu
        label="Canvas options"
        above={
          canPinCanvas()
            ? [
                {
                  id: "home",
                  label: "Add to Home Screen",
                  icon: HousePlusIcon,
                  onSelect: () => void pin(),
                },
              ]
            : []
        }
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
