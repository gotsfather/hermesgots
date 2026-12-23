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
