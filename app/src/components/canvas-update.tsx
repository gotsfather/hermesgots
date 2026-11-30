import { useEffect, useState } from "react"

import { Banner } from "@/components/banner"
import { Button } from "@/components/ui/button"
import type { CanvasUpdateCheck } from "@/lib/hermes"
import { checkGalleryUpdate, updateFromGallery, type Canvas } from "@/lib/canvases"
import type { RefusalHold } from "@/lib/refusal"

/**
 * The notice a canvas installed from the Gallery wears once the store holds a newer version of it
 * (`canvas_gallery_updates`, ADR 0181). The host is asked once each time the installed version
 * changes; Update writes the newer page as the canvas's next version, which Undo takes back, and a
 * version that needs a newer plugin says so with nothing to press.
 */
export function GalleryUpdateBanner({
  canvas,
  enabled,
  hold,
}: {
  canvas: Canvas
  /** The bot advertises the feature, the page is the current one and its host is answering. */
  enabled: boolean
  /** The page's own refusal, which an update the host refused is said in. */
  hold: RefusalHold
}) {
  const installed = canvas.source?.version
  const [check, setCheck] = useState<{ of: string; answer: CanvasUpdateCheck } | null>(null)
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    if (!enabled || !installed) return
    let live = true
    checkGalleryUpdate(canvas.id).then(
      (answer) => live && setCheck({ of: `${canvas.id}:${installed}`, answer }),
      () => undefined,
    )
    return () => {
      live = false
    }
  }, [canvas.id, installed, enabled])

  // An answer about another canvas, or about the version this one has since moved past, says nothing.
  const answer = check?.of === `${canvas.id}:${installed}` ? check.answer : null
  if (!enabled || !answer?.latest) return null

  const update = async () => {
    if (busy) return
    setBusy(true)
    try {
      await hold.write("update the canvas", () => updateFromGallery(canvas.id))
    } finally {
      setBusy(false)
    }
  }

  return (
    <Banner
      tone="info"
      className="mb-2"
      actionKind="button"
      action={
        answer.needs ? undefined : (
          <Button
            size="sm"
            variant="outline"
            type="button"
            data-canvas-update
            disabled={busy || Boolean(canvas.build)}
            onClick={() => void update()}
          >
            Update
          </Button>
        )
      }
    >
      <span data-canvas-update-notice={answer.latest}>
        {answer.needs
          ? `Version ${answer.latest} is in the Gallery. It needs plugin ${answer.needs}.`
          : `Version ${answer.latest} is in the Gallery.`}
      </span>
    </Banner>
  )
}
