import type { Meta, StoryObj } from "@storybook/react-vite"
import { useState } from "react"

import { BOTS } from "./bots"
import { Composer, EdgeNote, MadeChip, SendChoice } from "./composer"
import { HubScope } from "./hub-scope"
import { PlacesRow } from "./places-row"

const meta = {
  title: "Redesign/Molecules/Composer and places",
  parameters: { layout: "padded" },
  decorators: [
    (Story) => (
      <HubScope bot={BOTS[0]} className="flex w-[390px] flex-col gap-4">
        <Story />
      </HubScope>
    ),
  ],
} satisfies Meta

export default meta
type Story = StoryObj<typeof meta>

export const Empty: Story = {
  render: () => <EmptyDemo />,
}
/** The chip on the box's edge counts the files this chat holds. */
export const WithFiles: Story = {
  render: () => <Composer botName="Hermes" value="" edge={<MadeChip label="2 files" />} />,
}
/** While the bot works the right button is Stop, and the edge asks whether a message goes next or right now. */
export const Busy: Story = {
  render: () => <BusyDemo />,
}
export const Offline: Story = {
  render: () => (
    <Composer botName="Hermes" value="" edge={<EdgeNote>Hermes is offline</EdgeNote>} />
  ),
}
/** The five places under the box. Threads counts what waits on you. */
export const Places: Story = {
  render: () => <PlacesDemo />,
}

function EmptyDemo() {
  const [text, setText] = useState("")
  return <Composer botName="Hermes" value={text} onChange={setText} />
}

function BusyDemo() {
  const [now, setNow] = useState(false)
  return (
    <Composer
      botName="Hermes"
      value="Also check the hallway"
      busy
      edge={<SendChoice botName="Hermes" now={now} onChange={setNow} />}
    />
  )
}

function PlacesDemo() {
  const [place, setPlace] = useState<"chat" | "threads" | "canvas" | "research" | "meetings">(
    "chat",
  )
  return <PlacesRow current={place} waiting={3} onGo={setPlace} />
}
