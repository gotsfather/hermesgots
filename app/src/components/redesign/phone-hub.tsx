/**
 * A bot's hub on a phone, the frame every phone screen in the redesign is drawn in: the floating
 * header on top, the screen's own content scrolling under it, and at the bottom whatever docks there
 * (the composer, a docked card, a selection bar) over the row of five places.
 */
import type { ReactNode } from "react"

import { cn } from "@/lib/utils"
import type { Bot } from "./bots"
import { FloatingHeader } from "./floating-header"
import { HubScope } from "./hub-scope"
import { PlacesRow } from "./places-row"
import type { Place } from "./places"

interface PhoneHubProps {
  bot: Bot
  others?: number
  place?: Place
  waiting?: number
  /** Roster, or anything else that hangs from the face. */
  roster?: ReactNode
  rosterOpen?: boolean
  holding?: boolean
  onFaceHold?: () => void
  onFaceTap?: () => void
  onMenu?: () => void
  dock?: ReactNode
  /** Sheets, toasts, a drawer: anything drawn over the whole frame. */
  over?: ReactNode
  /** Hides the floating header, for a screen with a bar of its own. */
  bare?: boolean
  children: ReactNode
  className?: string
}

export function PhoneHub({
  bot,
  others = 0,
  place = "chat",
  waiting,
  roster,
  rosterOpen,
  holding,
  onFaceHold,
  onFaceTap,
  onMenu,
  dock,
  over,
  bare,
  children,
  className,
}: PhoneHubProps) {
  return (
    <HubScope
      bot={bot}
      className={cn("relative flex size-full flex-col bg-background text-foreground", className)}
    >
      {!bare && (
        <FloatingHeader
          bot={bot}
          others={others}
          open={rosterOpen}
          holding={holding}
          onFaceHold={onFaceHold}
          onFaceTap={onFaceTap}
          onMenu={onMenu}
        >
          {roster}
        </FloatingHeader>
      )}
      <main className={cn("min-h-0 flex-1 overflow-y-auto px-4 pb-4", bare ? "pt-4" : "pt-20")}>
        {children}
      </main>
      {dock && <div className="pb-2">{dock}</div>}
      <PlacesRow current={place} waiting={waiting} className="mt-3 mb-2" />
      {over}
    </HubScope>
  )
}

/** A short note at the bottom of the frame, as the app's toasts are. */
export function Toast({ children }: { children: ReactNode }) {
  return (
    <p
      role="status"
      className="absolute inset-x-0 bottom-36 z-40 mx-auto w-max max-w-[340px] rounded-full bg-foreground px-4 py-2 text-center text-sm text-background shadow-lg"
    >
      {children}
    </p>
  )
}
