import type { Meta, StoryObj } from "@storybook/react-vite"
import { useState } from "react"

import { BOTS } from "./bots"
import { HubScope } from "./hub-scope"
import { ALL, AWAY_LINES, PLACE_LINES, TODAY } from "./menu-data"
import type { Place } from "./places"
import {
  BehindTheScenes,
  BotCard,
  PlaceList,
  Rail,
  SearchAnywhere,
  ThreadGroups,
  ViewSwitch,
  YouRow,
} from "./sidebar"

const hermes = BOTS[0]

const meta = {
  title: "Redesign/Molecules/Sidebar parts",
  parameters: { layout: "padded" },
  decorators: [
    (Story) => (
      <HubScope
        bot={hermes}
        className="flex w-80 flex-col gap-3 rounded-2xl bg-sidebar p-3 ring-1 ring-border"
      >
        <Story />
      </HubScope>
    ),
  ],
} satisfies Meta

export default meta
type Story = StoryObj<typeof meta>

/** The bot card opens Roster, so the sidebar never lists bots. */
export const Card: Story = { render: () => <BotCard bot={hermes} /> }
export const CardOthersNeedYou: Story = { render: () => <BotCard bot={hermes} others={2} /> }
export const CardOffline: Story = {
  render: () => <BotCard bot={{ ...hermes, presence: "offline" }} />,
}
export const CardSuperAgent: Story = { render: () => <BotCard bot={hermes} superAgent /> }
export const Search: Story = { render: () => <SearchAnywhere bot={hermes} /> }
export const Places: Story = {
  render: () => <PlacesDemo />,
}
export const PlacesOffline: Story = {
  render: () => <PlaceList current="chat" lines={AWAY_LINES} />,
}
export const Threads: Story = {
  render: () => <ThreadsDemo />,
}
export const BehindTheScenesOpen: Story = { render: () => <BehindTheScenes defaultOpen /> }
export const You: Story = { render: () => <YouRow collapse /> }
/** The tablet's 80 px rail, with the peek card for Threads. */
export const RailWithPeek: Story = {
  decorators: [
    (Story) => (
      <HubScope bot={hermes} className="h-[520px]">
        <Story />
      </HubScope>
    ),
  ],
  render: () => <Rail bot={hermes} current="chat" lines={PLACE_LINES} peek="threads" />,
}

function PlacesDemo() {
  const [place, setPlace] = useState<Place>("chat")
  return <PlaceList current={place} lines={PLACE_LINES} onGo={setPlace} />
}

function ThreadsDemo() {
  const [view, setView] = useState<"today" | "all">("today")
  return (
    <>
      <ViewSwitch view={view} onView={setView} />
      <ThreadGroups groups={view === "today" ? TODAY : ALL} />
    </>
  )
}
