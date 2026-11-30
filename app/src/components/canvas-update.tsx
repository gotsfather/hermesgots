import { useEffect, useReducer, useState } from "react"

import { Banner } from "@/components/banner"
import { Button } from "@/components/ui/button"
import type { CanvasUpdateCheck } from "@/lib/hermes"
import { checkGalleryUpdate, updateFromGallery, type Canvas } from "@/lib/canvases"
import type { RefusalHold } from "@/lib/refusal"
import { quietly } from "@/lib/report"

/** How long an answer about one canvas at one version stands before the host is asked again. */
const ANSWER_MS = 5 * 60_000

const answers = new Map<string, { value: CanvasUpdateCheck; at: number }>()

function held(key: string): CanvasUpdateCheck | undefined {
  const found = answers.get(key)
  return found && Date.now() - found.at < ANSWER_MS ? found.value : undefined
}

function remember(key: string, value: CanvasUpdateCheck) {
  answers.delete(key)
  answers.set(key, { value, at: Date.now() })
  if (answers.size > 50) answers.delete(answers.keys().next().value as string)
}

/**
 * The notice a canvas installed from the Gallery wears once the store holds a newer version of it
 * (`canvas_gallery_updates`, ADR 0181). The answer is the host's about one canvas at one installed
 * version under one plugin version, so a change to any of the three asks again; Update writes the
 * newer page as the canvas's next version, which Undo takes back, and a version that needs a newer
 * plugin says so with nothing to press.
 */
export function GalleryUpdateBanner({
  canvas,
  enabled,
  plugin,
  hold,
}: {
  canvas: Canvas
  enabled: boolean
  plugin: string | null
  /** The page's own refusal, which an update the host refused is said in. */
  hold: RefusalHold
}) {
  const installed = canvas.source?.version
  const key = installed ? `${canvas.id}\n${installed}\n${plugin ?? ""}` : ""
  const [busy, setBusy] = useState(false)
  const [, redraw] = useReducer((n: number) => n + 1, 0)

  useEffect(() => {
    if (!enabled || !key || held(key)) return
    const controller = new AbortController()
    checkGalleryUpdate(canvas.id, controller.signal).then((value) => {
      if (controller.signal.aborted) return
      remember(key, value)
      redraw()
    }, quietly("Checking a Gallery canvas's update"))
    return () => controller.abort()
  }, [canvas.id, key, enabled])

  const answer = enabled && key ? held(key) : undefined
  if (!answer?.latest) return null
  const latest = answer.latest

  const update = async () => {
    if (busy) return
    setBusy(true)
    try {
      if (await hold.write("update the canvas", () => updateFromGallery(canvas.id))) {
        remember(`${canvas.id}\n${latest}\n${plugin ?? ""}`, {})
      } else {
        // A refusal that says the fact is gone (the store dropped it, another device updated it)
        // would only repeat on the next press.
        remember(key, {})
        redraw()
      }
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
      <span data-canvas-update-notice={latest}>
        {answer.needs
          ? `Version ${latest} is in the Gallery. It needs plugin ${answer.needs}.`
          : `Version ${latest} is in the Gallery.`}
      </span>
    </Banner>
  )
}
