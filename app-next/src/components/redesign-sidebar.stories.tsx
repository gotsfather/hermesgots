import type { Meta, StoryObj } from "@storybook/react-vite"
import { useState } from "react"

import { BOTS } from "./bots"
import { HubScope } from "./hub-scope"
import { ALL, AWAY_LINES, PLACE_LINES, TODAY } from "./menu-data"
import type { Place } from "./places"
import {
  BotCard,
  PlaceList,
  Rail,
  SearchAnywhere,
  ThreadGroups,
  ViewSwitch,
  YouRow,
} from "./sidebar"
import { WorkshopPanel } from "./workshop"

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
/** Workshop, pinned above you: a dot says blue needs you, green running, red failing. */
export const Workshop: Story = {
  name: "Projects, Code, Routines and Rooms",
  render: () => <WorkshopPanel />,
}
/** Workshop on the Code screen, its tile marked and its live line read out. */
export const WorkshopOnCode: Story = {
  render: () => (
    <WorkshopPanel current="code" lines={{ code: { line: "3 working", tone: "green" } }} />
  ),
}
export const You: Story = { render: () => <YouRow collapse /> }
/** The tablet's 80 px rail, with the peek card for Threads. */
export const RailWithPeek: Story = {
  decorators: [
    (Story) => (
      <HubScope bot={hermes} className="h-[640px]">
        <Story />
      </HubScope>
    ),
  ],
  render: () => <Rail bot={hermes} current="chat" lines={PLACE_LINES} peek="threads" />,
}
/** The rail's Workshop square, open: the four with their live lines, beside the rail. */
export const RailWorkshopOpen: Story = {
  decorators: [
    (Story) => (
      <HubScope bot={hermes} className="h-[640px]">
        <Story />
      </HubScope>
    ),
  ],
  render: () => <Rail bot={hermes} current="chat" lines={PLACE_LINES} workshopOpen />,
}

function PlacesDemo() {
  const [place, setPlace] = useState<Place>("chat")
  return <PlaceList current={place} lines={PLACE_LINES} onGo={setPlace} />
}

function ThreadsDemo({ view = "today" }: { view?: "today" | "all" }) {
  const [picked, setView] = useState<"today" | "all">(view)
  return (
    <>
      <ViewSwitch view={picked} onView={setView} />
      <ThreadGroups groups={picked === "today" ? TODAY : ALL} />
    </>
  )
}

/** The switch's other side: All threads, with the sliding pill moved over. */
export const ThreadsAll: Story = {
  render: () => <ThreadsDemo view="all" />,
}
