/**
 * Detail board: Menu and sidebar. One story per frame on the board, each the live screen started at that
 * frame's moment, under the frame's name, its fact tag and the board's note. The Spec story is the
 * board's own measures and rules.
 */
import type { Meta, StoryObj } from "@storybook/react-vite"

import { MenuScreen } from "./menu-screen"
import { MENU, frameOf } from "./details"
import { Framed, SpecCards } from "./device-frame"
import type { MenuStart } from "./menu-screen"

const at = (start: MenuStart) => frameOf(MENU, start)

const meta = {
  title: "Redesign/Screens/Menu and sidebar",
  parameters: { layout: "padded" },
} satisfies Meta

export default meta
type Story = StoryObj<typeof meta>

export const Spec: Story = {
  render: () => (
    <div className="flex flex-col gap-4">
      <div className="max-w-3xl">
        <h1 className="text-xl font-semibold">{MENU.title}</h1>
        <p className="mt-1 text-sm text-pretty text-muted-foreground">{MENU.intro}</p>
      </div>
      <SpecCards specs={MENU.specs} />
    </div>
  ),
}

export const Closed: Story = {
  name: "The menu button",
  render: () => (
    <Framed frame={at("closed")}>
      <MenuScreen start="closed" />
    </Framed>
  ),
}

export const Open: Story = {
  name: "The menu",
  render: () => (
    <Framed frame={at("open")}>
      <MenuScreen start="open" />
    </Framed>
  ),
}

export const Settings: Story = {
  name: "Settings",
  render: () => (
    <Framed frame={at("settings")}>
      <MenuScreen start="settings" />
    </Framed>
  ),
}

export const Full: Story = {
  name: "The sidebar",
  render: () => (
    <Framed frame={at("full")}>
      <MenuScreen start="full" />
    </Framed>
  ),
}

export const All: Story = {
  name: "All threads",
  render: () => (
    <Framed frame={at("all")}>
      <MenuScreen start="all" />
    </Framed>
  ),
}

export const Backstage: Story = {
  name: "Behind the scenes, open",
  render: () => (
    <Framed frame={at("backstage")}>
      <MenuScreen start="backstage" />
    </Framed>
  ),
}

export const Offline: Story = {
  name: "The bot is offline",
  render: () => (
    <Framed frame={at("offline")}>
      <MenuScreen start="offline" />
    </Framed>
  ),
}

export const Others: Story = {
  name: "Other bots need you",
  render: () => (
    <Framed frame={at("others")}>
      <MenuScreen start="others" />
    </Framed>
  ),
}

export const Roster: Story = {
  name: "Roster from the card",
  render: () => (
    <Framed frame={at("roster")}>
      <MenuScreen start="roster" />
    </Framed>
  ),
}

export const Rail: Story = {
  name: "The rail",
  render: () => (
    <Framed frame={at("rail")}>
      <MenuScreen start="rail" />
    </Framed>
  ),
}

export const Peek: Story = {
  name: "Hover a place",
  render: () => (
    <Framed frame={at("peek")}>
      <MenuScreen start="peek" />
    </Framed>
  ),
}

export const DesktopSuper: Story = {
  name: "A super agent",
  render: () => (
    <Framed frame={at("desktop-super")}>
      <MenuScreen start="desktop-super" />
    </Framed>
  ),
}

export const PhoneSuper: Story = {
  name: "The same, on a phone",
  render: () => (
    <Framed frame={at("phone-super")}>
      <MenuScreen start="phone-super" />
    </Framed>
  ),
}
