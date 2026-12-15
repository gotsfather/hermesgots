/**
 * New bot, from Roster: the same two commands setup shows, and a wait for the host. The moment a
 * bot this device hadn't seen arrives, the sheet closes on it.
 */
import { useEffect, useState } from "react"

import type { Bot } from "@/components/bots"
import { PageSheet } from "@/components/page-frame"
import { LinkStep } from "@/components/setup/setup"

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
    <PageSheet title="New bot" sub="Run this where Hermes runs" onClose={onClose}>
      <LinkStep />
    </PageSheet>
  )
}
