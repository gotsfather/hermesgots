import type { Meta, StoryObj } from "@storybook/react-vite"
import { useState } from "react"

import { BOTS } from "./bots"
import { HubScope } from "./hub-scope"
import { AWAY_LINES, PLACE_LINES, TODAY } from "./menu-data"
import type { HubPlaceId } from "./places"
import { BotCard, PlaceList, Rail, SearchAnywhere, SidebarFoot, ThreadGroups } from "./sidebar"
import { WorkshopPanel } from "./workshop"
import { DeviceProvider } from "./responsive"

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
export const Foot: Story = { render: () => <SidebarFoot workshop={false} /> }
export const FootNewMenu: Story = {
  render: () => <DeviceProvider device="desktop"><SidebarFoot workshop={false} /></DeviceProvider>,
  play: async ({ canvasElement }) => {
    canvasElement.querySelector<HTMLElement>('[aria-label="New thread or code session"]')?.click()
  },
}
export const FootNewSheet: Story = {
  render: () => <DeviceProvider device="phone"><SidebarFoot workshop={false} /></DeviceProvider>,
  play: FootNewMenu.play,
}
export const RailNewMenu: Story = {
  render: () => <DeviceProvider device="tablet"><SidebarFoot workshop={false} /></DeviceProvider>,
  play: FootNewMenu.play,
}
export const Places: Story = {
  render: () => <PlacesDemo />,
}
export const PlacesOffline: Story = {
  render: () => <PlaceList current="chat" lines={AWAY_LINES} />,
}
/** Workshop, pinned above you: a dot says blue needs you, green running, red failing. */
export const Workshop: Story = {
  name: "Threads, Projects, Code, Routines and Rooms",
  render: () => <WorkshopPanel />,
}
/** Workshop on the Code screen, its tile marked and its live line read out. */
export const WorkshopOnCode: Story = {
  render: () => (
    <WorkshopPanel current="code" lines={{ code: { line: "3 working", tone: "green" } }} />
  ),
}
/** The rail's 80 px icons, with the peek card a hovered place opens. */
export const RailWithPeek: Story = {
  decorators: [
    (Story) => (
      <HubScope bot={hermes} className="h-[640px]">
        <Story />
      </HubScope>
    ),
  ],
  render: () => <Rail bot={hermes} current="chat" lines={PLACE_LINES} peek="shelf" />,
}
/** The rail's Workshop square, open: the five with their live lines, beside the rail. */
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
  const [place, setPlace] = useState<HubPlaceId>("chat")
  return <PlaceList current={place} lines={PLACE_LINES} onGo={setPlace} />
}

/** Today's groups as the sidebar draws them, under Pinned. */
export const Threads: Story = {
  render: () => <ThreadGroups groups={TODAY} />,
}
