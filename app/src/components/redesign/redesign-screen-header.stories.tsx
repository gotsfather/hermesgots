/**
 * Detail board: Header and Roster. One story per moment on the board: the live screen started at that moment,
 * filling the canvas and laid out for the width the Viewport toolbar sets. Each story's name is the
 * moment's name and its tag says how true it is today; the Notes toolbar button shows the board's notes
 * over the screen. The Spec story lists every moment with its notes, then the board's spec cards.
 */
import type { Meta, StoryObj } from "@storybook/react-vite"

import { HeaderRosterScreen } from "./header-roster-screen"
import { HEADER, momentOf } from "./details"
import { BoardSpec, SCREEN_PARAMETERS, Screen } from "./screen-story"

const meta = {
  title: "Redesign/Screens/Header and Roster",
  parameters: SCREEN_PARAMETERS,
} satisfies Meta

export default meta
type Story = StoryObj<typeof meta>

export const Spec: Story = {
  parameters: { layout: "padded", screen: false },
  render: () => <BoardSpec detail={HEADER} />,
}

export const Rest: Story = {
  name: "At rest",
  tags: ["new-in-the-app"],
  render: () => (
    <Screen moment={momentOf(HEADER, "rest")}>
      <HeaderRosterScreen start="rest" bots={3} />
    </Screen>
  ),
}

export const Holding: Story = {
  name: "Holding",
  tags: ["new-in-the-app"],
  render: () => (
    <Screen moment={momentOf(HEADER, "holding")}>
      <HeaderRosterScreen start="holding" bots={3} />
    </Screen>
  ),
}

export const Open: Story = {
  name: "Roster opens",
  tags: ["new-in-the-app"],
  render: () => (
    <Screen moment={momentOf(HEADER, "open")}>
      <HeaderRosterScreen start="open" bots={3} />
    </Screen>
  ),
}

export const Slide: Story = {
  name: "Sliding",
  tags: ["new-in-the-app"],
  render: () => (
    <Screen moment={momentOf(HEADER, "slide")}>
      <HeaderRosterScreen start="slide" bots={3} />
    </Screen>
  ),
}

export const Grouped: Story = {
  name: "Grouped",
  tags: ["new-in-the-app"],
  render: () => (
    <Screen moment={momentOf(HEADER, "grouped")}>
      <HeaderRosterScreen start="grouped" bots={20} />
    </Screen>
  ),
}

export const Search: Story = {
  name: "Search",
  tags: ["new-in-the-app"],
  render: () => (
    <Screen moment={momentOf(HEADER, "search")}>
      <HeaderRosterScreen start="search" bots={20} />
    </Screen>
  ),
}

export const Nomatch: Story = {
  name: "No match",
  tags: ["new-in-the-app"],
  render: () => (
    <Screen moment={momentOf(HEADER, "nomatch")}>
      <HeaderRosterScreen start="nomatch" bots={20} />
    </Screen>
  ),
}

export const Super: Story = {
  name: "With the super agent",
  tags: ["future"],
  render: () => (
    <Screen moment={momentOf(HEADER, "super")}>
      <HeaderRosterScreen start="super" bots={20} />
    </Screen>
  ),
}
