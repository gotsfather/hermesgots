/**
 * Detail board: Menu and sidebar. One story per moment on the board: the live screen started at that moment,
 * filling the canvas and laid out for the width the Viewport toolbar sets. Each story's name is the
 * moment's name and its tag says how true it is today; the Notes toolbar button shows the board's notes
 * over the screen. The Spec story lists every moment with its notes, then the board's spec cards.
 */
import type { Meta, StoryObj } from "@storybook/react-vite"

import { MenuScreen } from "./menu-screen"
import { MENU, momentOf } from "./details"
import { BoardSpec, SCREEN_PARAMETERS, Screen } from "./screen-story"

const meta = {
  title: "Redesign/Screens/Menu and sidebar",
  parameters: SCREEN_PARAMETERS,
} satisfies Meta

export default meta
type Story = StoryObj<typeof meta>

export const Spec: Story = {
  parameters: { layout: "padded", screen: false },
  render: () => <BoardSpec detail={MENU} />,
}

export const Closed: Story = {
  name: "The menu button",
  tags: ["works-today"],
  render: () => (
    <Screen moment={momentOf(MENU, "closed")}>
      <MenuScreen start="closed" />
    </Screen>
  ),
}

export const Open: Story = {
  name: "The menu",
  tags: ["new-in-the-app"],
  render: () => (
    <Screen moment={momentOf(MENU, "open")}>
      <MenuScreen start="open" />
    </Screen>
  ),
}

export const Settings: Story = {
  name: "Settings",
  tags: ["works-today"],
  render: () => (
    <Screen moment={momentOf(MENU, "settings")}>
      <MenuScreen start="settings" />
    </Screen>
  ),
}

export const Full: Story = {
  name: "The sidebar",
  tags: ["new-in-the-app"],
  render: () => (
    <Screen moment={momentOf(MENU, "full")}>
      <MenuScreen start="full" />
    </Screen>
  ),
}

export const All: Story = {
  name: "All threads",
  tags: ["new-in-the-app"],
  render: () => (
    <Screen moment={momentOf(MENU, "all")}>
      <MenuScreen start="all" />
    </Screen>
  ),
}

export const Backstage: Story = {
  name: "Behind the scenes, open",
  tags: ["new-in-the-app"],
  render: () => (
    <Screen moment={momentOf(MENU, "backstage")}>
      <MenuScreen start="backstage" />
    </Screen>
  ),
}

export const Offline: Story = {
  name: "The bot is offline",
  tags: ["new-in-the-app"],
  render: () => (
    <Screen moment={momentOf(MENU, "offline")}>
      <MenuScreen start="offline" />
    </Screen>
  ),
}

export const Others: Story = {
  name: "Other bots need you",
  tags: ["new-in-the-app"],
  render: () => (
    <Screen moment={momentOf(MENU, "others")}>
      <MenuScreen start="others" />
    </Screen>
  ),
}

export const Roster: Story = {
  name: "Roster from the card",
  tags: ["new-in-the-app"],
  render: () => (
    <Screen moment={momentOf(MENU, "roster")}>
      <MenuScreen start="roster" />
    </Screen>
  ),
}

export const Rail: Story = {
  name: "The rail",
  tags: ["new-in-the-app"],
  render: () => (
    <Screen moment={momentOf(MENU, "rail")}>
      <MenuScreen start="rail" />
    </Screen>
  ),
}

export const Peek: Story = {
  name: "Hover a place",
  tags: ["works-today"],
  render: () => (
    <Screen moment={momentOf(MENU, "peek")}>
      <MenuScreen start="peek" />
    </Screen>
  ),
}

export const DesktopSuper: Story = {
  name: "A super agent",
  tags: ["future"],
  render: () => (
    <Screen moment={momentOf(MENU, "desktop-super")}>
      <MenuScreen start="desktop-super" />
    </Screen>
  ),
}

export const PhoneSuper: Story = {
  name: "The same, on a phone",
  tags: ["future"],
  render: () => (
    <Screen moment={momentOf(MENU, "phone-super")}>
      <MenuScreen start="phone-super" />
    </Screen>
  ),
}
