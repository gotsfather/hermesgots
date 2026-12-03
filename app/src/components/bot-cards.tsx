import { useMemo } from "react"

import { BotCard } from "@/components/bot-card"
import { botsByLabel, labelOf } from "@/lib/bot-name"
import type { Profile } from "@/lib/db"
import { useBotLabels } from "@/lib/use-bot-labels"

/**
 * Which bot a project is made on, as a strip of faces: each bot's picture over its name, scrolling
 * sideways to the sheet's edge on a phone and a grid of four from the tablet step up (the mission
 * strip's own shape). One of N, so the strip is a `radiogroup` and each card a `radio` — every card
 * its own tab stop, and Enter or Space picks the one it is on.
 *
 * It sits beside the card it composes rather than among the app's pickers: New project is the one
 * screen that draws a strip of faces.
 */
export function BotCards({
  profiles,
  value,
  onPick,
}: {
  profiles: Profile[]
  value: string
  onPick: (bot: Profile) => void
}) {
  const labels = useBotLabels()
  // Sorted once per set of bots or names, not once per render: a keystroke in the project's name
  // re-renders the sheet, and the strip must not re-sort under the reader for it.
  const sorted = useMemo(() => botsByLabel(profiles, labels), [profiles, labels])

  return (
    <div
      role="radiogroup"
      aria-label="Bot"
      // The bleed is the form's own gutter — New project draws its fields at `px-6` — so on a phone
      // the strip runs to the sheet's edge and its cards still line up with them, as `meetings`
      // bleeds its chip row. From `md` the bleed is undone and the cards become a grid.
      className="-mx-6 no-scrollbar flex gap-2 overflow-x-auto px-6 md:mx-0 md:grid md:grid-cols-4 md:gap-2 md:px-0"
    >
      {sorted.map((option) => (
        <BotCard
          key={option.id}
          role="radio"
          botId={option.botId}
          name={labelOf(labels, option)}
          selected={option.id === value}
          onClick={() => onPick(option)}
          className="md:w-full"
          data-bot={option.id}
        />
      ))}
    </div>
  )
}
