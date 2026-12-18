import type { ReactNode } from "react"

/** The slots a hub place hands back to the shared Hub frame. */
export interface PlaceSlots {
  body: ReactNode
  dock?: ReactNode
  over?: ReactNode
  wide?: "scroll" | "fill"
}
