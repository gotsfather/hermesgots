import type { Meta, StoryObj } from "@storybook/react-vite"
import { BotIcon, SparklesIcon } from "lucide-react"
import { useState } from "react"

import { BOTS } from "./bots"
import { ModePill } from "./code-parts"
import { Composer, EdgeNote, MadeChip, SendChoice } from "./composer"
import { HubScope } from "./hub-scope"
import { PickMenu } from "./pick-menu"
import { PlacesRow } from "./places-row"
import type { Place } from "./places"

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
/** A coding session's box: the mode pill sits clear of + and the words. */
export const WithMode: Story = {
  render: () => <ToolDemo start="" />,
}
/** Words that outgrow the row move above the controls and grow there. */
export const Wrapped: Story = {
  render: () => (
    <ToolDemo start="Check the failing tests on the sync branch and fix what they show." />
  ),
}
/** Matched `/` skills and `@` references wear the bot's accent in the words; the menu stays plain. */
export const Skills: Story = {
  render: () => <SkillsDemo />,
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
  const [place, setPlace] = useState<Place>("chat")
  return <PlacesRow current={place} waiting={3} onGo={setPlace} />
}

function ToolDemo({ start }: { start: string }) {
  const [text, setText] = useState(start)
  return (
    <Composer
      botName="Hermes"
      value={text}
      onChange={setText}
      tools={<ModePill inBox mode="auto" />}
    />
  )
}

function SkillsDemo() {
  const [text, setText] = useState("/plan and ask @Scout")
  return (
    <div className="pt-[280px]">
      <Composer
        botName="Hermes"
        value={text}
        onChange={setText}
        marks={[
          { start: 0, end: 5 },
          { start: 14, end: 20 },
        ]}
        menu={
          <PickMenu
            label="Skills and commands"
            items={[
              {
                key: "skill:plan",
                name: "plan",
                sub: "Plans the work first",
                icon: SparklesIcon,
              },
              {
                key: "skill:sync",
                name: "sync",
                sub: "Keeps the device in step",
                icon: SparklesIcon,
              },
              { key: "bot:scout", name: "Scout", sub: "Bot", icon: BotIcon },
            ]}
            onPick={() => {}}
          />
        }
      />
    </div>
  )
}
