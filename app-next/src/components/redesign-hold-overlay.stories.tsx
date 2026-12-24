import type { Meta, StoryObj } from "@storybook/react-vite"
import { useState } from "react"

import type { HoldLook } from "@/lib/desktop-dictation"

import { HoldOverlayView, type HoldPhase, type HoldTarget } from "./hold-overlay-view"

const meta = {
  title: "Redesign/Molecules/Hold overlay",
  parameters: { layout: "padded" },
} satisfies Meta

export default meta
type Story = StoryObj<typeof meta>

const WORDS =
  "Move the standup to ten and tell the team that the release notes are nearly done so we can go through them together before lunch".split(
    " ",
  )

/** As many readings as a take hands over, rising and falling the way talking does. */
const LEVELS = Array.from(
  { length: 32 },
  (_, at) => 0.12 + 0.8 * Math.abs(Math.sin(at * 1.7) * Math.cos(at * 0.45)),
)

/** The overlay's own page, 640 × 240, with the app below showing as a plain fill. */
function Page({
  look,
  phase,
  words,
  note,
  target,
}: {
  look: HoldLook
  phase: HoldPhase
  words?: string[]
  note?: string
  target?: HoldTarget
}) {
  const [startedAt] = useState(() => Date.now() - 83_000)
  return (
    <div data-page={note ?? phase} className="relative h-[240px] w-[640px] bg-muted">
      <HoldOverlayView
        look={look}
        phase={phase}
        words={words}
        levels={LEVELS}
        startedAt={startedAt}
        note={note}
        target={target}
      />
    </div>
  )
}

function Pages({ look }: { look: HoldLook }) {
  return (
    <div className="flex flex-col gap-3">
      <Page look={look} phase="listening" target={{ name: "Notes" }} />
      <Page look={look} phase="listening" words={WORDS} />
      <Page look={look} phase="writing" words={WORDS} target={{ name: "Notes" }} />
      <Page look={look} phase="cleaning" words={WORDS} />
      <Page look={look} phase="outcome" note="Copied" />
      <Page look={look} phase="outcome" note="Hermes’s host can’t turn speech into words yet." />
    </div>
  )
}

/** The Dune look: nothing heard yet, words coming in, Writing, Tidying, then what a take says after. */
export const Dune: Story = {
  render: () => <Pages look="dune" />,
}

/** The compact look in the same states. */
export const Compact: Story = {
  render: () => <Pages look="compact" />,
}
