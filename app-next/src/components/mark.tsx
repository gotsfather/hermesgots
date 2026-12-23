import { Navigate, type NavigateProps } from "react-router"

import { useBootHold } from "@/lib/boot"

/** The new app's mark, pulsing while there is nothing to draw yet: who is signed in, or the bots. */
export function Mark() {
  useBootHold()
  return (
    <main className="flex min-h-dvh items-center justify-center bg-background">
      <img src="/mark.svg" alt="Gots" width={96} height={96} className="setup-pulse size-24" />
    </main>
  )
}

/**
 * A redirect that keeps the mark up until it lands. A bare `Navigate` draws nothing for a frame or
 * two, which the intro (`lib/boot.ts`) would take for the first screen.
 */
export function Redirect(props: NavigateProps) {
  return (
    <>
      <Navigate {...props} />
      <Mark />
    </>
  )
}
