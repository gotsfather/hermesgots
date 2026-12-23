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

/** The mark at the top of Lineup's rail, the size of the bot's face it stands in for. */
// oxlint-disable-next-line react/only-export-components
export const RAIL_MARK = <img src="/mark.svg" alt="" width={44} height={44} className="size-11" />

/** The app's mark and name, where Lineup has no bot to head the sidebar. A press goes to Bots. */
export function GotsHead({ onHome }: { onHome?: () => void }) {
  return (
    <button
      type="button"
      aria-label="Gots, go to Bots"
      onClick={onHome}
      className="flex h-14 w-full shrink-0 items-center gap-2.5 rounded-2xl px-2 text-left hover:bg-accent"
    >
      <img src="/mark.svg" alt="" width={40} height={40} className="size-10" />
      <span className="text-xl font-semibold tracking-tight">Gots</span>
    </button>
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
