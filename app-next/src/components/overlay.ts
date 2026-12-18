/**
 * Base UI's open state for the app's overlays. A layer stays mounted through `Presence` while it
 * leaves, so the layer's open state also follows the closing context, and every dismissal request
 * goes through Base UI's `onOpenChange`.
 */
import { useCallback, useState } from "react"

import { useClosing } from "@/lib/motion"

export function useOverlayOpen(onClose?: () => void) {
  const closing = useClosing()
  const [dismissed, setDismissed] = useState(false)
  const open = !closing && !dismissed
  const onOpenChange = useCallback(
    (next: boolean) => {
      if (next) return
      setDismissed(true)
      onClose?.()
    },
    [onClose],
  )
  return { open, closing: closing || dismissed, onOpenChange }
}
