import { useMemo, type KeyboardEvent as ReactKeyboardEvent } from "react"

import { BotCard } from "@/components/bot-card"
import { ChipRow } from "@/components/chip"
import { botsByLabel, labelOf } from "@/lib/bot-name"
import type { Profile } from "@/lib/db"
import { useBotLabels } from "@/lib/use-bot-labels"

/**
 * Which bot a project is made on, as a strip of faces: each bot's picture over its name, scrolling
 * sideways to the sheet's edge on a phone and a grid of four from the tablet step up (the mission
 * strip's own shape). One of N, so the strip is a `radiogroup` and each card a `radio`.
 *
 * A radiogroup promises one tab stop with the arrows moving the choice, so only the checked card is
 * in the tab order (`tabIndex` 0, the rest −1) and ArrowLeft/ArrowRight, ArrowUp/ArrowDown walk the
 * cards — focusing and picking each — wrapping at the ends, with Home and End jumping to the first
 * and last. One press still picks the card it lands on.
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
  // Where the checked card stands. The roving tab stop is that card, or the first while the value
  // names none of these bots, so the group is never a tab stop with nothing in it.
  const checkedAt = sorted.findIndex((option) => option.id === value)
  const tabStop = checkedAt === -1 ? 0 : checkedAt

  /** Pick the card at `index` and move focus onto it, as a radio group's arrows do. */
  const pickAt = (index: number) => {
    const option = sorted[index]
    if (!option) return
    onPick(option)
    // The form's reads are keyed by the bot (`BotFields`), so a switch rebuilds the cards before the
    // paint and the card the key was heard on is gone by then. Focus the committed card instead.
    requestAnimationFrame(() => {
      const card = [
        ...document.querySelectorAll<HTMLButtonElement>('[role="radio"][data-bot]'),
      ].find((one) => one.dataset.bot === option.id)
      card?.focus()
    })
  }

  const onKeyDown = (event: ReactKeyboardEvent<HTMLButtonElement>, index: number) => {
    const last = sorted.length - 1
    let next: number
    switch (event.key) {
      case "ArrowRight":
      case "ArrowDown":
        next = index === last ? 0 : index + 1
        break
      case "ArrowLeft":
      case "ArrowUp":
        next = index === 0 ? last : index - 1
        break
      case "Home":
        next = 0
        break
      case "End":
        next = last
        break
      default:
        return
    }
    event.preventDefault()
    pickAt(next)
  }

  return (
    // One plain box between the field and the strip: `Field` pins every direct child to its own
    // width (`*:w-full`), so the strip has to hang one level in before its negative gutter can
    // bleed to the sheet's edges.
    <div>
      <ChipRow
        label="Bot"
        role="radiogroup"
        // The bleed is the form's own gutter — New project draws its fields at `px-6` — so on a phone
        // the strip runs to the sheet's edge and its cards still line up with them, as `meetings`
        // bleeds its chip row. The width is named as well as the margins, because a strip told to
        // fill its box cannot also be wider than it. The vertical padding is the room the checked
        // card's 2px ring falls in — a scroll box cuts everything outside it — and the negative
        // margin gives that room back, so no card moves. From `md` the bleed is undone, the cards
        // become a grid, and the box stops clipping at all, so an edge card's ring paints whole.
        className="-mx-6 -my-1 w-[calc(100%_+_3rem)] px-6 py-1 md:mx-0 md:my-0 md:w-full md:grid md:grid-cols-4 md:overflow-visible md:px-0 md:py-0"
      >
        {sorted.map((option, index) => (
          <BotCard
            key={option.id}
            role="radio"
            botId={option.botId}
            name={labelOf(labels, option)}
            selected={option.id === value}
            tabIndex={index === tabStop ? 0 : -1}
            onClick={() => onPick(option)}
            onKeyDown={(event) => onKeyDown(event, index)}
            className="md:w-full"
            data-bot={option.id}
          />
        ))}
      </ChipRow>
    </div>
  )
}
