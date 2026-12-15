/**
 * New bot, from Roster: the same two commands setup shows, and a wait for the host. The moment a
 * bot this device hadn't seen arrives, the sheet closes on it.
 */
import { XIcon } from "lucide-react"
import { useEffect, useState } from "react"

import type { Bot } from "@/components/bots"
import { LinkStep } from "@/components/setup/setup"
import { SheetFrame } from "@/components/sheets"

export function NewBotSheet({
  bots,
  onJoined,
  onClose,
}: {
  bots: Bot[]
  onJoined: (bot: Bot) => void
  onClose: () => void
}) {
  // The bots here when the sheet opened; any other one is the new bot.
  const [known] = useState(() => new Set(bots.map((b) => b.id)))
  const joined = bots.find((b) => !known.has(b.id))
  useEffect(() => {
    if (joined) onJoined(joined)
  }, [joined, onJoined])
  return (
    <SheetFrame label="New bot" onClose={onClose} className="gap-4 px-5 pt-4 pb-6">
      <div className="flex items-start gap-2">
        <div className="min-w-0 flex-1">
          <h2 className="m-0 text-[22px] font-bold tracking-[-0.01em]">New bot</h2>
          <p className="m-0 text-[15px] text-muted-foreground">Run this where Hermes runs</p>
        </div>
        <button
          type="button"
          aria-label="Close"
          onClick={onClose}
          className="-mt-1 -mr-2 inline-flex size-11 shrink-0 items-center justify-center rounded-full text-muted-foreground hover:bg-accent"
        >
          <XIcon aria-hidden className="size-5" />
        </button>
      </div>
      <LinkStep />
    </SheetFrame>
  )
}
