/**
 * The bot cards New project picks from: each bot's face over its name, one-of-N as a `radiogroup`.
 * On a phone the strip runs to the sheet's edge and scrolls sideways; from the tablet step up it is a
 * grid of four. `Chosen` draws one card picked, which is the ring the selected bot wears.
 */
import type { Meta, StoryObj } from "@storybook/react-vite"
import { useState, type ReactNode } from "react"

import { BotCards } from "@/components/chat/bot-picker"
import { Field, FieldLabel } from "@/components/ui/field"
import type { Profile } from "@/lib/db"

const bot = (id: string, name: string, botId: string): Profile => ({
  id,
  name,
  botId,
  baseUrl: `http://${id}.test/v1`,
  apiKey: "story-key",
  model: "test/model",
  createdAt: 1,
  updatedAt: 1,
})

const BOTS = [
  bot("bot-nova", "Nova", "nova"),
  bot("bot-crumb", "Crumb", "crumb"),
  bot("bot-pixel", "Pixel", "pixel"),
  bot("bot-bubble", "Bubble", "bubble"),
]

const meta = {
  title: "Components/Bot cards",
  component: BotCards,
  args: { profiles: BOTS, value: "bot-nova", onPick: () => {} },
  parameters: { layout: "fullscreen" },
} satisfies Meta<typeof BotCards>

export default meta
type Story = StoryObj<typeof meta>

/** The sheet's own gutter, so the strip's bleed reads: the cards line up, the scroll runs past them. */
function Sheet({ width, children }: { width: string; children: ReactNode }) {
  return (
    <div className={`mx-auto ${width} px-6 pt-6 pb-8`}>
      <Field>
        <FieldLabel>Bot</FieldLabel>
        {children}
      </Field>
    </div>
  )
}

function Picked({ initially, width }: { initially: string; width: string }) {
  const [value, setValue] = useState(initially)
  return (
    <Sheet width={width}>
      <BotCards profiles={BOTS} value={value} onPick={(picked) => setValue(picked.id)} />
    </Sheet>
  )
}

/** A phone: the strip scrolls sideways to the sheet's edge. Pick another card to watch the ring move. */
export const Strip: Story = {
  globals: { viewport: { value: "mobile2", isRotated: false } },
  render: () => <Picked initially="bot-nova" width="w-[390px]" />,
}

/** From the tablet step up the same cards stand as a grid of four. */
export const Grid: Story = {
  globals: { viewport: { value: "desktop", isRotated: false } },
  render: () => <Picked initially="bot-nova" width="w-[640px]" />,
}

/** One card chosen: the picture and name of the bot the form would make the project on. */
export const Chosen: Story = {
  globals: { viewport: { value: "mobile2", isRotated: false } },
  render: () => <Picked initially="bot-pixel" width="w-[390px]" />,
}
